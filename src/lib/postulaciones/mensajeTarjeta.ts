import { AutorMensaje, type Prisma } from "@prisma/client";

/**
 * HZ-67 (PM, 2026-11-12): la tarjeta de «Mis postulaciones» dice quién escribió el mensaje. «Mensaje de la
 * empresa» solo cuando lo escribió la empresa; los textos automáticos, también el predeterminado cuando la empresa
 * no escribe, son «Aviso de Joby». Lo que hizo el propio estudiante y el «Vista» no se muestran: ya lo dice el
 * estado de la tarjeta.
 */
export const ETIQUETA_MENSAJE_EMPRESA = "Mensaje de la empresa";
export const ETIQUETA_AVISO_JOBY = "Aviso de Joby";

export interface MensajeTarjeta {
    texto: string;
    etiqueta: string;
    deJoby: boolean;
}

/** Los eventos que la tarjeta puede mostrar; la consulta pide solo el más reciente. */
export const FILTRO_EVENTO_TARJETA = {
    autorMensaje: { in: [AutorMensaje.EMPRESA, AutorMensaje.JOBY] },
    tipo: { not: "VISTA" },
    mensajePublico: { not: null },
} satisfies Prisma.PostulacionEventoWhereInput;

export function mensajeParaTarjeta(
    evento: { mensajePublico: string | null; autorMensaje: AutorMensaje | null } | null | undefined,
): MensajeTarjeta | null {
    if (!evento?.mensajePublico) return null;
    if (evento.autorMensaje === AutorMensaje.EMPRESA) {
        return { texto: evento.mensajePublico, etiqueta: ETIQUETA_MENSAJE_EMPRESA, deJoby: false };
    }
    if (evento.autorMensaje === AutorMensaje.JOBY) {
        return { texto: evento.mensajePublico, etiqueta: ETIQUETA_AVISO_JOBY, deJoby: true };
    }
    return null;
}
