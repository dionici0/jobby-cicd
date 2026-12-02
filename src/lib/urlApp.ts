/**
 * Dirección pública de Joby para los enlaces de los correos. Viene de `NEXT_PUBLIC_APP_URL` o de las
 * variables de Vercel, nunca escrita en el código. Si no hay ninguna, se usa la de respaldo: el origen de
 * la petición o `http://localhost:3000` en local.
 */
export function urlDeLaApp(respaldo = "http://localhost:3000"): string {
    const url = process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` :
            process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : respaldo);
    return url.replace(/\/+$/, "");
}
