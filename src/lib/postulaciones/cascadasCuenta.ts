import { EstadoCuenta, EstatusVacante, Prisma } from "@prisma/client";
import { fechaLimiteVigente } from "@/lib/fechasChetumal";
import { codigoVencido } from "@/lib/registro/registroPendiente";
import { ErrorProcesoSeleccion, ejecutarTransaccionSeleccion } from "./transaccion";
import { anonimizarBitacoraDeCuenta } from "@/lib/cuentas/bitacora";

export async function bloquearCuentaCascada(tx: Prisma.TransactionClient, usuarioId: number) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${usuarioId} FOR UPDATE`;
    return tx.user.findUnique({
        where: { id: usuarioId },
        include: { estudiante: true, empresa: true },
    });
}

// La cuenta ya debe estar bloqueada. Incluye ambas rutas de onDelete: Cascade.
export async function bloquearCascadasCuenta(tx: Prisma.TransactionClient, usuarioId: number) {
    await tx.$queryRaw`
        SELECT e.id FROM "Empresa" e
        WHERE e."usuarioId" = ${usuarioId} OR e.id IN (
            SELECT v."empresaId" FROM "Vacante" v
            JOIN "Postulacion" p ON p."vacanteId" = v.id
            JOIN "Estudiante" s ON s.id = p."estudianteId"
            WHERE s."usuarioId" = ${usuarioId}
        ) ORDER BY e.id FOR UPDATE OF e`;
    const dominioVacante = Prisma.sql`v."empresaId" IN (
        SELECT id FROM "Empresa" WHERE "usuarioId" = ${usuarioId}
    ) OR v.id IN (
        SELECT p."vacanteId" FROM "Postulacion" p
        JOIN "Estudiante" s ON s.id = p."estudianteId"
        WHERE s."usuarioId" = ${usuarioId}
    )`;
    await tx.$queryRaw`SELECT v.id FROM "Vacante" v
        WHERE ${dominioVacante} ORDER BY v.id FOR UPDATE OF v`;
    const dominioPost = Prisma.sql`p."estudianteId" IN (
        SELECT id FROM "Estudiante" WHERE "usuarioId" = ${usuarioId}
    ) OR p."vacanteId" IN (
        SELECT v.id FROM "Vacante" v JOIN "Empresa" e ON e.id = v."empresaId"
        WHERE e."usuarioId" = ${usuarioId}
    )`;
    const posts = await tx.$queryRaw<{ id: number }[]>`SELECT p.id FROM "Postulacion" p
        WHERE ${dominioPost} ORDER BY p.id FOR UPDATE OF p`;
    // Las asignaciones también pueden colgar directamente de una vacante.
    await tx.$queryRaw`SELECT a.id FROM "AsignacionPlaza" a
        WHERE a."postulacionId" IN (SELECT p.id FROM "Postulacion" p WHERE ${dominioPost})
        OR a."vacanteId" IN (
            SELECT v.id FROM "Vacante" v JOIN "Empresa" e ON e.id = v."empresaId"
            WHERE e."usuarioId" = ${usuarioId}
        )
        ORDER BY a.id FOR UPDATE OF a`;
    return posts.map((post) => post.id);
}

export async function omitirOutboxCuenta(tx: Prisma.TransactionClient, postulacionIds: number[]) {
    if (postulacionIds.length === 0) return;
    await tx.outboxEvento.updateMany({
        where: { postulacionId: { in: postulacionIds }, estado: { in: ["PENDIENTE", "ERROR"] } },
        data: { estado: "OMITIDO" },
    });
}

/**
 * Baja del estudiante: antes de cancelar sus postulaciones (RN-CTA-12), se avisa a
 * cada empresa donde tenia una plaza CONFIRMADA o una reserva vigente. Si la vacante estaba
 * cerrada por CUPO_CUBIERTO y la plaza liberada era confirmada, se reabre:
 * ABIERTA si la fecha sigue vigente, VENCIDA si ya paso (la empresa decide si extiende) y
 * PAUSADA si la empresa no esta APROBADA. Los candidatos ya rechazados por cupo no se tocan.
 * El aviso va solo a la campana de la empresa (RN-NOT-03) y no nombra al estudiante (DEC-069).
 * Requiere que bloquearCascadasCuenta ya haya bloqueado Empresa -> Vacante -> Postulacion -> Asignacion.
 * Devuelve las postulaciones cuya empresa ya recibió este aviso.
 */
export async function liberarPlazasPorSuspensionEstudiante(
    tx: Prisma.TransactionClient, estudianteId: number, ahora: Date,
): Promise<number[]> {
    const asignaciones = await tx.asignacionPlaza.findMany({
        where: {
            postulacion: { estudianteId },
            OR: [{ estatus: "CONFIRMADA" }, { estatus: "RESERVADA", expiraAt: { gt: ahora } }],
        },
        orderBy: { id: "asc" },
        include: {
            vacante: { include: { empresa: { select: {
                estatus_verificacion: true,
                usuario: { select: { id: true, estadoCuenta: true } },
            } } } },
        },
    });

    for (const asignacion of asignaciones) {
        const vacante = asignacion.vacante;
        const empresa = vacante.empresa;
        let estatusReapertura: EstatusVacante | null = null;

        // Una empresa desactivada no recupera vacantes: su cierre es definitivo (RN-CTA-11, KAN-45)
        if (asignacion.estatus === "CONFIRMADA" && vacante.estatus === EstatusVacante.CERRADA &&
            vacante.causaConclusion === "CUPO_CUBIERTO" && empresa.usuario.estadoCuenta === EstadoCuenta.ACTIVA) {
            const confirmadasRestantes = await tx.asignacionPlaza.count({ where: {
                vacanteId: vacante.id, estatus: "CONFIRMADA", postulacion: { estudianteId: { not: estudianteId } },
            } });
            if (confirmadasRestantes < vacante.numPosiciones) {
                estatusReapertura = empresa.estatus_verificacion !== "APROBADA"
                    ? EstatusVacante.PAUSADA
                    : fechaLimiteVigente(vacante.fecha_limite) ? EstatusVacante.ABIERTA : EstatusVacante.VENCIDA;
                const reapertura = await tx.vacante.updateMany({
                    where: { id: vacante.id, updatedAt: vacante.updatedAt, estatus: EstatusVacante.CERRADA, causaConclusion: "CUPO_CUBIERTO" },
                    data: { estatus: estatusReapertura, procesoConcluidoAt: null, causaConclusion: null, cerrada_en: null },
                });
                if (reapertura.count !== 1) throw new ErrorProcesoSeleccion("Una vacante cambió durante la suspensión. Vuelve a intentarlo.");
                // El cierre ya no aplica: los pendientes siguen en proceso y los ya rechazados se conservan.
                await tx.trabajoCierre.updateMany({
                    where: { vacanteId: vacante.id, estado: { in: ["PENDIENTE", "EN_PROCESO"] } },
                    data: { estado: "CANCELADO", ultimoError: "Vacante reabierta: plaza liberada por suspensión de cuenta.",
                        version: { increment: 1 }, updatedAt: ahora },
                });
            }
        }

        const plaza = asignacion.estatus === "CONFIRMADA" ? "su plaza confirmada" : "su reserva de plaza";
        const detalle = estatusReapertura === EstatusVacante.ABIERTA
            ? " La vacante se reabrió y vuelve a recibir postulaciones."
            : estatusReapertura === EstatusVacante.VENCIDA
                ? " La vacante se reabrió, pero su fecha límite ya pasó: extiéndela para volver a recibir postulaciones."
                : estatusReapertura === EstatusVacante.PAUSADA
                    ? " La vacante se reabrió en pausa."
                    : " Ese lugar vuelve a estar disponible.";
        const titulo = estatusReapertura ? "Plaza liberada: vacante reabierta" : "Plaza liberada";
        const mensaje = `La persona que tenía ${plaza} en «${vacante.titulo}» ya no está disponible en Joby, así que quedó liberada.${detalle}`;

        await tx.notificacion.create({ data: {
            usuarioId: empresa.usuario.id, titulo, mensaje, enlace: "/empresa/vacantes", tipo: "GENERAL",
        } });
        await tx.$executeRaw`
            INSERT INTO "BandejaEstado" ("usuarioId", "revision", "updatedAt")
            VALUES (${empresa.usuario.id}, 1, NOW())
            ON CONFLICT ("usuarioId")
            DO UPDATE SET "revision" = "BandejaEstado"."revision" + 1, "updatedAt" = NOW()
        `;
    }
    return asignaciones.map((asignacion) => asignacion.postulacionId);
}

/**
 * Borra un registro pendiente cuyo código ya venció, para liberar su matrícula o RFC (RN-CTA-06,
 * DEC-074). `otpExpiradoEsperado` es la expiración que se leyó (`null` si ya se había borrado): si
 * cambió o el código volvió a estar vigente, no borra nada. No hay forma de borrar un pendiente con
 * el código vigente.
 */
export async function eliminarCuentaNoVerificada(usuarioId: number, otpExpiradoEsperado: Date | null) {
    return borrarRegistroPendiente(usuarioId, otpExpiradoEsperado, { soloConCodigoVencido: true });
}

/**
 * HZ-96 (KAN-29): el código del registro no se pudo enviar, así que el registro recién creado se deshace y el correo, la
 * matrícula o el RFC quedan libres para reintentar. Solo borra si la cuenta sigue pendiente con el mismo código, es
 * decir, si nadie la tocó desde que se creó.
 */
export async function deshacerRegistroSinCodigo(usuarioId: number, otpExpiresAt: Date) {
    return borrarRegistroPendiente(usuarioId, otpExpiresAt, { soloConCodigoVencido: false });
}

async function borrarRegistroPendiente(
    usuarioId: number,
    otpEsperado: Date | null,
    { soloConCodigoVencido }: { soloConCodigoVencido: boolean },
) {
    return ejecutarTransaccionSeleccion(async (tx) => {
        const usuario = await bloquearCuentaCascada(tx, usuarioId);
        const ahora = new Date();
        if (!usuario || usuario.estadoCuenta !== EstadoCuenta.PENDIENTE) return false;
        const mismaExpiracion = usuario.otpExpiresAt?.getTime() === otpEsperado?.getTime();
        if (!mismaExpiracion || (soloConCodigoVencido && !codigoVencido(usuario.otpExpiresAt, ahora))) return false;
        const ids = await bloquearCascadasCuenta(tx, usuarioId);
        await omitirOutboxCuenta(tx, ids);
        // RN-ADM-07: la bitácora se conserva sin sus datos (una matrícula que corrigió la escuela)
        await anonimizarBitacoraDeCuenta(tx, usuarioId);
        const vencimiento = !otpEsperado ? null
            : soloConCodigoVencido ? { equals: otpEsperado, lt: new Date() } : { equals: otpEsperado };
        const eliminado = await tx.user.deleteMany({ where: {
            id: usuarioId,
            estadoCuenta: EstadoCuenta.PENDIENTE,
            otpExpiresAt: vencimiento,
        } });
        // Un conflicto debe abortar tambien la supresion de outbox.
        if (eliminado.count !== 1) throw new ErrorProcesoSeleccion("El registro cambió. Vuelve a intentarlo.");
        return true;
    });
}
