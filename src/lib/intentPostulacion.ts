import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getSecreto } from "@/lib/env";

// Clave propia de la intención de postular: no toma SESSION_SECRET ni tiene valor de respaldo (RN-CTA-15).
function getClaveIntencion() {
    return new TextEncoder().encode(getSecreto("POSTULAR_INTENT_SECRET"));
}

const COOKIE = "postular_intent";
// RN-CTA-16: la vacante guardada dura 24 horas, lo que tarda registrarse y completar el perfil (PM, 2026-11-05).
export const MAX_AGE_SECONDS = 24 * 60 * 60;

const RUTAS_PERMITIDAS = /^\/(v|e|perfil-publico-empresa)\/[A-Za-z0-9_-]+(\?.*)?$/;

export type PostularIntentPayload = {
    vacanteId: number;
    redirect: string;
    /**
     * RN-CTA-16: Joby mandó al estudiante a completar su perfil (al verificar su cuenta o con «Completar mi
     * Perfil») y lo regresa a la vacante en cuanto tenga lo necesario. Sin esto, entrar a su perfil no lo
     * saca de ahí.
     */
    regresarAlCompletar?: boolean;
    /** La cuenta a la que pertenece, en cuanto se sabe (al entrar o al verificar). Otra cuenta la ignora. */
    usuarioId?: number;
    /** Segundos Unix en que vence. Al cambiarla se conserva: las 24 horas no vuelven a empezar. */
    expiraEn?: number;
};

export async function crearIntencionPostular(payload: PostularIntentPayload): Promise<void> {
    const ahora = Math.floor(Date.now() / 1000);
    const expiraEn = payload.expiraEn ?? ahora + MAX_AGE_SECONDS;
    const restante = expiraEn - ahora;
    if (restante <= 0) return limpiarIntencionPostular();
    const token = await new SignJWT({
        vacanteId: payload.vacanteId,
        redirect: payload.redirect,
        ...(payload.regresarAlCompletar ? { regresarAlCompletar: true } : {}),
        ...(payload.usuarioId ? { usuarioId: payload.usuarioId } : {}),
    })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime(expiraEn)
        .sign(getClaveIntencion());

    const cookieStore = await cookies();
    cookieStore.set(COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: restante,
        sameSite: "lax",
        path: "/",
    });
}

export async function leerIntencionPostular(): Promise<PostularIntentPayload | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE)?.value;
    if (!token) return null;
    // Fuera del try: si falta la clave debe fallar, no pasar por intención inválida.
    const clave = getClaveIntencion();
    try {
        const { payload } = await jwtVerify(token, clave, { algorithms: ["HS256"] });
        const vacanteId = Number(payload.vacanteId);
        const redirect = typeof payload.redirect === "string" ? payload.redirect : "";
        if (!Number.isInteger(vacanteId) || vacanteId < 1) return null;
        if (!esRutaInternaPermitida(redirect)) return null;
        const usuarioId = Number(payload.usuarioId);
        return {
            vacanteId, redirect, regresarAlCompletar: payload.regresarAlCompletar === true,
            ...(Number.isInteger(usuarioId) && usuarioId > 0 ? { usuarioId } : {}),
            ...(typeof payload.exp === "number" ? { expiraEn: payload.exp } : {}),
        };
    } catch (error) {
        console.warn("Intención de postulación inválida o expirada:", error);
        return null;
    }
}

/**
 * La vacante guardada vale para esta cuenta: es suya o todavía no es de nadie (la guardó un visitante en
 * este navegador). La de otra cuenta se ignora, por ejemplo en un equipo compartido.
 */
export function intencionEsDe(intencion: PostularIntentPayload | null, usuarioId: number): intencion is PostularIntentPayload {
    return intencion !== null && (intencion.usuarioId === undefined || intencion.usuarioId === usuarioId);
}

export async function limpiarIntencionPostular(): Promise<void> {
    const cookieStore = await cookies();
    cookieStore.delete(COOKIE);
}

export function esRutaInternaPermitida(ruta: string): boolean {
    if (!ruta) return false;
    if (ruta.length > 512) return false;
    if (!ruta.startsWith("/")) return false;
    if (ruta.startsWith("//")) return false;
    return RUTAS_PERMITIDAS.test(ruta);
}
