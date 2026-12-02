// MiniMax, el proveedor del CV con IA por defecto (RN-GEN-02, KAN-48; DEC-094).
import { ErrorProveedorIa, pedirAlProveedor, respuestaIa, type PeticionIa, type RespuestaIa } from "./llamadaIa";

export const URL_API_MINIMAX = "https://api.minimax.io/v1/chat/completions";
export const MODELO_MINIMAX = "MiniMax-M3";

type RespuestaMiniMax = {
    choices?: { message?: { content?: unknown } }[];
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
} | null;

export async function llamarMiniMax({ mensajes, temperatura = 0, maxTokens = 4096 }: PeticionIa): Promise<RespuestaIa> {
    // DEC-094: ya no toma GEMINI_API_KEY como respaldo; esa es la clave de Gemini y no debe llegar a MiniMax
    const clave = (process.env.MINIMAX_API_KEY || "").trim();
    if (!clave) throw new ErrorProveedorIa("Falta MINIMAX_API_KEY.");
    const url = process.env.MINIMAX_API_URL?.trim() || URL_API_MINIMAX;

    const datos = await pedirAlProveedor("MiniMax", url, {
        encabezados: { Authorization: `Bearer ${clave}` },
        cuerpo: { model: MODELO_MINIMAX, messages: mensajes, temperature: temperatura, max_tokens: maxTokens },
    }) as RespuestaMiniMax;
    return respuestaIa("MiniMax", datos?.choices?.[0]?.message?.content, datos?.usage?.prompt_tokens, datos?.usage?.completion_tokens);
}
