const PESOS = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });

/** «$6,000 - $8,000», «Desde $6,000» o «Hasta $8,000»; `null` si la vacante no publica sueldo. */
export function formatearSueldo(minimo: number | null | undefined, maximo: number | null | undefined): string | null {
    const min = minimo && minimo > 0 ? minimo : null;
    const max = maximo && maximo > 0 ? maximo : null;
    if (min && max) return min === max ? PESOS.format(min) : `${PESOS.format(min)} - ${PESOS.format(max)}`;
    if (min) return `Desde ${PESOS.format(min)}`;
    if (max) return `Hasta ${PESOS.format(max)}`;
    return null;
}
