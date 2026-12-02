import type { AccionModeracion, EstatusReporte, Prisma, TipoDestinoReporte, TipoReporte } from "@prisma/client";
import { autorDelReporte, INCLUDE_AUTOR_REPORTE, type EstadoAutor } from "./autorReporte";
import { medidasParaReporte, type MedidaVigente, type TipoAutor } from "./medidasModeracion";

/** Lo que la bandeja de moderación lee de cada reporte. */
export const INCLUDE_CASO_MODERACION = {
    ...INCLUDE_AUTOR_REPORTE,
    evidencia: { select: { contenidoTexto: true, capturadoEnServidorAt: true } },
    // HZ-36 (KAN-47): del admin solo su nombre; su teléfono y lo demás no llegan al navegador
    eventos: {
        include: { admin: { select: { nombre: true, apellidoPaterno: true } } },
        orderBy: { createdAt: "desc" },
    },
} satisfies Prisma.ReporteInclude;

type ReporteDeLaBandeja = Prisma.ReporteGetPayload<{ include: typeof INCLUDE_CASO_MODERACION }>;

/**
 * Un caso tal como llega a la pantalla del admin (DEC-096). No lleva `metadatosSnapshot` ni datos de contacto del
 * autor: su correo se usa en el servidor para la advertencia y nunca sale al navegador.
 */
export type CasoModeracion = {
    id: number;
    tipoDestino: TipoDestinoReporte;
    tipo: TipoReporte;
    motivoExplicacion: string | null;
    estatus: EstatusReporte;
    createdAt: string;
    evidencia: { contenidoTexto: string; capturadoEnServidorAt: string } | null;
    eventos: { id: number; accion: AccionModeracion; motivoResolucion: string; createdAt: string; admin: string }[];
    autor: {
        nombre: string;
        tipo: TipoAutor;
        fichaAdmin: string;
        estado: EstadoAutor;
        /** Los demás reportes sobre lo de este autor (cualquier estatus) y cuántos terminaron con medida. */
        otrosReportes: number;
        otrosConMedida: number;
    } | null;
    medidas: MedidaVigente[];
};

/**
 * Arma los casos de la bandeja. Los demás reportes del autor se cuentan sobre la misma lista, que trae todos los
 * reportes: así el admin nota la reincidencia sin otra consulta.
 */
export function aCasosModeracion(reportes: ReporteDeLaBandeja[]): CasoModeracion[] {
    const conAutor = reportes.map((reporte) => ({ reporte, autor: autorDelReporte(reporte) }));
    const porAutor = new Map<string, { total: number; conMedida: number }>();
    for (const { reporte, autor } of conAutor) {
        if (!autor) continue;
        const cuenta = porAutor.get(autor.clave) ?? { total: 0, conMedida: 0 };
        cuenta.total += 1;
        if (reporte.estatus === "RESUELTO_SANCIONADO") cuenta.conMedida += 1;
        porAutor.set(autor.clave, cuenta);
    }

    return conAutor.map(({ reporte, autor }) => {
        const cuenta = autor ? porAutor.get(autor.clave)! : null;
        const propioConMedida = reporte.estatus === "RESUELTO_SANCIONADO" ? 1 : 0;
        return {
            id: reporte.id,
            tipoDestino: reporte.tipoDestino,
            tipo: reporte.tipo,
            motivoExplicacion: reporte.motivoExplicacion,
            estatus: reporte.estatus,
            createdAt: reporte.createdAt.toISOString(),
            evidencia: reporte.evidencia
                ? { contenidoTexto: reporte.evidencia.contenidoTexto, capturadoEnServidorAt: reporte.evidencia.capturadoEnServidorAt.toISOString() }
                : null,
            eventos: reporte.eventos.map((evento) => ({
                id: evento.id,
                accion: evento.accion,
                motivoResolucion: evento.motivoResolucion,
                createdAt: evento.createdAt.toISOString(),
                admin: `${evento.admin.nombre} ${evento.admin.apellidoPaterno}`.trim(),
            })),
            autor: autor && cuenta
                ? {
                    nombre: autor.nombre,
                    tipo: autor.tipo,
                    fichaAdmin: autor.fichaAdmin,
                    estado: autor.estado,
                    otrosReportes: cuenta.total - 1,
                    otrosConMedida: cuenta.conMedida - propioConMedida,
                }
                : null,
            medidas: medidasParaReporte(reporte.tipoDestino, autor?.tipo ?? null),
        };
    });
}
