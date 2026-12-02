/** Una ruta de Joby (`/empresa/inicio`), no un enlace externo como `//otro-sitio` o `/\otro-sitio`. */
export function esRutaInterna(enlace: string): boolean {
    return enlace.startsWith("/") && !enlace.startsWith("//") && !enlace.startsWith("/\\");
}

/**
 * Abre el enlace de un aviso. Las rutas de Joby van con el router; un `mailto:` (los avisos de consultas de soporte
 * anteriores a la bandeja de KAN-44, que ahora llevan a `/admin/consultas/<id>`) o un enlace absoluto a Joby mismo, con
 * el navegador. Cualquier otro se ignora.
 */
export function abrirEnlaceNotificacion(enlace: string | null | undefined, navegar: (ruta: string) => void): void {
    if (!enlace) return;
    if (esRutaInterna(enlace)) {
        navegar(enlace);
        return;
    }
    if (/^mailto:/i.test(enlace)) {
        window.location.assign(enlace);
        return;
    }
    if (/^https?:\/\//i.test(enlace)) {
        try {
            if (new URL(enlace).origin === window.location.origin) window.location.assign(enlace);
        } catch {
            // Un enlace mal formado no se abre
        }
    }
}
