import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { ACTOR_EMPRESA, OBJETIVO_EMPRESA, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { ACCION_PERFIL_PUBLICO_EDITADO } from "./accionesBitacora";
import { diasEntre, fechaEnChetumal, hoyEnChetumal } from "@/lib/fechasChetumal";

// DEC-092 (PM, 2026-11-29): desde la primera aprobación, cada cambio que la empresa hace a su perfil público queda en
// su historial, aunque después esté en correcciones o suspendida. En los textos se guarda cómo estaba y cómo quedó; en
// las imágenes, solo su huella (la imagen anterior se borra y pesaría en la bitácora). La lista del panel lo avisa 7 días.

export const DIAS_AVISO_PERFIL_EDITADO = 7;

export type ValorPerfil = string | number | null;
export type CambioPerfil = { antes: Record<string, ValorPerfil>; despues: Record<string, ValorPerfil> };

/** Se registra desde la primera aprobación: antes, nadie más que la escuela en la revisión ve el perfil. */
export function registraCambiosDePerfil(empresa: { primeraAprobacionAt: Date | null }): boolean {
    return empresa.primeraAprobacionAt !== null;
}

/** SHA-256 de una imagen guardada como data URL (de sus bytes); de cualquier otra dirección, del texto. */
export function huellaImagen(imagen: string | null | undefined): string | null {
    if (!imagen) return null;
    const contenido = imagen.startsWith("data:") ? Buffer.from(imagen.slice(imagen.indexOf(",") + 1), "base64") : Buffer.from(imagen);
    return createHash("sha256").update(contenido).digest("hex");
}

/** Solo los campos que cambiaron, con cómo estaban y cómo quedaron; `null` si no cambió nada. */
export function diferencias(antes: Record<string, ValorPerfil>, despues: Record<string, ValorPerfil>): CambioPerfil | null {
    const campos = Object.keys(despues).filter((campo) => (antes[campo] ?? null) !== (despues[campo] ?? null));
    if (campos.length === 0) return null;
    return {
        antes: Object.fromEntries(campos.map((campo) => [campo, antes[campo] ?? null])),
        despues: Object.fromEntries(campos.map((campo) => [campo, despues[campo] ?? null])),
    };
}

type ClienteBitacora = Parameters<typeof registrarEnBitacora>[0];

/** Guarda el cambio en la bitácora si la empresa ya fue aprobada y algo cambió. Va en la misma transacción que el cambio. */
export async function registrarEdicionPerfilPublico(
    cliente: ClienteBitacora, empresa: { id: number; primeraAprobacionAt: Date | null }, cambio: CambioPerfil | null,
): Promise<void> {
    if (!cambio || !registraCambiosDePerfil(empresa)) return;
    await registrarEnBitacora(cliente, {
        actor: { tipo: ACTOR_EMPRESA }, accion: ACCION_PERFIL_PUBLICO_EDITADO, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id,
        antes: cambio.antes as Prisma.InputJsonObject, despues: cambio.despues as Prisma.InputJsonObject,
    });
}

/** «Editó su perfil hoy» o «… hace N días», en días de Chetumal (DEC-061). Texto provisional. */
export function textoPerfilEditado(editadaAt: Date, ahora: Date = new Date()): string {
    const dias = diasEntre(fechaEnChetumal(editadaAt), hoyEnChetumal(ahora));
    if (dias <= 0) return "Editó su perfil hoy";
    return dias === 1 ? "Editó su perfil hace 1 día" : `Editó su perfil hace ${dias} días`;
}
