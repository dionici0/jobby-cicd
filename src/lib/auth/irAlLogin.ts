/**
 * RN-CTA-10: con la sesión cortada (cuenta desactivada o contraseña cambiada), una pestaña abierta va al
 * login, que dice por qué. Carga la página completa para que el servidor lea la cookie vieja.
 */
export function irAlLogin(ruta = "/login"): void {
    if (typeof window === "undefined") return;
    if (window.location.pathname.startsWith(ruta.split("?")[0])) return;
    window.location.assign(ruta);
}
