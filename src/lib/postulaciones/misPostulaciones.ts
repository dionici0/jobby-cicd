import { EstadoCuenta, EstatusPostulacion, type EstatusEmpresa, type Prisma } from "@prisma/client";
import { SELECT_EMPRESA_HISTORIAL, empresaEnHistorial } from "@/lib/cuentas/empresaEnHistorial";
import { urlCVPostulacion } from "@/lib/cv/archivoCV";
import { DIAS_VISIBLES_ESTADO_TERMINAL, canceladaConLaCuenta } from "@/lib/reglasPostulacion";
import { getFiltroPostulacionDef, type FiltroPostulaciones } from "@/lib/vacanteEstatus";
import { FILTRO_EVENTO_TARJETA, mensajeParaTarjeta } from "./mensajeTarjeta";
import { leerSnapshotPerfil } from "./snapshot";
import { avisoEstadoEmpresa } from "@/lib/empresas/permisosEmpresa";
import { estaEncendido } from "@/lib/interruptores";

const TERMINADAS = [EstatusPostulacion.RECHAZADA, EstatusPostulacion.CANCELADA];

/**
 * RN-POS-14 (DEC-041): «Todas» deja fuera las No seleccionadas y Canceladas con más de 30 días de terminadas; cada
 * pestaña muestra todas las suyas. El filtro va en la consulta, así los conteos y «Cargar más» coinciden con lo que
 * se ve. La fecha de término es la de cancelación, si no la de resolución y, sin ninguna, la de envío.
 */
export function filtroPestanaPostulaciones(
    estudianteId: number,
    filtro: FiltroPostulaciones,
    ahora: Date = new Date(),
): Prisma.PostulacionWhereInput {
    const { estatus } = getFiltroPostulacionDef(filtro);
    if (estatus.length > 0) return { estudianteId, estatus: { in: estatus } };
    const limite = new Date(ahora.getTime() - DIAS_VISIBLES_ESTADO_TERMINAL * 24 * 60 * 60 * 1000);
    return {
        estudianteId,
        OR: [
            { estatus: { notIn: TERMINADAS } },
            { canceladaAt: { gte: limite } },
            { canceladaAt: null, resueltaAt: { gte: limite } },
            { canceladaAt: null, resueltaAt: null, createdAt: { gte: limite } },
        ],
    };
}

/**
 * RN-POS-12 y RN-POS-05: lo único que se lee para cada tarjeta. Sin notas internas, sin datos privados de la empresa,
 * sin el CV y sin la copia de la vacante (que trae el nombre real de la empresa, RN-GEN-05). La copia del perfil se
 * lee aquí, pero a la tarjeta solo llega lo que muestra «Ver mi envío».
 */
export const SELECT_TARJETA_POSTULACION = {
    id: true,
    estatus: true,
    createdAt: true,
    editableHasta: true,
    motivoResolucion: true,
    vacanteId: true,
    cvArchivoId: true,
    perfil_snapshot: true,
    vacante: {
        select: {
            id: true, empresaId: true, titulo: true, estatus: true, descripcion: true, tipo_contrato: true,
            modalidad: true, horario: true, estado: true, municipio: true, sueldo_min: true, sueldo_max: true,
            habilidades_req: true, idiomas_req: true, createdAt: true,
            empresa: { select: SELECT_EMPRESA_HISTORIAL },
        },
    },
    solicitudesContacto: { where: { estatus: "PENDIENTE" }, select: { id: true }, take: 1 },
    eventos: {
        where: FILTRO_EVENTO_TARJETA,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: { mensajePublico: true, autorMensaje: true },
    },
} as const satisfies Prisma.PostulacionSelect;

export type PostulacionLeidaTarjeta = Prisma.PostulacionGetPayload<{ select: typeof SELECT_TARJETA_POSTULACION }>;

/**
 * RN-EMP-17 (DEC-019, DEC-026, DEC-029, DEC-064): el aviso neutro de una postulación en proceso cuando la empresa está
 * en correcciones, en revisión o suspendida. Se arma aquí, en el servidor: al navegador y a la app solo llega el
 * texto, nunca el motivo del admin. Lo comparten «Mis postulaciones» y `GET /api/v1/postulaciones`.
 */
export function avisoEmpresaDePostulacion(
    estatusPostulacion: EstatusPostulacion,
    empresa: { estatus_verificacion: EstatusEmpresa; usuario: { estadoCuenta: EstadoCuenta } | null },
): string | null {
    return avisoEstadoEmpresa({
        estatusEmpresa: empresa.estatus_verificacion,
        cuentaActiva: empresa.usuario?.estadoCuenta === EstadoCuenta.ACTIVA,
        estatusPostulacion,
    });
}

/** Lo que recibe la tarjeta (un componente del navegador). */
export function aTarjetaPostulacion(postulacion: PostulacionLeidaTarjeta) {
    // La causa del cierre no viaja: delataría, por ejemplo, la suspensión de la empresa aunque el mensaje sea neutro
    const { perfil_snapshot, cvArchivoId, solicitudesContacto, eventos, vacante, motivoResolucion, ...datos } = postulacion;
    // RN-GEN-05: una empresa que ya no se muestra aparece como «Usuario no disponible», sin logo, y su invitación de
    // chat ya no se anuncia
    const { id, nombre_comercial, logo_url, disponible } = empresaEnHistorial(vacante.empresa);
    const copia = leerSnapshotPerfil(perfil_snapshot);
    return {
        ...datos,
        vacante: { ...vacante, empresa: { id, nombre_comercial, logo_url, disponible } },
        // Con el chat apagado (RN-GEN-01, P-GEN-05) la invitación no se anuncia
        tieneInvitacionChat: estaEncendido("chat") && disponible && solicitudesContacto.length > 0,
        mensaje: mensajeParaTarjeta(eventos[0]),
        avisoEmpresa: avisoEmpresaDePostulacion(postulacion.estatus, vacante.empresa),
        // RN-POS-03: lo cancelado con la baja o la desactivación de la cuenta ya no se reactiva
        canceladaConLaCuenta: canceladaConLaCuenta({ estatus: postulacion.estatus, motivoResolucion }),
        envio: {
            bio: copia?.bio ?? null,
            habilidades: copia?.habilidades ?? [],
            idiomas: copia?.idiomas ?? [],
            urlCV: cvArchivoId ? urlCVPostulacion(postulacion.id) : null,
        },
    };
}

export type TarjetaPostulacion = ReturnType<typeof aTarjetaPostulacion>;

/**
 * RN-POS-14: cuántas hay en cada pestaña de «Mis postulaciones», en la web y en la app (DEC-095). Cada pestaña cuenta
 * todas las suyas; «Todas» cuenta lo que muestra (sin las terminadas hace más de 30 días). `total` es el de todas.
 */
export function conteosDePestanas(
    porEstatus: readonly { estatus: EstatusPostulacion; _count: { _all: number } }[],
    totalTodas: number,
): { conteos: Record<FiltroPostulaciones, number>; total: number } {
    const de = (estatus: EstatusPostulacion) => porEstatus.find((c) => c.estatus === estatus)?._count._all ?? 0;
    const enProceso = de(EstatusPostulacion.ENVIADA) + de(EstatusPostulacion.VISTA) + de(EstatusPostulacion.EN_REVISION);
    const seleccionadas = de(EstatusPostulacion.ACEPTADA);
    const rechazadas = de(EstatusPostulacion.RECHAZADA);
    const canceladas = de(EstatusPostulacion.CANCELADA);
    return {
        conteos: { TODAS: totalTodas, EN_PROCESO: enProceso, ACEPTADA: seleccionadas, RECHAZADA: rechazadas, CANCELADA: canceladas },
        total: enProceso + seleccionadas + rechazadas + canceladas,
    };
}
