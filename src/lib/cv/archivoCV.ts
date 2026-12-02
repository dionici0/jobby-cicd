import { createHash } from "node:crypto";
import { RolUsuario, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { encodeId } from "@/lib/utils/hash";
import { bloquearCuentaActor, ejecutarTransaccionSeleccion, ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { MAX_BYTES_ARCHIVO } from "@/lib/limitesSubida";

/**
 * RN-POS-05 (DEC-042, KAN-42): el CV vive en `ArchivoCV`, una sola vez por estudiante y contenido. El perfil y
 * cada postulación guardan una referencia. Todo lo que lee o escribe el archivo pasa por aquí, para poder llevarlo
 * después a un servicio de archivos sin tocar lo demás.
 */

// HZ-113: 4 MB por el tope de 4.5 MB de Vercel por petición
export const MAX_BYTES_CV = MAX_BYTES_ARCHIVO;

/** Dirección del CV con que se envió una postulación; revisa los permisos del expediente. */
export function urlCVPostulacion(postulacionId: number): string {
    return `/api/cv/postulacion/${encodeId(postulacionId)}`;
}

/** Dirección del CV del perfil; solo la abre su dueño. */
export const URL_CV_PERFIL = "/api/cv/perfil";

/**
 * Guarda el PDF del estudiante, o reutiliza el que ya tiene con el mismo contenido. Devuelve su id. Quien llama ya
 * bloqueó la fila del estudiante (`FOR UPDATE`): así dos escrituras del mismo estudiante no chocan en el `upsert`
 * ni en `borrarCVSiNadieLoUsa`.
 */
export async function guardarArchivoCV(tx: Prisma.TransactionClient, estudianteId: number, contenido: Buffer): Promise<number> {
    const hash = createHash("sha256").update(contenido).digest("hex");
    const archivo = await tx.archivoCV.upsert({
        where: { estudianteId_hash: { estudianteId, hash } },
        update: {},
        create: { estudianteId, hash, contenido: new Uint8Array(contenido), tamano: contenido.length },
        select: { id: true },
    });
    return archivo.id;
}

/**
 * Opción A del PM (2026-11-12): el archivo que ya nada usa, ni el perfil ni ninguna postulación, se borra. Va en
 * la misma transacción que lo dejó sin uso; nunca quita una referencia.
 */
export async function borrarCVSiNadieLoUsa(tx: Prisma.TransactionClient, archivoId: number | null): Promise<void> {
    if (archivoId === null) return;
    await tx.$executeRaw`
        DELETE FROM "ArchivoCV" a
        WHERE a."id" = ${archivoId}
          AND NOT EXISTS (SELECT 1 FROM "Estudiante" e WHERE e."cvArchivoId" = a."id")
          AND NOT EXISTS (SELECT 1 FROM "Postulacion" p WHERE p."cvArchivoId" = a."id")`;
}

/**
 * Pone (o quita, con `null`) el CV del perfil y borra el anterior si ya nada lo usa. Bloquea la fila del
 * estudiante: postular la lee con un bloqueo compartido, así no se borra el archivo que una postulación en curso
 * está por referenciar.
 */
export async function cambiarCVDelPerfil(usuarioId: number, contenido: Buffer | null): Promise<{ estudianteId: number; teniaCV: boolean }> {
    return ejecutarTransaccionSeleccion(async (tx) => {
        const actor = await bloquearCuentaActor(tx, { usuarioId, rol: RolUsuario.ESTUDIANTE, exigirVerificado: false });
        if (!actor.estudiante) throw new ErrorProcesoSeleccion("Estudiante no encontrado");
        const estudianteId = actor.estudiante.id;
        const [fila] = await tx.$queryRaw<{ cvArchivoId: number | null }[]>`
            SELECT "cvArchivoId" FROM "Estudiante" WHERE "id" = ${estudianteId} FOR UPDATE`;
        const anterior = fila?.cvArchivoId ?? null;
        const nuevo = contenido ? await guardarArchivoCV(tx, estudianteId, contenido) : null;
        if (nuevo !== anterior) {
            await tx.estudiante.update({ where: { id: estudianteId }, data: { cvArchivoId: nuevo } });
            await borrarCVSiNadieLoUsa(tx, anterior);
        }
        return { estudianteId, teniaCV: anterior !== null };
    });
}

/** El contenido de un archivo, o `null` si ya no existe. Quien llama ya revisó el permiso. */
export async function leerContenidoCV(archivoId: number): Promise<Uint8Array | null> {
    const archivo = await prisma.archivoCV.findUnique({ where: { id: archivoId }, select: { contenido: true } });
    return archivo?.contenido ?? null;
}

/** Data URL del PDF, para lo que todavía lo incrusta: `/api/v1/cv`. El perfil público `/p` usa `/api/cv/publico` (KAN-39). */
export function dataUrlPdf(contenido: Uint8Array): string {
    return `data:application/pdf;base64,${Buffer.from(contenido).toString("base64")}`;
}

/** El PDF para el navegador: sin caché compartida ni adivinar el tipo. */
export function respuestaPdf(contenido: Uint8Array): Response {
    return new Response(new Uint8Array(contenido), {
        status: 200,
        headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'inline; filename="CV.pdf"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    });
}

/** Para cualquiera sin permiso, la dirección no existe. */
export function respuestaNoEncontrado(): Response {
    return new Response("No encontrado", { status: 404, headers: { "Cache-Control": "private, no-store" } });
}
