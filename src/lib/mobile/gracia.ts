/**
 * RN-POS-04: la cuenta regresiva de los 5 minutos de gracia en la app (DEC-095). El plazo lo pone y lo revisa el
 * servidor (`editableHasta`); esto solo lo muestra.
 */

/** Segundos completos que le quedan a la gracia; 0 si ya pasó o la fecha no se entiende. */
export function segundosDeGracia(editableHasta: Date | string, ahora: number = Date.now()): number {
    const limite = new Date(editableHasta).getTime();
    if (Number.isNaN(limite)) return 0;
    return Math.max(0, Math.floor((limite - ahora) / 1000));
}

/** «04:07»: minutos y segundos con dos cifras. */
export function formatearCuentaRegresiva(segundos: number): string {
    const total = Math.max(0, Math.floor(segundos));
    const minutos = Math.floor(total / 60);
    return `${String(minutos).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
