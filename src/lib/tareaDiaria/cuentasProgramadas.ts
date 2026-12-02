import { Prisma, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { inicioDelDiaEnChetumal, type FechaCalendario } from "@/lib/fechasChetumal";
import { bloquearCascadasCuenta, bloquearCuentaCascada, omitirOutboxCuenta } from "@/lib/postulaciones/cascadasCuenta";
import { ErrorProcesoSeleccion, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { recorrerPorLotes, type ContextoTrabajo, type ResultadoElemento } from "./lotes";
import { ESTUDIANTE_DADO_DE_BAJA } from "@/lib/cuentas/visibilidad";
import {
    ACCION_CUENTA_BORRADA, ACTOR_SISTEMA, OBJETIVO_CUENTA, OBJETIVO_ESTUDIANTE, anonimizarBitacoraDeEstudiante, registrarEnBitacora,
} from "@/lib/cuentas/bitacora";

/** RN-CTA-19: el texto de una invitación de chat conservada, sin el nombre del estudiante. */
export const TEXTO_INVITACION_SIN_DESTINATARIO = "Invitación de chat a un estudiante que se dio de baja.";

type CuentaProgramada = Pick<User, "id" | "scheduledDeletionAt" | "updatedAt">;

/**
 * HZ-89 (PM, 2026-11-05): el aviso de la baja dice "tienes hasta el día X", así que la cuenta se borra en
 * la corrida del día siguiente: se borra una baja programada antes de que empiece hoy en Chetumal (DEC-061).
 */
export function corteCuentasProgramadas(hoy: FechaCalendario): Date {
    return inicioDelDiaEnChetumal(hoy);
}

/**
 * Prepara el borrado de la cuenta en instrucciones aparte (RN-CTA-19, DEC-080):
 * - deja sin autor lo que se conserva: mensajes, invitaciones de chat, publicaciones, comentarios y
 *   reportes. En una sola cascada, PostgreSQL pondría en null dos llaves de la misma fila (un mensaje tiene
 *   emisor usuario y emisor perfil) y rechaza el borrado (`Mensaje_*_fkey`); los `SET NULL` del esquema
 *   quedan de respaldo;
 * - borra los permisos de sus documentos, que se borran con su perfil;
 * - quita su nombre de lo que se conserva: la evidencia de moderación y el texto de sus invitaciones;
 * - borra sus correos en cola y su enlace de recuperación;
 * - descuenta sus reacciones y compartidos de las publicaciones de otros, porque se borran en cascada.
 */
async function conservarSinAutor(tx: Prisma.TransactionClient, usuarioId: number, correo: string) {
    const estudiante = await tx.estudiante.findUnique({
        where: { usuarioId }, select: { id: true, perfilComunidad: { select: { id: true } } },
    });
    const perfilId = estudiante?.perfilComunidad?.id ?? null;
    const usuarioOPerfil = <W>(porUsuario: W, porPerfil: W): { OR: W[] } => ({ OR: perfilId ? [porUsuario, porPerfil] : [porUsuario] });

    if (perfilId) {
        // La evidencia de moderación se conserva sin su nombre (antes de quitar el autor, que la ubica)
        await tx.$executeRaw`
            UPDATE "ReporteEvidencia" e
            SET "contenidoTexto" = ${ESTUDIANTE_DADO_DE_BAJA}, "metadatosSnapshot" = '{}'::jsonb
            FROM "Reporte" r
            WHERE e."reporteId" = r.id AND r."perfilReportadoId" = ${perfilId}`;
        await tx.$executeRaw`
            UPDATE "ReporteEvidencia" e
            SET "metadatosSnapshot" = jsonb_set(e."metadatosSnapshot", '{autorNombre}', to_jsonb(${ESTUDIANTE_DADO_DE_BAJA}::text))
            FROM "Reporte" r JOIN "Publicacion" p ON p.id = r."publicacionId"
            WHERE e."reporteId" = r.id AND p."autorPerfilId" = ${perfilId} AND e."metadatosSnapshot" ? 'autorNombre'`;
        // Sus reacciones y compartidos se borran con su perfil: los contadores de los demás bajan
        await tx.$executeRaw`
            UPDATE "Publicacion" p SET "conteoReacciones" = GREATEST(p."conteoReacciones" - r.n, 0)
            FROM (SELECT "publicacionId", COUNT(*)::int AS n FROM "ReaccionPublicacion" WHERE "perfilId" = ${perfilId} GROUP BY 1) r
            WHERE p.id = r."publicacionId"`;
        await tx.$executeRaw`
            UPDATE "Publicacion" p SET "conteoCompartidos" = GREATEST(p."conteoCompartidos" - c.n, 0)
            FROM (SELECT "publicacionId", COUNT(*)::int AS n FROM "CompartidoPublicacion" WHERE "actorPerfilId" = ${perfilId} GROUP BY 1) c
            WHERE p.id = c."publicacionId"`;
        // Sus documentos se borran (RN-CTA-19); los mensajes que los mostraban se quedan sin documento
        await tx.permisoDocumento.deleteMany({ where: { OR: [{ otorgadoPorPerfilId: perfilId }, { beneficiarioPerfilId: perfilId }] } });
        await tx.reporte.updateMany({ where: { perfilReportadoId: perfilId }, data: { perfilReportadoId: null } });
        await tx.solicitudContacto.updateMany({ where: { emisorPerfilId: perfilId }, data: { emisorPerfilId: null } });
        await tx.solicitudContacto.updateMany({
            where: { receptorPerfilId: perfilId },
            data: { receptorPerfilId: null, mensaje: TEXTO_INVITACION_SIN_DESTINATARIO },
        });
    }
    if (estudiante) {
        // Sus testimonios se borran con su cuenta, como antes; los reportes sobre ellos se conservan
        await tx.reporte.updateMany({ where: { testimonio: { estudianteId: estudiante.id } }, data: { testimonioId: null } });
        // RN-ADM-07: la bitácora se conserva, pero sin sus datos personales (como la matrícula corregida)
        await anonimizarBitacoraDeEstudiante(tx, estudiante.id);
    }
    await tx.mensaje.updateMany({
        where: usuarioOPerfil<Prisma.MensajeWhereInput>({ emisorUsuarioId: usuarioId }, { emisorPerfilId: perfilId }),
        data: { emisorUsuarioId: null, emisorPerfilId: null },
    });
    await tx.comentarioPublicacion.updateMany({
        where: usuarioOPerfil<Prisma.ComentarioPublicacionWhereInput>({ autorUsuarioId: usuarioId }, { autorPerfilId: perfilId }),
        data: { autorUsuarioId: null, autorPerfilId: null },
    });
    await tx.publicacion.updateMany({
        where: usuarioOPerfil<Prisma.PublicacionWhereInput>({ creadoPorUsuarioId: usuarioId }, { autorPerfilId: perfilId }),
        data: { creadoPorUsuarioId: null, autorPerfilId: null },
    });
    await tx.publicacionGrupoCarrera.updateMany({
        where: usuarioOPerfil<Prisma.PublicacionGrupoCarreraWhereInput>({ autorUsuarioId: usuarioId }, { autorPerfilId: perfilId }),
        data: { autorUsuarioId: null, autorPerfilId: null },
    });
    await tx.reporte.updateMany({
        where: usuarioOPerfil<Prisma.ReporteWhereInput>({ denuncianteUsuarioId: usuarioId }, { denunciantePerfilId: perfilId }),
        data: { denuncianteUsuarioId: null, denunciantePerfilId: null },
    });
    // Sus correos en cola y su enlace de recuperación llevan su correo
    await tx.outboxEvento.deleteMany({ where: { destinatarioEmail: correo } });
    await tx.passwordResetToken.deleteMany({ where: { email: correo } });
}

/**
 * RN-CTA-19 (DEC-010): se borran la cuenta, el perfil, el CV y las fotos (los archivos viven en la base).
 * RN-CTA-12 (DEC-009): sus postulaciones se conservan sin datos personales, sin copia del perfil ni CV, y
 * la empresa las ve como "Estudiante dado de baja". Lo demás que se conserva, en `conservarSinAutor`.
 */
async function borrarCuentaProgramada(candidato: CuentaProgramada, corte: Date): Promise<ResultadoElemento> {
    const borrada = await ejecutarTransaccionSeleccion(async (tx) => {
        const actual = await bloquearCuentaCascada(tx, candidato.id);
        // DEC-014: solo se borra una baja solicitada; desactivar la cuenta cancela el borrado (DEC-011)
        if (!actual?.scheduledDeletionAt || actual.estadoCuenta !== "BAJA_SOLICITADA" || actual.scheduledDeletionAt >= corte ||
            actual.scheduledDeletionAt.getTime() !== candidato.scheduledDeletionAt?.getTime() ||
            actual.updatedAt.getTime() !== candidato.updatedAt.getTime()) return false;
        const postulaciones = await bloquearCascadasCuenta(tx, candidato.id);
        await omitirOutboxCuenta(tx, postulaciones);
        // Sus archivos de CV se borran en cascada con el estudiante (RN-POS-05); las postulaciones quedan sin CV
        await tx.postulacion.updateMany({
            where: { estudiante: { usuarioId: candidato.id } },
            data: { cvArchivoId: null, perfil_snapshot: Prisma.DbNull },
        });
        await conservarSinAutor(tx, candidato.id, actual.correo);
        const resultado = await tx.user.deleteMany({ where: {
            id: candidato.id,
            estadoCuenta: "BAJA_SOLICITADA",
            updatedAt: candidato.updatedAt,
            scheduledDeletionAt: { equals: candidato.scheduledDeletionAt, lt: corte },
        } });
        if (resultado.count !== 1) throw new ErrorProcesoSeleccion("La cuenta cambió durante la limpieza.");
        // RN-ADM-07 (DEC-050): el borrado automático queda como «Sistema», sin datos personales
        await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_SISTEMA }, accion: ACCION_CUENTA_BORRADA,
            ...(actual.estudiante
                ? { objetivoTipo: OBJETIVO_ESTUDIANTE, objetivoId: actual.estudiante.id }
                : { objetivoTipo: OBJETIVO_CUENTA, objetivoId: candidato.id }),
            antes: { estadoCuenta: "BAJA_SOLICITADA" },
        });
        return true;
    });
    return borrada ? "procesado" : "omitido";
}

/** DEC-010: borra las cuentas cuya baja programada ya llegó. Una cuenta que falla no detiene a las demás. */
export async function borrarCuentasProgramadas({ hoy, presupuesto }: ContextoTrabajo) {
    const corte = corteCuentasProgramadas(hoy);
    return recorrerPorLotes({
        trabajo: "cuentasProgramadas",
        presupuesto,
        buscarLote: (despuesDeId, tamano) => prisma.user.findMany({
            where: { id: { gt: despuesDeId }, estadoCuenta: "BAJA_SOLICITADA", scheduledDeletionAt: { lt: corte } },
            select: { id: true, scheduledDeletionAt: true, updatedAt: true },
            orderBy: { id: "asc" },
            take: tamano,
        }),
        procesar: (candidato) => borrarCuentaProgramada(candidato, corte),
    });
}
