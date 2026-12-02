import { prisma } from "@/lib/prisma";
import {
    ACCION_CONSULTA_ATENDIDA, ACCION_CONSULTA_REGRESADA_A_PENDIENTES, ACTOR_ADMIN, OBJETIVO_CONSULTA, nombreDeAdmin,
    registrarEnBitacora,
} from "@/lib/cuentas/bitacora";

/** El cambio no se hizo: la consulta no existe o ya estaba como se pedía (otro admin se adelantó). */
export class ErrorConsulta extends Error {}

type AdminQueAtiende = { id: number; nombre: string; apellidoPaterno: string };

/**
 * RN-NOT-10 (DEC-056, KAN-44): marca la consulta como atendida, con el admin en la fecha, y lo deja en la bitácora
 * (DEC-050, PM 2026-11-23), sin datos de quien escribió. El cambio es condicional: si dos admins la marcan a la vez,
 * solo uno la cambia y solo queda un registro.
 */
export async function marcarConsultaAtendida(admin: AdminQueAtiende, consultaId: number, ahora = new Date()): Promise<void> {
    const nombre = nombreDeAdmin(admin);
    await prisma.$transaction(async (tx) => {
        const { count } = await tx.consultaSoporte.updateMany({
            where: { id: consultaId, atendidaAt: null },
            data: { atendidaAt: ahora, atendidaPorAdminId: admin.id, atendidaPorNombre: nombre },
        });
        if (count === 0) {
            const existe = await tx.consultaSoporte.count({ where: { id: consultaId } });
            throw new ErrorConsulta(existe ? "Esta consulta ya estaba marcada como atendida." : "Esta consulta ya no existe.");
        }
        await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_ADMIN, adminId: admin.id, nombre },
            accion: ACCION_CONSULTA_ATENDIDA, objetivoTipo: OBJETIVO_CONSULTA, objetivoId: consultaId,
            antes: { estado: "PENDIENTE" }, despues: { estado: "ATENDIDA" },
        });
    });
}

/** La regresa a «Pendientes» si se marcó por error (PM, 2026-11-23), también con su registro en la bitácora. */
export async function regresarConsultaAPendientes(admin: AdminQueAtiende, consultaId: number): Promise<void> {
    const nombre = nombreDeAdmin(admin);
    await prisma.$transaction(async (tx) => {
        const { count } = await tx.consultaSoporte.updateMany({
            where: { id: consultaId, atendidaAt: { not: null } },
            data: { atendidaAt: null, atendidaPorAdminId: null, atendidaPorNombre: null },
        });
        if (count === 0) {
            const existe = await tx.consultaSoporte.count({ where: { id: consultaId } });
            throw new ErrorConsulta(existe ? "Esta consulta ya está en pendientes." : "Esta consulta ya no existe.");
        }
        await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_ADMIN, adminId: admin.id, nombre },
            accion: ACCION_CONSULTA_REGRESADA_A_PENDIENTES, objetivoTipo: OBJETIVO_CONSULTA, objetivoId: consultaId,
            antes: { estado: "ATENDIDA" }, despues: { estado: "PENDIENTE" },
        });
    });
}
