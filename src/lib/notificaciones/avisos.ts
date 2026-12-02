import type { Prisma } from "@prisma/client";

type TxClient = Prisma.TransactionClient;

export type AvisoCampana = {
    usuarioId: number;
    titulo: string;
    mensaje: string;
    enlace?: string | null;
};

/**
 * RN-NOT-02: deja uno o varios avisos en la campana en la misma operación del evento y sube la revisión de la bandeja
 * de cada destinatario, para que su campana los muestre en la siguiente consulta.
 */
export async function avisarEnCampana(tx: TxClient, avisos: AvisoCampana | AvisoCampana[]): Promise<void> {
    const lista = Array.isArray(avisos) ? avisos : [avisos];
    if (lista.length === 0) return;
    await tx.notificacion.createMany({
        data: lista.map((aviso) => ({
            usuarioId: aviso.usuarioId, tipo: "GENERAL" as const, titulo: aviso.titulo, mensaje: aviso.mensaje,
            enlace: aviso.enlace ?? null,
        })),
    });
    for (const usuarioId of new Set(lista.map((aviso) => aviso.usuarioId))) {
        await tx.bandejaEstado.upsert({
            where: { usuarioId }, create: { usuarioId, revision: BigInt(1) },
            update: { revision: { increment: BigInt(1) } },
        });
    }
}

/**
 * RN-NOT-05 (DEC-055): los admins que reciben los avisos de la escuela. Solo los activos (PM, 2026-11-22): no los
 * desactivados ni los que todavía no crean su contraseña.
 */
export function adminsQueRecibenAvisos(tx: TxClient) {
    return tx.user.findMany({
        where: { rol: "ADMIN", estadoCuenta: "ACTIVA", admin: { isNot: null } },
        select: { id: true, correo: true },
        orderBy: { id: "asc" },
    });
}
