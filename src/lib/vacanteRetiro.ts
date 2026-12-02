import { EstatusVacante, RolUsuario, type Prisma } from "@prisma/client";
import { puedeAcceder } from "@/lib/permisosAdmin";
import { ACTOR_ADMIN, OBJETIVO_VACANTE, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { CAUSA_RETIRO_ESCUELA, responderPendientesAlCerrar } from "@/lib/postulaciones/cierreVacante";
import {
    ErrorProcesoSeleccion, bloquearCuentaActor, bloquearVacante, ejecutarTransaccionSeleccion,
} from "@/lib/postulaciones/transaccion";
import { AVISO_VACANTE_YA_CONCLUIDA, MAX_CARACTERES_MOTIVO_RETIRO, avisoRetiroEmpresa } from "@/lib/vacanteRetiroTextos";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

export { AVISO_VACANTE_YA_CONCLUIDA, MAX_CARACTERES_MOTIVO_RETIRO, avisoRetiroEmpresa };

/*
 * RN-VAC-12, RN-ADM-06 (DEC-046, DEC-067): la escuela retira una vacante con un motivo. En una sola
 * transacción la vacante queda CERRADA y concluida, sus candidatos pendientes reciben «No seleccionada»
 * (también los que siguen en su gracia), queda en la bitácora quién, cuándo y por qué (RN-ADM-07) y la
 * empresa recibe el motivo por correo. Su aviso en la campana queda guardado: la empresa todavía no tiene
 * campana (KAN-43). Se retira lo que todavía no está concluido: la misma
 * regla de «Cerrar vacante» (PM, 2026-11-17).
 *
 * El motivo no se guarda en la vacante: vive en la bitácora, y de ahí lo lee la empresa (`motivosDeRetiro`).
 */

export const ACCION_VACANTE_RETIRADA = "VACANTE_RETIRADA";

/** El motivo, sin espacios a los lados; obligatorio y con tope. */
export function validarMotivoRetiro(motivo: unknown): string {
    const limpio = typeof motivo === "string" ? motivo.trim() : "";
    if (!limpio) throw new ErrorProcesoSeleccion("Escribe el motivo del retiro.");
    if (limpio.length > MAX_CARACTERES_MOTIVO_RETIRO) {
        throw new ErrorProcesoSeleccion(`El motivo no puede pasar de ${MAX_CARACTERES_MOTIVO_RETIRO} caracteres.`);
    }
    return limpio;
}

type VacanteBloqueada = NonNullable<Awaited<ReturnType<typeof bloquearVacante>>>;

/** El aviso a la empresa, con el motivo: por correo y guardado para su campana (KAN-43 la agrega). */
async function avisarEmpresa(tx: Prisma.TransactionClient, vacante: VacanteBloqueada, motivo: string, registroId: number, ahora: Date) {
    const usuarioId = vacante.empresa.usuarioId;
    const aviso = avisoRetiroEmpresa(vacante.titulo, motivo);
    const enlace = "/empresa/vacantes?tab=cerradas";
    await tx.notificacion.create({ data: {
        usuarioId, titulo: aviso.titulo, mensaje: aviso.notificacion, enlace, tipo: "GENERAL",
    } });
    await tx.$executeRaw`
        INSERT INTO "BandejaEstado" ("usuarioId", "revision", "updatedAt")
        VALUES (${usuarioId}, 1, NOW())
        ON CONFLICT ("usuarioId")
        DO UPDATE SET "revision" = "BandejaEstado"."revision" + 1, "updatedAt" = NOW()`;
    const cuenta = await tx.user.findUnique({ where: { id: usuarioId }, select: { correo: true } });
    if (!cuenta?.correo) return;
    await tx.outboxEvento.create({ data: {
        tipo: "VACANTE_RETIRADA", postulacionId: null, destinatarioEmail: cuenta.correo,
        asunto: aviso.asunto, titulo: aviso.titulo, mensaje: aviso.correo,
        enlace, enlaceTexto: "Ver mis vacantes", tipoColor: "WARNING",
        claveDeduplicacion: `vacante-retirada:${registroId}`, notBefore: ahora, estado: "PENDIENTE",
    } });
    enviarCorreosAlMomento();
}

/**
 * Retira la vacante. Orden de bloqueos: cuenta del admin → cuenta de la empresa → Empresa → Vacante →
 * Postulación. La cuenta de la empresa va antes que su Empresa, como en la desactivación y la baja
 * (`bloquearCuentaCascada`): el aviso a la empresa apunta a su cuenta, y tomarla al final cruzaría bloqueos con
 * ellas (revisión de KAN-46). Devuelve cuántos candidatos recibieron «No seleccionada».
 */
export async function retirarVacante(adminUsuarioId: number, vacanteId: number, motivo: unknown): Promise<{ respondidas: number }> {
    const motivoLimpio = validarMotivoRetiro(motivo);
    return ejecutarTransaccionSeleccion(async (tx) => {
        const usuario = await bloquearCuentaActor(tx, { usuarioId: adminUsuarioId, rol: RolUsuario.ADMIN, exigirVerificado: false });
        if (!usuario.admin || !puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, "admin.vacantes.retirar")) {
            throw new ErrorProcesoSeleccion("No tienes permisos para esta acción administrativa.");
        }
        const ruta = await tx.vacante.findUnique({ where: { id: vacanteId }, select: { empresa: { select: { usuarioId: true } } } });
        if (!ruta) throw new ErrorProcesoSeleccion("Vacante no encontrada.");
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ruta.empresa.usuarioId} FOR SHARE`;
        const vacante = await bloquearVacante(tx, vacanteId);
        if (!vacante) throw new ErrorProcesoSeleccion("Vacante no encontrada.");
        if (vacante.procesoConcluidoAt !== null) throw new ErrorProcesoSeleccion(AVISO_VACANTE_YA_CONCLUIDA);

        const ahora = new Date();
        const cambio = await tx.vacante.updateMany({
            where: { id: vacante.id, updatedAt: vacante.updatedAt, procesoConcluidoAt: null },
            data: {
                estatus: EstatusVacante.CERRADA,
                procesoConcluidoAt: ahora,
                causaConclusion: CAUSA_RETIRO_ESCUELA,
                cerrada_en: vacante.cerrada_en ?? ahora,
            },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La vacante cambió. Recarga la página e intenta de nuevo.");

        const respondidas = await responderPendientesAlCerrar(tx, {
            id: vacante.id, titulo: vacante.titulo, causaConclusion: CAUSA_RETIRO_ESCUELA,
            empresa: { usuarioId: vacante.empresa.usuarioId, nombre_comercial: vacante.empresa.nombre_comercial },
        }, ahora);

        const registro = await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_ADMIN, adminId: usuario.admin.id }, accion: ACCION_VACANTE_RETIRADA,
            objetivoTipo: OBJETIVO_VACANTE, objetivoId: vacante.id, motivo: motivoLimpio,
            antes: { estatus: vacante.estatus }, despues: { estatus: EstatusVacante.CERRADA, respondidas },
        });
        await avisarEmpresa(tx, vacante, motivoLimpio, registro.id, ahora);
        return { respondidas };
    });
}

type ClienteBitacora = Pick<Prisma.TransactionClient, "bitacoraAdmin">;

/** El motivo del retiro de cada vacante retirada, leído de la bitácora en una sola consulta. */
export async function motivosDeRetiro(db: ClienteBitacora, vacanteIds: number[]): Promise<Map<number, string>> {
    const motivos = new Map<number, string>();
    if (vacanteIds.length === 0) return motivos;
    const registros = await db.bitacoraAdmin.findMany({
        where: { objetivoTipo: OBJETIVO_VACANTE, objetivoId: { in: vacanteIds }, accion: ACCION_VACANTE_RETIRADA },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { objetivoId: true, motivo: true },
    });
    for (const registro of registros) {
        if (!motivos.has(registro.objetivoId) && registro.motivo) motivos.set(registro.objetivoId, registro.motivo);
    }
    return motivos;
}

/** Las vacantes retiradas de una lista: las que tienen la causa del retiro. */
export function idsRetiradas(vacantes: { id: number; causaConclusion: string | null }[]): number[] {
    return vacantes.filter((v) => v.causaConclusion === CAUSA_RETIRO_ESCUELA).map((v) => v.id);
}
