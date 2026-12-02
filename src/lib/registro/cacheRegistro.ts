// Borrador del formulario de registro en `sessionStorage`, para que "Modificar correo" no obligue a
// capturar todo otra vez. Nunca guarda contraseñas (HZ-20), el correo anterior (RN-CTA-06) ni la
// confirmación de la matrícula, que se vuelve a escribir (RN-CTA-20).

export const CACHE_REGISTRO_ESTUDIANTE = "registro_estudiante_cache";
export const CACHE_REGISTRO_EMPRESA = "registro_empresa_cache";

const CAMPOS_EXCLUIDOS = ["password", "confirmPassword", "correoAnterior", "aceptaTerminos", "matriculaConfirmacion"] as const;

type Borrador = Record<string, unknown>;

/** Copia de los datos del formulario sin los campos que no deben guardarse en el navegador. */
export function prepararBorradorRegistro(datos: Borrador): Borrador {
    const borrador = { ...datos };
    for (const campo of CAMPOS_EXCLUIDOS) delete borrador[campo];
    return borrador;
}

/**
 * Lee un borrador guardado. Descarta los campos excluidos aunque una versión anterior los haya
 * guardado, para que el formulario no los vuelva a llenar. Devuelve `null` si no hay borrador válido.
 */
export function leerBorradorRegistro(guardado: string | null): Borrador | null {
    if (!guardado) return null;
    try {
        const datos: unknown = JSON.parse(guardado);
        if (!datos || typeof datos !== "object" || Array.isArray(datos)) return null;
        return prepararBorradorRegistro(datos as Borrador);
    } catch {
        return null;
    }
}
