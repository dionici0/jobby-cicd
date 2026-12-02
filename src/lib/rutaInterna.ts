// RN-CTA-09: después de iniciar sesión o verificar el correo, Joby solo redirige a sus propias páginas.
// Módulo puro: lo usan el servidor y los componentes de cliente.

const ORIGEN_DE_PRUEBA = "http://joby.invalid";
const LARGO_MAXIMO = 512;

/**
 * Una ruta interna empieza con una sola "/" y, al resolverla, no sale del sitio. Se rechazan `//x`, `/\x`
 * (el navegador la lee como `//x`) y los caracteres de control, que el navegador quita antes de navegar.
 */
export function esRutaInterna(ruta: string | null | undefined): ruta is string {
    if (!ruta || ruta.length > LARGO_MAXIMO) return false;
    if (!ruta.startsWith("/") || ruta.startsWith("//") || ruta.includes("\\")) return false;
    if (/[\u0000-\u001f\u007f]/.test(ruta)) return false;
    try {
        return new URL(ruta, ORIGEN_DE_PRUEBA).origin === ORIGEN_DE_PRUEBA;
    } catch {
        return false;
    }
}

/**
 * RN-CTA-16 (HZ-134): el login y el registro del estudiante se pasan el `redirect` de la vacante, para que quien llegó
 * desde ella no la pierda al cambiar de uno a otro.
 */
export function rutaConRedirect(ruta: "/login" | "/registro", redirect: string | null | undefined): string {
    return esRutaInterna(redirect) ? `${ruta}?redirect=${encodeURIComponent(redirect)}` : ruta;
}

/** La ruta pedida si es interna; si no, la de respaldo (el inicio del rol). */
export function destinoInterno(ruta: string | null | undefined, porDefecto: string): string {
    return esRutaInterna(ruta) ? ruta : porDefecto;
}
