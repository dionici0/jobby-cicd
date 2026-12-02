// Etiquetas del estado de la cuenta para las pantallas (DEC-014). Módulo puro, sin @prisma/client, para
// poder usarlo también en componentes de cliente.
export type EstadoCuentaTexto = "PENDIENTE" | "ACTIVA" | "BAJA_SOLICITADA" | "DESACTIVADA";

export const ETIQUETA_ESTADO_CUENTA: Record<EstadoCuentaTexto, string> = {
    PENDIENTE: "Sin verificar",
    ACTIVA: "Activa",
    BAJA_SOLICITADA: "Baja solicitada",
    DESACTIVADA: "Desactivada",
};

export const COLOR_ESTADO_CUENTA: Record<EstadoCuentaTexto, string> = {
    PENDIENTE: "bg-amber-50 border-amber-100 text-amber-700",
    ACTIVA: "bg-emerald-50 border-emerald-100 text-emerald-700",
    BAJA_SOLICITADA: "bg-orange-50 border-orange-100 text-orange-700",
    DESACTIVADA: "bg-red-50 border-red-100 text-red-700",
};
