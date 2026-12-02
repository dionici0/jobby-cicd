// Reglas puras de los registros pendientes de verificar (RN-CTA-06, DEC-074) y de la cookie
// `registro_pendiente` (HZ-14).

export const COOKIE_REGISTRO_PENDIENTE = "registro_pendiente";
export const MINUTOS_COOKIE_REGISTRO_PENDIENTE = 15;

/**
 * El código de un registro pendiente ya venció. `null` también cuenta: el login y la verificación
 * borran la expiración cuando el código vence, y ese registro no tiene un código que usar.
 */
export function codigoVencido(otpExpiresAt: Date | null, ahora: Date = new Date()): boolean {
    return !otpExpiresAt || otpExpiresAt < ahora;
}

// Texto provisional, por confirmar con el PM (KAN-32, fila 7 de "Detalles por definir"). No debe
// revelar el correo del otro registro.
export const AVISO_MATRICULA_PENDIENTE =
    "Esta matrícula tiene un registro pendiente de verificación. Si es tuya, termínalo con el código que " +
    "enviamos al correo de ese registro, o vuelve a intentarlo en unos minutos.";
export const AVISO_RFC_PENDIENTE =
    "Este RFC tiene un registro pendiente de verificación. Si es de tu empresa, termínalo con el código que " +
    "enviamos al correo de ese registro, o vuelve a intentarlo en unos minutos.";

/** Páginas que el middleware manda a verificar mientras hay un registro pendiente. */
export const RUTAS_CON_REGISTRO_PENDIENTE = ["/", "/login", "/registro"] as const;
const DESTINO_POR_DEFECTO = "/login";

/**
 * HZ-93/HZ-95: con solo el correo nadie usa la pantalla del código; se pide iniciar sesión. Texto
 * provisional, por confirmar con el PM (KAN-52).
 */
export const AVISO_INICIA_SESION_PARA_VERIFICAR = "Inicia sesión para terminar de verificar tu correo.";
export const LOGIN_PARA_VERIFICAR = "/login?aviso=verificar";

/** Texto de una espera para la pantalla y los mensajes: "45 segundos", "4 minutos", "23 horas". */
export function describirEspera(segundos: number): string {
    const [cantidad, unidad] = segundos < 60 ? [segundos, "segundo"] : segundos < 3600
        ? [Math.ceil(segundos / 60), "minuto"] : [Math.ceil(segundos / 3600), "hora"];
    return `${cantidad} ${unidad}${cantidad === 1 ? "" : "s"}`;
}

/** Volver a registrarse con otra contraseña da el mismo mensaje que una cuenta verificada (RN-CTA-06). */
export const CORREO_YA_REGISTRADO = "Este correo ya está registrado en Joby.";

/** Pantalla del código. El correo ya no va en la dirección: sale del acceso firmado (HZ-95). */
export function rutaPantallaCodigo(opciones: { redirect?: string; status?: string; warning?: string } = {}): string {
    const consulta = new URLSearchParams();
    if (opciones.status) consulta.set("status", opciones.status);
    if (opciones.warning) consulta.set("warning", opciones.warning);
    if (opciones.redirect) consulta.set("redirect", opciones.redirect);
    const texto = consulta.toString();
    return texto ? `/verificar-correo?${texto}` : "/verificar-correo";
}

/**
 * A dónde volver después de borrar una cookie `registro_pendiente` que ya no aplica: la página de
 * origen si es una de las que interceptó el middleware (con su query), o `/login`.
 */
export function destinoTrasLimpiarCookie(desde: string | null, origen: string): string {
    if (!desde || !desde.startsWith("/") || desde.startsWith("//")) return DESTINO_POR_DEFECTO;
    let url: URL;
    try {
        url = new URL(desde, origen);
    } catch {
        return DESTINO_POR_DEFECTO;
    }
    const permitida = (RUTAS_CON_REGISTRO_PENDIENTE as readonly string[]).includes(url.pathname);
    if (url.origin !== new URL(origen).origin || !permitida) return DESTINO_POR_DEFECTO;
    return `${url.pathname}${url.search}`;
}
