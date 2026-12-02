import { createHmac } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { RolUsuario, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { derivarClave } from "@/lib/auth/claves";
import { COOKIE_REGISTRO_PENDIENTE, MINUTOS_COOKIE_REGISTRO_PENDIENTE } from "./registroPendiente";

// HZ-93/HZ-95: a la pantalla del código solo llega quien demuestra que el registro es suyo. Lo demuestra
// con la cookie firmada que dejan el registro y el login con la contraseña correcta, o con una sesión
// abierta de esa cuenta. El correo que mande el navegador no cuenta, ni `?email=`. El botón del correo
// tampoco basta: lleva a iniciar sesión, porque quien tiene el correo no siempre es quien se registró
// (DEC-079, HZ-97).

export type UsoAcceso = "cookie" | "app";

/** El token de la app dura un día, para esperar la escalera de reenvío sin volver a pedir la contraseña. */
const HORAS_TOKEN_APP = 24;

const DURACION_SEGUNDOS: Record<UsoAcceso, number> = {
    cookie: MINUTOS_COOKIE_REGISTRO_PENDIENTE * 60,
    app: HORAS_TOKEN_APP * 60 * 60,
};

const ROLES_CON_REGISTRO: readonly RolUsuario[] = [RolUsuario.ESTUDIANTE, RolUsuario.EMPRESA];

type Cuenta = Pick<User, "id" | "correo">;

function claveDe(uso: UsoAcceso) {
    return derivarClave(`registro-pendiente:${uso}`);
}

/**
 * El token va firmado, no cifrado: cualquiera puede leer su contenido. Por eso lleva una huella del correo
 * (HMAC) y no el correo, y así un token no sirve si la cuenta cambió de correo.
 */
function huellaCorreo(uso: UsoAcceso, correo: string): string {
    return createHmac("sha256", claveDe(uso)).update(correo).digest("base64url").slice(0, 22);
}

export async function firmarAcceso(cuenta: Cuenta, uso: UsoAcceso): Promise<string> {
    return new SignJWT({ h: huellaCorreo(uso, cuenta.correo) })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(String(cuenta.id))
        .setAudience(uso)
        .setIssuedAt()
        .setExpirationTime(Math.floor(Date.now() / 1000) + DURACION_SEGUNDOS[uso])
        .sign(claveDe(uso));
}

/** Lo que dice un token firmado para ese uso, o `null` si no es válido o ya venció. */
export async function leerAcceso(token: string, uso: UsoAcceso): Promise<{ id: number; huella: string } | null> {
    // Fuera del try: si falta SESSION_SECRET debe fallar, no pasar por token inválido (RN-CTA-15).
    const clave = claveDe(uso);
    try {
        const { payload } = await jwtVerify(token, clave, { algorithms: ["HS256"], audience: uso });
        const id = Number(payload.sub);
        if (!Number.isInteger(id) || id < 1 || typeof payload.h !== "string") return null;
        return { id, huella: payload.h };
    } catch {
        return null;
    }
}

/** La cuenta sigue siendo un registro pendiente de estudiante o empresa. */
async function buscarPendiente(id: number): Promise<User | null> {
    const usuario = await prisma.user.findUnique({ where: { id } });
    if (!usuario || usuario.estadoCuenta !== "PENDIENTE" || !ROLES_CON_REGISTRO.includes(usuario.rol)) return null;
    return usuario;
}

/**
 * El registro pendiente al que da acceso un token, o `null`. La cuenta debe seguir con el mismo correo,
 * así un token viejo no sirve si cambió el correo, ni para una cuenta ya verificada.
 */
export async function registroDelAcceso(token: string, uso: UsoAcceso): Promise<User | null> {
    const acceso = await leerAcceso(token, uso);
    if (!acceso) return null;
    const usuario = await buscarPendiente(acceso.id);
    return usuario && huellaCorreo(uso, usuario.correo) === acceso.huella ? usuario : null;
}

/** Pone (o renueva) la cookie firmada del registro pendiente en este navegador. */
export async function establecerAccesoPendiente(cuenta: Cuenta): Promise<void> {
    const cookieStore = await cookies();
    cookieStore.set(COOKIE_REGISTRO_PENDIENTE, await firmarAcceso(cuenta, "cookie"), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: DURACION_SEGUNDOS.cookie,
        sameSite: "lax",
        path: "/",
    });
}

export async function borrarAccesoPendiente(): Promise<void> {
    const cookieStore = await cookies();
    cookieStore.delete(COOKIE_REGISTRO_PENDIENTE);
}

/**
 * El registro pendiente de quien hace la petición. Sirven la cookie firmada o una sesión abierta de una
 * cuenta sin verificar. Sin eso, `null`.
 */
export async function obtenerRegistroPendiente(): Promise<User | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_REGISTRO_PENDIENTE)?.value;
    if (token) {
        const desdeCookie = await registroDelAcceso(token, "cookie");
        if (desdeCookie) return desdeCookie;
    }
    const sesion = await getSession();
    const usuarioId = Number(sesion?.userId);
    return Number.isInteger(usuarioId) && usuarioId > 0 ? buscarPendiente(usuarioId) : null;
}
