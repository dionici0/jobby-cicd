import path from "node:path";

// Configuración de las pruebas de punta a punta (Playwright). Todo apunta a localhost y a una base `joby_test_*`:
// las pruebas borran y vuelven a crear esa base en cada corrida.

export const RAIZ = path.resolve(__dirname, "..", "..");
export const DIR_RESULTADOS = path.join(RAIZ, "e2e", ".resultados");
export const DIR_ARCHIVOS = path.join(DIR_RESULTADOS, "archivos");
export const ARCHIVO_CLAVES = path.join(DIR_RESULTADOS, "claves.json");

const puerto = Number(process.env.E2E_PUERTO ?? 3046);

export const E2E = {
    puerto,
    base: `http://localhost:${puerto}`,
    correoFalso: "http://127.0.0.1:3048",
    cronSecret: "cron-e2e-local",
    bd: process.env.E2E_DATABASE_URL ?? "",
};

/** Las variables con las que se compila y se arranca la app para las pruebas (valores ficticios, RN-CTA-15). */
export function entornoApp(): Record<string, string> {
    return {
        SESSION_SECRET: "e2e-sesion-0123456789abcdef0123456789abcdef",
        ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef",
        POSTULAR_INTENT_SECRET: "e2e-intent-0123456789abcdef0123456789",
        DATABASE_URL: E2E.bd,
        NEXT_PUBLIC_APP_URL: E2E.base,
        // Los correos van al ZeptoMail falso (apoyo/zepto-falso.mjs); ZeptoMail tiene prioridad sobre Resend
        ZEPTOMAIL_TOKEN: "token-e2e-falso",
        ZEPTOMAIL_API_URL: `${E2E.correoFalso}/v1.1/email`,
        CRON_SECRET: E2E.cronSecret,
        // Como en producción mientras no se decida el aviso de privacidad (KAN-48)
        INTERRUPTOR_CV_IA: "apagado",
        // Como en producción para la presentación: la comunidad en beta, con el chat apagado (DEC-096)
        INTERRUPTOR_COMUNIDAD: "true",
    };
}

/** Se niega a seguir si la base no es una `joby_test_*` en esta computadora: las pruebas la borran completa. */
export function verificarBaseDePrueba(): void {
    if (!E2E.bd) {
        throw new Error(
            "Falta E2E_DATABASE_URL: una base PostgreSQL local llamada joby_test_<algo>, por ejemplo " +
            "postgresql://postgres@127.0.0.1:5432/joby_test_e2e (ver e2e/README.md).",
        );
    }
    const url = new URL(E2E.bd);
    const local = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(url.hostname);
    const nombre = url.pathname.replace(/^\//, "");
    if (!local || !nombre.startsWith("joby_test_")) {
        throw new Error(`E2E_DATABASE_URL debe ser una base local joby_test_*; se recibió ${url.hostname}/${nombre}. Las pruebas la borran.`);
    }
}
