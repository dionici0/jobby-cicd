// Gemini de Google como proveedor del CV con IA (DEC-094): se elige con `IA_PROVEEDOR=gemini`. Usa la API REST, sin SDK.
import { ErrorProveedorIa, pedirAlProveedor, respuestaIa, type MensajeIa, type PeticionIa, type RespuestaIa } from "./llamadaIa";

export const URL_API_GEMINI = "https://generativelanguage.googleapis.com/v1beta/models";
// El alias de Google para su modelo Flash vigente, así no hay que cambiar el código cuando cambia la versión
export const MODELO_GEMINI_POR_DEFECTO = "gemini-flash-latest";
// Gemini razona antes de responder y ese razonamiento cuenta como salida: el tope de la ruta se agranda hasta aquí
const SALIDA_MINIMA_GEMINI = 8192;

type ParteGemini = { text: string } | { inlineData: { mimeType: string; data: string } };
type TurnoGemini = { role: "user" | "model"; parts: ParteGemini[] };
type RespuestaGemini = {
    candidates?: { content?: { parts?: { text?: unknown; thought?: unknown }[] } }[];
    usageMetadata?: { promptTokenCount?: unknown; candidatesTokenCount?: unknown; thoughtsTokenCount?: unknown };
} | null;

export function modeloGemini(): string {
    return (process.env.GEMINI_MODELO?.trim() || MODELO_GEMINI_POR_DEFECTO).replace(/^models\//, "");
}

/** El contenido de un mensaje (texto, o partes de texto e imagen en `data:`) en las partes que pide Gemini. */
function partesGemini(contenido: unknown): ParteGemini[] {
    // Gemini rechaza una parte de texto vacía (el asistente puede guardar un turno sin mensaje)
    if (typeof contenido === "string") return contenido.trim() ? [{ text: contenido }] : [];
    if (!Array.isArray(contenido)) return [];
    return contenido.flatMap((parte): ParteGemini[] => {
        if (parte?.type === "text" && typeof parte.text === "string") return parte.text.trim() ? [{ text: parte.text }] : [];
        const imagen = parte?.type === "image_url" ? /^data:([^;]+);base64,([\s\S]+)$/.exec(String(parte.image_url?.url ?? "")) : null;
        return imagen ? [{ inlineData: { mimeType: imagen[1], data: imagen[2] } }] : [];
    });
}

/**
 * La conversación como la acepta Gemini: sin turnos vacíos, con los turnos seguidos del mismo rol juntos y empezando por
 * el usuario (el asistente recorta los últimos mensajes y puede dejar uno suyo al principio, o dos del usuario seguidos).
 */
function turnosGemini(mensajes: MensajeIa[]): TurnoGemini[] {
    const turnos: TurnoGemini[] = [];
    for (const mensaje of mensajes) {
        if (mensaje.role === "system") continue;
        const role = mensaje.role === "assistant" ? "model" : "user";
        const parts = partesGemini(mensaje.content);
        if (parts.length === 0 || (turnos.length === 0 && role === "model")) continue;
        const ultimo = turnos.at(-1);
        if (ultimo?.role === role) ultimo.parts.push(...parts);
        else turnos.push({ role, parts });
    }
    return turnos;
}

/**
 * Los mensajes de sistema van como instrucción aparte; los del asistente, con el rol `model`. No se manda la
 * temperatura de la ruta: Google recomienda dejar la del modelo, porque una más baja puede hacer que se repita.
 */
export function cuerpoGemini({ mensajes, maxTokens }: { mensajes: MensajeIa[]; maxTokens: number }) {
    const sistema = mensajes.filter((m) => m.role === "system").flatMap((m) => partesGemini(m.content));
    return {
        ...(sistema.length > 0 ? { systemInstruction: { parts: sistema } } : {}),
        contents: turnosGemini(mensajes),
        generationConfig: { maxOutputTokens: Math.max(maxTokens, SALIDA_MINIMA_GEMINI) },
    };
}

export async function llamarGemini({ mensajes, maxTokens = 4096 }: PeticionIa): Promise<RespuestaIa> {
    const clave = (process.env.GEMINI_API_KEY || "").trim();
    if (!clave) throw new ErrorProveedorIa("Falta GEMINI_API_KEY.");

    const datos = await pedirAlProveedor("Gemini", `${URL_API_GEMINI}/${encodeURIComponent(modeloGemini())}:generateContent`, {
        encabezados: { "x-goog-api-key": clave },
        cuerpo: cuerpoGemini({ mensajes, maxTokens }),
    }) as RespuestaGemini;
    const partes = datos?.candidates?.[0]?.content?.parts ?? [];
    const texto = partes.filter((p) => typeof p.text === "string" && p.thought !== true).map((p) => p.text).join("");
    // El razonamiento se cobra como salida
    const uso = datos?.usageMetadata;
    const salida = [uso?.candidatesTokenCount, uso?.thoughtsTokenCount].reduce<number>((suma, n) => suma + (typeof n === "number" ? n : 0), 0);
    return respuestaIa("Gemini", texto, uso?.promptTokenCount, salida);
}
