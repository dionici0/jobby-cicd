import { EstadoCuenta, RolUsuario, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { inicioDelDiaEnChetumal, sumarDias, type FechaCalendario } from "@/lib/fechasChetumal";
import { bloquearCascadasCuenta, bloquearCuentaCascada, omitirOutboxCuenta } from "@/lib/postulaciones/cascadasCuenta";
import { ErrorProcesoSeleccion, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { recorrerPorLotes, type ContextoTrabajo, type ResultadoElemento } from "./lotes";
import { anonimizarBitacoraDeCuenta } from "@/lib/cuentas/bitacora";

export const DIAS_REGISTRO_SIN_VERIFICAR = 7;

// Las cuentas admin no verifican su correo (RN-CTA-03): nunca entran en esta purga.
const ROLES_CON_REGISTRO = [RolUsuario.ESTUDIANTE, RolUsuario.EMPRESA];

/**
 * Fecha del último código enviado. El registro y cada reenvío guardan `ultimo_reenvio_at`. Antes de
 * KAN-52, el login lo borraba al entrar con un código vencido, y puede haber cuentas así. Sin ese dato,
 * el último cambio de la cuenta es posterior al último código, así que nunca se borra antes de tiempo.
 */
export function fechaUltimoCodigo(usuario: Pick<User, "ultimo_reenvio_at" | "updatedAt">): Date {
    return usuario.ultimo_reenvio_at ?? usuario.updatedAt;
}

/** Un último código anterior a este instante ya cumplió los 7 días en fechas de Chetumal. */
export function corteRegistrosSinVerificar(hoy: FechaCalendario): Date {
    return inicioDelDiaEnChetumal(sumarDias(hoy, 1 - DIAS_REGISTRO_SIN_VERIFICAR));
}

async function borrarRegistroSinVerificar(usuarioId: number, corte: Date): Promise<ResultadoElemento> {
    const borrado = await ejecutarTransaccionSeleccion(async (tx) => {
        const usuario = await bloquearCuentaCascada(tx, usuarioId);
        if (!usuario || usuario.estadoCuenta !== EstadoCuenta.PENDIENTE || !ROLES_CON_REGISTRO.some((rol) => rol === usuario.rol) ||
            fechaUltimoCodigo(usuario) >= corte) return false;
        const postulaciones = await bloquearCascadasCuenta(tx, usuarioId);
        await omitirOutboxCuenta(tx, postulaciones);
        // El token de recuperación se guarda por correo, sin relación con la cuenta.
        await tx.passwordResetToken.deleteMany({ where: { email: usuario.correo } });
        // RN-ADM-07: la bitácora se conserva sin sus datos (una matrícula que corrigió la escuela)
        await anonimizarBitacoraDeCuenta(tx, usuarioId);
        // Estudiante o Empresa se borran en cascada y liberan la matrícula o el RFC.
        const eliminado = await tx.user.deleteMany({
            where: { id: usuarioId, estadoCuenta: EstadoCuenta.PENDIENTE, updatedAt: usuario.updatedAt },
        });
        if (eliminado.count !== 1) throw new ErrorProcesoSeleccion("El registro cambió durante la limpieza.");
        return true;
    });
    return borrado ? "procesado" : "omitido";
}

/** RN-CTA-05: borra los registros de estudiante o empresa sin verificar 7 días después del último código. */
export async function purgarRegistrosSinVerificar({ hoy, presupuesto }: ContextoTrabajo) {
    const corte = corteRegistrosSinVerificar(hoy);
    return recorrerPorLotes({
        trabajo: "registrosSinVerificar",
        presupuesto,
        buscarLote: (despuesDeId, tamano) => prisma.user.findMany({
            where: {
                id: { gt: despuesDeId },
                estadoCuenta: EstadoCuenta.PENDIENTE,
                rol: { in: ROLES_CON_REGISTRO },
                OR: [
                    { ultimo_reenvio_at: { lt: corte } },
                    { ultimo_reenvio_at: null, updatedAt: { lt: corte } },
                ],
            },
            select: { id: true },
            orderBy: { id: "asc" },
            take: tamano,
        }),
        procesar: ({ id }) => borrarRegistroSinVerificar(id, corte),
    });
}
