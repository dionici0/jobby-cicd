import { createHmac, timingSafeEqual } from "crypto";
import { getSecreto } from "@/lib/env";

/*
 * RN-GEN-03 (HZ-76): el enlace del perfil público del estudiante (`/p/<enlace>`) es su id firmado. No se puede
 * adivinar ni alterar para llegar a otro estudiante, y siempre es el mismo, así que el QR que ya compartió sigue
 * sirviendo. Solo para el servidor: la firma usa ENCRYPTION_KEY (RN-CTA-15).
 */

const CONTEXTO = "perfil-publico:";
const LARGO_FIRMA = 22; // 22 caracteres base64url = 132 bits de HMAC-SHA256
const ID_BASE36 = /^[0-9a-z]+$/;

function firmar(estudianteId: number): string {
    return createHmac("sha256", getSecreto("ENCRYPTION_KEY"))
        .update(`${CONTEXTO}${estudianteId}`)
        .digest("base64url")
        .slice(0, LARGO_FIRMA);
}

/** `<id en base 36>-<firma>`; base 36 no usa el guion, así que el primero separa las dos partes. */
export function enlacePerfilPublico(estudianteId: number): string {
    return `${estudianteId.toString(36)}-${firmar(estudianteId)}`;
}

export function urlPerfilPublico(estudianteId: number): string {
    return `/p/${enlacePerfilPublico(estudianteId)}`;
}

/** RN-GEN-03 (DEC-059): la dirección con permiso del CV compartido; nunca va dentro de la página. */
export function urlCvPublico(enlace: string): string {
    return `/api/cv/publico/${encodeURIComponent(enlace)}`;
}

/**
 * El id del estudiante si el enlace es válido; `null` si está alterado o mal formado. Sin ENCRYPTION_KEY lanza el
 * error de configuración en vez de tratar el enlace como inválido.
 */
export function leerEnlacePerfilPublico(enlace: string | null | undefined): number | null {
    // Antes de mirar el enlace: si falta la clave debe fallar, no pasar por enlace inválido
    getSecreto("ENCRYPTION_KEY");
    if (!enlace) return null;

    const separador = enlace.indexOf("-");
    if (separador < 1) return null;
    const idTexto = enlace.slice(0, separador);
    const firma = enlace.slice(separador + 1);
    if (!ID_BASE36.test(idTexto) || firma.length !== LARGO_FIRMA) return null;

    const id = parseInt(idTexto, 36);
    if (!Number.isSafeInteger(id) || id < 1 || id.toString(36) !== idTexto) return null;

    const recibida = Buffer.from(firma);
    const esperada = Buffer.from(firmar(id));
    return recibida.length === esperada.length && timingSafeEqual(recibida, esperada) ? id : null;
}
