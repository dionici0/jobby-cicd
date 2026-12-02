import { Prisma } from "@prisma/client";

/*
 * RN-ADM-07 (DEC-050): bitácora de las acciones de los admins (`BitacoraAdmin`).
 * - `actorTipo`: quién hizo la acción. ADMIN (con `adminId`, o null si ese admin ya se borró), SISTEMA
 *   (una acción automática) o EMPRESA (el cambio de su correo, KAN-38; el envío de su solicitud, KAN-47).
 * - `actorNombre`: el nombre del admin en la fecha (KAN-47); el historial no muestra el de hoy.
 * - `objetivoTipo` y `objetivoId`: sobre qué. ESTUDIANTE → `Estudiante.id`; EMPRESA → `Empresa.id`;
 *   VACANTE → `Vacante.id`; ADMIN → `Admin.id`; REPORTE → `Reporte.id`; PUBLICACION → `Publicacion.id`;
 *   PUBLICACION_GRUPO → `PublicacionGrupoCarrera.id`; CUENTA → `User.id` de una cuenta que ya se borró y no era de un
 *   estudiante (el borrado de la baja de un estudiante usa ESTUDIANTE); CONSULTA → `ConsultaSoporte.id` (KAN-44).
 * - `antes` y `despues` pueden tener datos personales (por ejemplo, la matrícula): se vacían cuando se
 *   borra la cuenta del estudiante, en cualquiera de los tres borrados. El `motivo` lo escribe la escuela
 *   y se conserva: no debe llevar datos personales.
 * - No tiene pantalla propia (PM, 2026-11-22): lo de una empresa se ve en el «Historial de la cuenta» de su ficha.
 */

export const ACTOR_ADMIN = "ADMIN";
export const ACTOR_SISTEMA = "SISTEMA";
export const ACTOR_EMPRESA = "EMPRESA";
export const OBJETIVO_ESTUDIANTE = "ESTUDIANTE";
export const OBJETIVO_EMPRESA = "EMPRESA";
export const OBJETIVO_VACANTE = "VACANTE";
export const OBJETIVO_ADMIN = "ADMIN";
export const OBJETIVO_REPORTE = "REPORTE";
export const OBJETIVO_CUENTA = "CUENTA";
export const OBJETIVO_PUBLICACION = "PUBLICACION";
export const OBJETIVO_PUBLICACION_GRUPO = "PUBLICACION_GRUPO";
export const OBJETIVO_CONSULTA = "CONSULTA";

// Acciones sobre cuentas, admins y moderación (las de una empresa están en `src/lib/empresas/accionesBitacora.ts`)
export const ACCION_CUENTA_DESACTIVADA = "CUENTA_DESACTIVADA";
export const ACCION_CUENTA_REACTIVADA = "CUENTA_REACTIVADA";
export const ACCION_CUENTA_BORRADA = "CUENTA_BORRADA";
export const ACCION_ADMIN_CREADO = "ADMIN_CREADO";
export const ACCION_ADMIN_DESACTIVADO = "ADMIN_DESACTIVADO";
export const ACCION_ADMIN_REACTIVADO = "ADMIN_REACTIVADO";
export const ACCION_ADMIN_DATOS_CAMBIADOS = "ADMIN_DATOS_CAMBIADOS";
export const ACCION_PUBLICACION_RETIRADA = "PUBLICACION_RETIRADA";
export const ACCION_PUBLICACION_GRUPO_ELIMINADA = "PUBLICACION_GRUPO_ELIMINADA";
export const ACCION_REPORTE_RESUELTO = "REPORTE_RESUELTO";
export const ACCION_VACANTE_VENCIDA = "VACANTE_VENCIDA";
export const ACCION_VACANTE_CERRADA_POR_SUSPENSION = "VACANTE_CERRADA_POR_SUSPENSION";
// KAN-44 (DEC-050, PM 2026-11-23): la bandeja de consultas del Centro de ayuda
export const ACCION_CONSULTA_ATENDIDA = "CONSULTA_ATENDIDA";
export const ACCION_CONSULTA_REGRESADA_A_PENDIENTES = "CONSULTA_REGRESADA_A_PENDIENTES";

export type ActorBitacora =
    | { tipo: typeof ACTOR_ADMIN; adminId: number; nombre?: string | null }
    | { tipo: typeof ACTOR_SISTEMA }
    | { tipo: typeof ACTOR_EMPRESA };

export type EntradaBitacora = {
    actor: ActorBitacora;
    accion: string;
    objetivoTipo: string;
    objetivoId: number;
    motivo?: string | null;
    antes?: Prisma.InputJsonValue;
    despues?: Prisma.InputJsonValue;
};

type ClienteBitacora = Pick<Prisma.TransactionClient, "bitacoraAdmin" | "admin">;

/** El nombre de un admin como se muestra en los historiales; null si todavía no lo tiene. */
export function nombreDeAdmin(admin: { nombre: string; apellidoPaterno: string } | null | undefined): string | null {
    if (!admin) return null;
    return `${admin.nombre} ${admin.apellidoPaterno}`.trim() || null;
}

/**
 * Quién hizo una acción, para los historiales: el nombre del admin en la fecha; en los registros anteriores a KAN-47,
 * el de hoy.
 */
export function quienEnBitacora(registro: {
    actorTipo: string;
    actorNombre: string | null;
    admin: { nombre: string; apellidoPaterno: string } | null;
}): string {
    if (registro.actorTipo === ACTOR_SISTEMA) return "Sistema";
    if (registro.actorTipo === ACTOR_EMPRESA) return "La empresa";
    if (registro.actorNombre) return registro.actorNombre;
    if (!registro.admin) return "Un admin que ya no existe";
    return nombreDeAdmin(registro.admin) ?? "Un admin";
}

/** RN-ADM-07: guarda una acción en la bitácora, con el nombre del admin en la fecha. */
export async function registrarEnBitacora(cliente: ClienteBitacora, entrada: EntradaBitacora) {
    const { actor } = entrada;
    let actorNombre: string | null = null;
    if (actor.tipo === ACTOR_ADMIN) {
        actorNombre = actor.nombre !== undefined
            ? actor.nombre
            : nombreDeAdmin(await cliente.admin.findUnique({
                  where: { id: actor.adminId }, select: { nombre: true, apellidoPaterno: true },
              }));
    }
    return cliente.bitacoraAdmin.create({
        data: {
            actorTipo: actor.tipo,
            adminId: actor.tipo === ACTOR_ADMIN ? actor.adminId : null,
            actorNombre,
            accion: entrada.accion,
            objetivoTipo: entrada.objetivoTipo,
            objetivoId: entrada.objetivoId,
            motivo: entrada.motivo ?? null,
            ...(entrada.antes !== undefined ? { antes: entrada.antes } : {}),
            ...(entrada.despues !== undefined ? { despues: entrada.despues } : {}),
        },
    });
}

/** Vacía los datos de antes y después de la bitácora sobre un estudiante cuya cuenta se borra. */
export async function anonimizarBitacoraDeEstudiante(tx: Prisma.TransactionClient, estudianteId: number) {
    await tx.bitacoraAdmin.updateMany({
        where: { objetivoTipo: OBJETIVO_ESTUDIANTE, objetivoId: estudianteId },
        data: { antes: Prisma.DbNull, despues: Prisma.DbNull },
    });
}

/** Lo mismo, a partir de la cuenta: para los borrados de registros sin verificar. */
export async function anonimizarBitacoraDeCuenta(tx: Prisma.TransactionClient, usuarioId: number) {
    const estudiante = await tx.estudiante.findUnique({ where: { usuarioId }, select: { id: true } });
    if (estudiante) await anonimizarBitacoraDeEstudiante(tx, estudiante.id);
}
