import type { AccionModeracion, EstatusReporte, TipoDestinoReporte, TipoReporte } from "@prisma/client";

/**
 * DEC-096: las medidas que el admin puede tomar sobre un reporte. «Restringir publicaciones» ya no se ofrece (no tenía
 * efecto, HZ-26) y queda en el enum solo por el historial. Se usa en el servidor y en la pantalla.
 */
export const MEDIDAS_VIGENTES = ["DESCARTE", "OCULTAR_CONTENIDO", "ADVERTENCIA", "SUSPENDER_PERFIL"] as const satisfies readonly AccionModeracion[];
export type MedidaVigente = (typeof MEDIDAS_VIGENTES)[number];

/** En la comunidad publican estudiantes y empresas; las medidas de cuenta dependen de quién sea el autor. */
export type TipoAutor = "ESTUDIANTE" | "EMPRESA";

/** Solo las publicaciones del muro y sus comentarios tienen cómo ocultarse (`ocultaPorModeracion`). */
const DESTINOS_QUE_SE_OCULTAN: readonly TipoDestinoReporte[] = ["PUBLICACION", "COMENTARIO"];

/** Las medidas que aplican a un reporte. Sin autor (su cuenta se borró) no hay a quién advertir ni suspender. */
export function medidasParaReporte(tipoDestino: TipoDestinoReporte, autor: TipoAutor | null): MedidaVigente[] {
    const medidas: MedidaVigente[] = ["DESCARTE"];
    if (DESTINOS_QUE_SE_OCULTAN.includes(tipoDestino)) medidas.push("OCULTAR_CONTENIDO");
    if (autor) medidas.push("ADVERTENCIA", "SUSPENDER_PERFIL");
    return medidas;
}

export const ETIQUETA_MEDIDA: Record<AccionModeracion, string> = {
    DESCARTE: "Descartar",
    OCULTAR_CONTENIDO: "Ocultar contenido",
    ADVERTENCIA: "Enviar advertencia",
    SUSPENDER_PERFIL: "Suspender cuenta",
    RESTRINGIR_PUBLICACIONES: "Restringir publicaciones (ya no se usa)",
};

/** Con la cuenta del autor ya suspendida o desactivada, «Suspender» solo registra la medida. */
export const SUSPENSION_YA_APLICADA = "La cuenta del autor ya está suspendida o desactivada: se registra la medida sin volver a aplicarla.";

/** Lo que hace cada medida, dicho según el autor: «Suspender» es la misma acción de su ficha en el panel. */
export function descripcionMedida(medida: MedidaVigente, autor: TipoAutor | null): string {
    switch (medida) {
        case "DESCARTE":
            return "No hay infracción: el reporte se cierra sin medida.";
        case "OCULTAR_CONTENIDO":
            return "La publicación o el comentario dejan de verse en la comunidad.";
        case "ADVERTENCIA":
            return "Al autor le llega un aviso en la campana y un correo con el motivo que escribas.";
        case "SUSPENDER_PERFIL":
            return autor === "EMPRESA"
                ? "Suspende a la empresa, como desde su ficha: sus vacantes se pausan y no participa en la comunidad. Solo un admin la levanta."
                : "Desactiva la cuenta del estudiante, como desde su ficha: no puede entrar y sus postulaciones en proceso se cancelan. Solo un admin la reactiva.";
    }
}

/** El mensaje al admin cuando la medida quedó aplicada. */
export const RESULTADO_MEDIDA: Record<MedidaVigente, string> = {
    DESCARTE: "Reporte descartado.",
    OCULTAR_CONTENIDO: "Listo: el contenido ya no se ve en la comunidad.",
    ADVERTENCIA: "Listo: se le envió la advertencia al autor.",
    SUSPENDER_PERFIL: "Listo: se suspendió la cuenta del autor.",
};

export const RESULTADO_YA_SUSPENDIDA = "Listo: la cuenta ya estaba suspendida; se registró la medida.";

export const ETIQUETA_ESTATUS_REPORTE: Record<EstatusReporte, string> = {
    PENDIENTE: "Pendiente",
    EN_REVISION: "En revisión",
    RESUELTO_SANCIONADO: "Con medida",
    DESCARTADO: "Descartado",
};

export const ESTATUS_EN_REVISION: readonly EstatusReporte[] = ["PENDIENTE", "EN_REVISION"];

/** Los mismos textos que elige quien reporta (`ModalReportar`). */
export const ETIQUETA_TIPO_REPORTE: Record<TipoReporte, string> = {
    SPAM: "Spam o publicidad no deseada",
    ACOSO: "Acoso o amenazas",
    SUPLANTACION: "Suplantación de identidad",
    FRAUDE_O_COBRO: "Fraude, cobros indebidos o vacante engañosa",
    CONTENIDO_INAPROPIADO: "Contenido ofensivo o inapropiado",
    EXPOSICION_DATOS: "Exposición de datos personales o confidenciales",
    OTRO: "Otro motivo",
};

/** El título del caso: «Publicación reportada», «Comentario reportado»… */
export const DESTINO_REPORTADO: Record<TipoDestinoReporte, string> = {
    PUBLICACION: "Publicación reportada",
    COMENTARIO: "Comentario reportado",
    PERFIL_ESTUDIANTE: "Perfil de estudiante reportado",
    PERFIL_EMPRESA: "Perfil de empresa reportado",
    TESTIMONIO_EMPRESA: "Testimonio reportado",
    GRUPO_PUBLICACION: "Publicación de grupo reportada",
};

/** Lo reportado dentro de una frase: «Reportaron una publicación por…». */
export const DESTINO_EN_FRASE: Record<TipoDestinoReporte, string> = {
    PUBLICACION: "una publicación",
    COMENTARIO: "un comentario",
    PERFIL_ESTUDIANTE: "el perfil de un estudiante",
    PERFIL_EMPRESA: "el perfil de una empresa",
    TESTIMONIO_EMPRESA: "un testimonio",
    GRUPO_PUBLICACION: "una publicación de un grupo de carrera",
};

export const ETIQUETA_DESTINO_REPORTE: Record<TipoDestinoReporte, string> = {
    PUBLICACION: "Publicación",
    COMENTARIO: "Comentario",
    PERFIL_ESTUDIANTE: "Perfil de estudiante",
    PERFIL_EMPRESA: "Perfil de empresa",
    TESTIMONIO_EMPRESA: "Testimonio",
    GRUPO_PUBLICACION: "Publicación de grupo",
};
