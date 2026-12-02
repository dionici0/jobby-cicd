// Variables de entorno obligatorias (RN-CTA-15, KAN-31).
//
// Joby no tiene claves de respaldo escritas en el código: si falta una clave secreta, la app no
// compila ni arranca y el error dice cuál falta. Se revisa en tres puntos:
// - `next.config.ts`, al cargar la configuración en `next dev`, `next build` y `next start`;
// - `src/instrumentation.ts`, al iniciar cada instancia del servidor (también en Vercel);
// - en cada uso, con `getSecreto`, por si algo se saltara las dos revisiones anteriores.
//
// Este módulo no importa nada: lo cargan `next.config.ts` y los scripts de seed (con `tsx`),
// donde no existe el alias `@/`.

export const SECRETOS_OBLIGATORIOS = [
    "SESSION_SECRET",
    "ENCRYPTION_KEY",
    "POSTULAR_INTENT_SECRET",
] as const;

export type SecretoObligatorio = (typeof SECRETOS_OBLIGATORIOS)[number];

// RN-CTA-15: 32 bytes (32 caracteres ASCII). Desde KAN-39 firma el enlace de `/p` con HMAC-SHA256; cambiarla deja sin
// servir los enlaces y QR de perfiles ya compartidos.
export const LONGITUD_ENCRYPTION_KEY = 32;

type Entorno = Record<string, string | undefined>;

export function buscarVariablesFaltantes(nombres: readonly string[], entorno: Entorno = process.env): string[] {
    return nombres.filter((nombre) => !entorno[nombre]?.trim());
}

// Devuelve los valores de todas las variables pedidas, o falla nombrando todas las que faltan.
export function leerVariablesObligatorias<N extends string>(
    nombres: readonly N[],
    entorno: Entorno = process.env,
): Record<N, string> {
    const faltantes = buscarVariablesFaltantes(nombres, entorno);
    if (faltantes.length > 0) {
        throw new Error(
            `Faltan variables de entorno: ${faltantes.join(", ")}. Defínelas en .env (ver .env.example).`,
        );
    }
    return Object.fromEntries(nombres.map((nombre) => [nombre, entorno[nombre] as string])) as Record<N, string>;
}

function describirProblemaSecreto(nombre: SecretoObligatorio, entorno: Entorno): string | null {
    const valor = entorno[nombre];
    if (!valor?.trim()) {
        return `Falta la variable de entorno ${nombre}. Joby no arranca sin ella (RN-CTA-15); defínela en .env (ver .env.example) o en Vercel.`;
    }
    const tieneLongitudValida =
        valor.length === LONGITUD_ENCRYPTION_KEY &&
        new TextEncoder().encode(valor).length === LONGITUD_ENCRYPTION_KEY;
    if (nombre === "ENCRYPTION_KEY" && !tieneLongitudValida) {
        return `ENCRYPTION_KEY debe tener exactamente ${LONGITUD_ENCRYPTION_KEY} caracteres ASCII (tiene ${valor.length}). Genera una con: openssl rand -hex 16`;
    }
    return null;
}

// Valor de una clave secreta en el momento de usarla. No hay respaldo: si falta, lanza.
export function getSecreto(nombre: SecretoObligatorio, entorno: Entorno = process.env): string {
    const problema = describirProblemaSecreto(nombre, entorno);
    if (problema) throw new Error(problema);
    return entorno[nombre] as string;
}

// Revisión de arranque: falla con un solo error que nombra todas las claves con problemas.
export function verificarSecretosObligatorios(entorno: Entorno = process.env): void {
    const problemas = SECRETOS_OBLIGATORIOS.map((nombre) => describirProblemaSecreto(nombre, entorno)).filter(
        (problema): problema is string => problema !== null,
    );
    if (problemas.length > 0) {
        throw new Error(`Configuración incompleta de Joby:\n- ${problemas.join("\n- ")}`);
    }
}
