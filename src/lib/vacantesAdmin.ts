import { EstatusVacante, type Prisma } from "@prisma/client";
import { formatearFechaGuardada, formatearInstante } from "@/lib/fechasChetumal";
import { CAUSA_RETIRO_ESCUELA, ESTATUS_PENDIENTES_DE_RESPUESTA } from "@/lib/postulaciones/cierreVacante";
import { etiquetaEstatusVacante, filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";

/*
 * RN-ADM-06 (DEC-046): la lista de vacantes del panel de la escuela, con filtro por empresa y por estado y búsqueda por
 * título o empresa (PM, 2026-11-29).
 * «Visibles en el catálogo» usa la misma función que el catálogo y que la tarjeta «Vacantes Activas», así
 * que el número de la tarjeta coincide con las filas de la lista.
 */

export const ESTADO_CATALOGO = "CATALOGO";
export type EstadoFiltroAdmin = typeof ESTADO_CATALOGO | EstatusVacante;

export const OPCIONES_ESTADO_ADMIN: { valor: EstadoFiltroAdmin; etiqueta: string }[] = [
    { valor: ESTADO_CATALOGO, etiqueta: "Visibles en el catálogo" },
    { valor: EstatusVacante.ABIERTA, etiqueta: "Abierta" },
    { valor: EstatusVacante.PAUSADA, etiqueta: "Pausada" },
    { valor: EstatusVacante.VENCIDA, etiqueta: "Vencida" },
    { valor: EstatusVacante.CERRADA, etiqueta: "Cerrada" },
];

export type FiltrosVacantesAdmin = { empresaId?: number; estado?: EstadoFiltroAdmin; q?: string };

/** Lo más largo que se busca, como en la lista de empresas */
export const LARGO_MAXIMO_BUSQUEDA = 100;

/** Lee los filtros y la página de la URL; lo que no es válido se ignora. */
type ParametroUrl = string | string[] | undefined;

export function leerFiltrosVacantesAdmin(sp: { empresa?: string; estado?: string; page?: string; q?: ParametroUrl } | undefined) {
    const entero = (valor: string | undefined) => {
        const numero = Number.parseInt(valor ?? "", 10);
        return Number.isSafeInteger(numero) && numero > 0 ? numero : undefined;
    };
    const estado = OPCIONES_ESTADO_ADMIN.find((opcion) => opcion.valor === sp?.estado)?.valor;
    // Con ?q= repetido, Next entrega una lista: no se busca (como en la lista de empresas)
    const q = typeof sp?.q === "string" ? sp.q.trim().slice(0, LARGO_MAXIMO_BUSQUEDA) || undefined : undefined;
    return { empresaId: entero(sp?.empresa), estado, q, pagina: entero(sp?.page) ?? 1 };
}

export function filtroVacantesAdmin({ empresaId, estado, q }: FiltrosVacantesAdmin, ahora: Date = new Date()): Prisma.VacanteWhereInput {
    const condiciones: Prisma.VacanteWhereInput[] = [];
    if (empresaId) condiciones.push({ empresaId });
    // Sin distinguir mayúsculas, en el título o en el nombre de la empresa
    if (q) {
        condiciones.push({ OR: [
            { titulo: { contains: q, mode: "insensitive" } },
            { empresa: { nombre_comercial: { contains: q, mode: "insensitive" } } },
        ] });
    }
    if (estado === ESTADO_CATALOGO) condiciones.push(filtroVacanteVisibleParaEstudiantes(ahora));
    else if (estado) condiciones.push({ estatus: estado });
    return condiciones.length > 0 ? { AND: condiciones } : {};
}

export const SELECT_FILA_VACANTE_ADMIN = {
    id: true,
    titulo: true,
    estatus: true,
    fecha_limite: true,
    createdAt: true,
    procesoConcluidoAt: true,
    causaConclusion: true,
    empresa: { select: { id: true, nombre_comercial: true } },
    // Los candidatos que recibirían «No seleccionada» al retirarla
    _count: { select: { postulaciones: { where: { estatus: { in: ESTATUS_PENDIENTES_DE_RESPUESTA } } } } },
} satisfies Prisma.VacanteSelect;

export const ORDEN_VACANTES_ADMIN: Prisma.VacanteOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];

type FilaConsultada = Prisma.VacanteGetPayload<{ select: typeof SELECT_FILA_VACANTE_ADMIN }>;

/** Lo que la tabla muestra de cada vacante, ya en texto. */
export type FilaVacanteAdmin = {
    id: number;
    titulo: string;
    estatus: EstatusVacante;
    etiquetaEstatus: string;
    publicada: string;
    fechaLimite: string | null;
    empresa: { id: number; nombre: string };
    pendientes: number;
    /** RN-VAC-12: se retira lo que no está concluido (PM, 2026-11-17). */
    retirable: boolean;
    retiro: { motivo: string | null } | null;
};

export function aFilaVacanteAdmin(fila: FilaConsultada, motivos: Map<number, string>): FilaVacanteAdmin {
    const retirada = fila.causaConclusion === CAUSA_RETIRO_ESCUELA;
    return {
        id: fila.id,
        titulo: fila.titulo,
        estatus: fila.estatus,
        etiquetaEstatus: etiquetaEstatusVacante(fila.estatus),
        publicada: formatearInstante(fila.createdAt, "corta"),
        fechaLimite: fila.fecha_limite ? formatearFechaGuardada(fila.fecha_limite, "corta") : null,
        empresa: { id: fila.empresa.id, nombre: fila.empresa.nombre_comercial },
        pendientes: fila._count.postulaciones,
        retirable: fila.procesoConcluidoAt === null,
        retiro: retirada ? { motivo: motivos.get(fila.id) ?? null } : null,
    };
}
