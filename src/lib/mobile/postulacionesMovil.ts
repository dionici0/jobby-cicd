import type { EstatusPostulacion } from "@prisma/client";
import { formatearInstante } from "@/lib/fechasChetumal";
import { encodeId } from "@/lib/hash";
import type { TarjetaPostulacion } from "@/lib/postulaciones/misPostulaciones";

/**
 * DEC-095: «Mis postulaciones» de la app parte de los mismos datos que la web (`aTarjetaPostulacion`): la empresa que
 * ya no se muestra sale como «Usuario no disponible» (RN-GEN-05), el aviso neutro (RN-EMP-17), el último mensaje de la
 * empresa o de Joby (HZ-67) y el enlace al CV que se envió (RN-POS-05). Aquí solo se adapta a la tarjeta del celular.
 */

export const POSTULACIONES_POR_PAGINA_MOVIL = 10;

export interface PostulacionTarjetaMovil {
    hash: string;
    titulo: string;
    empresaNombre: string;
    logo: string | null;
    estatus: EstatusPostulacion;
    enviada: string;
    aviso: string | null;
}

export function aTarjetaPostulacionMovil(tarjeta: TarjetaPostulacion): PostulacionTarjetaMovil {
    return {
        hash: encodeId(tarjeta.id),
        titulo: tarjeta.vacante.titulo,
        empresaNombre: tarjeta.vacante.empresa.nombre_comercial,
        logo: tarjeta.vacante.empresa.logo_url,
        estatus: tarjeta.estatus,
        // HZ-118: el envío es un instante; el día que se muestra es el de Chetumal
        enviada: formatearInstante(tarjeta.createdAt, "diaMes"),
        aviso: tarjeta.avisoEmpresa,
    };
}
