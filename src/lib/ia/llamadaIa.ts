// Lo común a los proveedores del CV con IA (RN-GEN-02, KAN-48; DEC-094). Las rutas no escriben en el registro la
// respuesta de la IA ni el cuerpo de un error: pueden repetir datos del CV (HZ-77).

// Las rutas declaran `maxDuration = 60` (lo permite cualquier plan de Vercel): la llamada debe caber con margen
const ESPERA_MAXIMA_MS = 50_000;

/**
 * El proveedor no respondió bien. `respondio` dice si contestó 2xx (vacío o sin JSON): esa llamada ya se cobró y cuenta
 * como uso. Si no contestó (red, tiempo agotado u otro estado), no cuenta.
 */
export class ErrorProveedorIa extends Error {
    readonly respondio: boolean;
    constructor(mensaje: string, respondio = false) {
        super(mensaje);
        this.name = "ErrorProveedorIa";
        this.respondio = respondio;
    }
}

/** Un mensaje en el formato de chat que arman las rutas: texto, o partes de texto e imagen en `data:` (OpenAI). */
export type MensajeIa = { role: "system" | "user" | "assistant"; content: unknown };

export type PeticionIa = { mensajes: MensajeIa[]; temperatura?: number; maxTokens?: number };

export interface RespuestaIa {
    texto: string;
    tokensEntrada: number;
    tokensSalida: number;
}

function enteroNoNegativo(valor: unknown): number {
    return typeof valor === "number" && Number.isFinite(valor) && valor > 0 ? Math.trunc(valor) : 0;
}

/** Manda la petición al proveedor y devuelve su JSON. Los errores dicen el estado, nunca el cuerpo (HZ-77). */
export async function pedirAlProveedor(
    proveedor: string,
    url: string,
    { encabezados, cuerpo }: { encabezados: Record<string, string>; cuerpo: unknown },
): Promise<unknown> {
    let respuesta: Response;
    try {
        respuesta = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...encabezados },
            body: JSON.stringify(cuerpo),
            signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
        });
    } catch (error) {
        const tiempoAgotado = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
        throw new ErrorProveedorIa(tiempoAgotado
            ? `${proveedor} no respondió en ${ESPERA_MAXIMA_MS / 1000} segundos.`
            : `No se pudo conectar con ${proveedor}.`);
    }
    if (!respuesta.ok) throw new ErrorProveedorIa(`${proveedor} respondió ${respuesta.status}.`);
    try {
        return await respuesta.json();
    } catch {
        throw new ErrorProveedorIa(`${proveedor} respondió sin JSON.`, true);
    }
}

/** El texto y los tokens de la respuesta. Sin texto ya se cobró, así que cuenta como uso. */
export function respuestaIa(proveedor: string, texto: unknown, tokensEntrada: unknown, tokensSalida: unknown): RespuestaIa {
    if (typeof texto !== "string" || !texto.trim()) throw new ErrorProveedorIa(`${proveedor} respondió sin texto.`, true);
    return { texto, tokensEntrada: enteroNoNegativo(tokensEntrada), tokensSalida: enteroNoNegativo(tokensSalida) };
}

/** Quita el razonamiento (`<think>`), los bloques de código y lo que rodea al JSON de la respuesta. */
export function limpiarRespuestaJson(texto: string): string {
    let limpio = texto.trim();
    const finRazonamiento = limpio.indexOf("</think>");
    if (limpio.includes("<think>") && finRazonamiento !== -1) limpio = limpio.slice(finRazonamiento + "</think>".length).trim();
    if (limpio.startsWith("```json")) limpio = limpio.slice(7);
    else if (limpio.startsWith("```")) limpio = limpio.slice(3);
    if (limpio.endsWith("```")) limpio = limpio.slice(0, -3);
    limpio = limpio.trim();

    if (!limpio.startsWith("{") && !limpio.startsWith("[")) {
        const primeraLlave = limpio.indexOf("{");
        const ultimaLlave = limpio.lastIndexOf("}");
        if (primeraLlave !== -1 && ultimaLlave > primeraLlave) {
            limpio = limpio.slice(primeraLlave, ultimaLlave + 1);
        } else {
            const primerCorchete = limpio.indexOf("[");
            const ultimoCorchete = limpio.lastIndexOf("]");
            if (primerCorchete !== -1 && ultimoCorchete > primerCorchete) limpio = limpio.slice(primerCorchete, ultimoCorchete + 1);
        }
    }
    return limpio.trim();
}
