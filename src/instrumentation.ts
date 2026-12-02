// Next llama a register() una vez al iniciar cada instancia del servidor (`next start`, `next dev` y
// las funciones de Vercel); en `next build` no la llama, ahí revisa next.config.ts. Sin sus claves
// secretas Joby no debe atender peticiones (RN-CTA-15).
export async function register() {
    // Se usa la forma que documenta Next para código solo de Node: el middleware corre en el runtime
    // edge, no usa las claves y no tiene process.exit.
    if (process.env.NEXT_RUNTIME === "nodejs") {
        const { avisarSiFaltaClaveDeCorreo, detenerSiFaltanSecretos } = await import("./instrumentation-node");
        detenerSiFaltanSecretos();
        avisarSiFaltaClaveDeCorreo();
    }
}
