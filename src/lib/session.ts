import { SignJWT, jwtVerify } from "jose";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { EstadoCuenta } from "@prisma/client";
import { getSecreto } from "@/lib/env";
import { prisma } from "@/lib/prisma";

// Clave para firmar la cookie de sesión. Es obligatoria y no tiene valor de respaldo (RN-CTA-15).
function getClaveSesion() {
    return new TextEncoder().encode(getSecreto("SESSION_SECRET"));
}

type TokenSesion = { userId: number; sv: number };

/**
 * Firma un token de sesión reutilizable en web (cookie) y móvil (Bearer). Lleva la versión de sesión de
 * la cuenta (`sv`): al desactivar la cuenta o cambiar la contraseña, la versión sube y los tokens
 * anteriores dejan de servir (RN-CTA-10, RN-CTA-17).
 */
export async function signSessionToken(userId: number, sesionVersion?: number) {
    // La clave primero: sin SESSION_SECRET debe fallar antes de tocar la base (RN-CTA-15)
    const clave = getClaveSesion();
    // Con la versión de la misma fila cuya contraseña se revisó, un restablecimiento que llega en medio no
    // deja pasar un token con la versión nueva (KAN-45)
    const sv = sesionVersion ?? (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { sesionVersion: true } })).sesionVersion;
    return new SignJWT({ userId, sv })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("7d")
        .sign(clave);
}

// Verifica la firma de un token crudo, sin tocar cookies/headers ni la base. Retorna null si es inválido.
// La clave se lee fuera del try: si falta SESSION_SECRET debe fallar, no pasar por sesión inválida.
export async function verifySessionToken(token: string): Promise<TokenSesion | null> {
    const clave = getClaveSesion();
    try {
        const { payload } = await jwtVerify(token, clave, {
            algorithms: ["HS256"],
        });
        const userId = Number(payload.userId);
        const sv = Number(payload.sv);
        // Un token sin versión (anterior a KAN-45) ya no sirve: hay que volver a entrar.
        if (!Number.isInteger(userId) || userId < 1 || !Number.isInteger(sv)) return null;
        return { userId, sv };
    } catch {
        return null;
    }
}

/** Por qué una sesión firmada ya no sirve: la cuenta se desactivó, o se cortaron sus sesiones. */
export type MotivoSesionInvalida = "desactivada" | "cerrada";

// Una consulta por petición aunque varios componentes lean la sesión.
const revisarSesionEnLaBase = cache(async (userId: number, sv: number): Promise<MotivoSesionInvalida | null> => {
    const cuenta = await prisma.user.findUnique({
        where: { id: userId },
        select: { sesionVersion: true, estadoCuenta: true },
    });
    if (!cuenta) return "cerrada";
    if (cuenta.estadoCuenta === EstadoCuenta.DESACTIVADA) return "desactivada";
    return cuenta.sesionVersion === sv ? null : "cerrada";
});

// 1. Crear la sesión (Se llama cuando el login es exitoso)
export async function createSession(userId: number, sesionVersion?: number) {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 días

    const session = await signSessionToken(userId, sesionVersion);

    //  SOLUCIÓN: Agregamos "await" antes de cookies()
    const cookieStore = await cookies();
    cookieStore.set("session", session, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        expires: expiresAt,
        sameSite: "lax",
        path: "/",
    });
}

async function leerTokenSesion(request?: Request): Promise<string | undefined> {
    const cookieStore = await cookies();
    let token = cookieStore.get("session")?.value;

    if (!token) {
        const authHeader = request
            ? request.headers.get("authorization")
            : (await headers()).get("authorization");
        if (authHeader?.toLowerCase().startsWith("bearer ")) {
            token = authHeader.slice(7).trim() || undefined;
        }
    }
    return token;
}

// 2. Leer la sesión (Se llama en los Layouts para ver quién está conectado)
// Soporta web (cookie `session`) y app móvil (`Authorization: Bearer <token>`).
// En Route Handlers se puede pasar el `Request` para leer el header directamente.
//
// RN-CTA-10/RN-CTA-17: además de la firma, revisa en la base que la cuenta no esté desactivada y que la
// versión de sesión no haya cambiado. Si no, no hay sesión.
//
// IMPORTANTE: no envolver cookies()/headers() en try/catch. Durante el
// prerender del build, Next lanza un error especial de bailout dinámico que
// DEBE propagarse; atraparlo convierte la página en estática y rompe el build.
export async function getSession(request?: Request): Promise<{ userId: number } | null> {
    const token = await leerTokenSesion(request);
    if (!token) return null;

    // Token inválido/expirado -> sesión nula (sin lanzar; verify nunca explota).
    const datos = await verifySessionToken(token);
    if (!datos) return null;
    return (await revisarSesionEnLaBase(datos.userId, datos.sv)) ? null : { userId: datos.userId };
}

/**
 * Para la pantalla de login: si el navegador trae una sesión firmada que ya no sirve, dice por qué, para
 * mostrar un mensaje claro (RN-CTA-10). Sin sesión, o con una sesión vigente, `null`.
 */
export async function motivoSesionInvalida(): Promise<MotivoSesionInvalida | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get("session")?.value;
    if (!token) return null;
    const datos = await verifySessionToken(token);
    if (!datos) return null;
    return revisarSesionEnLaBase(datos.userId, datos.sv);
}
