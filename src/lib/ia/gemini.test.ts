import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MODELO_GEMINI_POR_DEFECTO, URL_API_GEMINI, llamarGemini } from "./gemini";
import { ErrorProveedorIa } from "./llamadaIa";

const fetchMock = vi.fn<typeof fetch>();

function respuesta(status: number, cuerpo?: unknown) {
    return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
}

const RESPUESTA_OK = {
    candidates: [{ content: { parts: [{ text: "{\"ok\":" }, { text: "true}" }] } }],
    usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 12, thoughtsTokenCount: 30 },
};

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("GEMINI_API_KEY", "clave-gemini");
    vi.stubEnv("GEMINI_MODELO", "");
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("llamarGemini (DEC-094)", () => {
    it("traduce los mensajes de chat: el sistema aparte, el asistente como «model»; devuelve el texto y sus tokens", async () => {
        fetchMock.mockResolvedValue(respuesta(200, RESPUESTA_OK));

        expect(await llamarGemini({
            mensajes: [
                { role: "system", content: "Responde con JSON." },
                { role: "user", content: "Hola" },
                { role: "assistant", content: "¿En qué te ayudo?" },
                { role: "user", content: "Mejora mi biografía" },
            ],
            temperatura: 0.2,
            maxTokens: 1000,
        })).toEqual({ texto: "{\"ok\":true}", tokensEntrada: 80, tokensSalida: 42 });

        const [url, opciones] = fetchMock.mock.calls[0];
        expect(url).toBe(`${URL_API_GEMINI}/${MODELO_GEMINI_POR_DEFECTO}:generateContent`);
        expect(opciones?.headers).toMatchObject({ "x-goog-api-key": "clave-gemini" });
        expect(JSON.parse(String(opciones?.body))).toEqual({
            systemInstruction: { parts: [{ text: "Responde con JSON." }] },
            contents: [
                { role: "user", parts: [{ text: "Hola" }] },
                { role: "model", parts: [{ text: "¿En qué te ayudo?" }] },
                { role: "user", parts: [{ text: "Mejora mi biografía" }] },
            ],
            // Sin la temperatura de la ruta (Google recomienda la del modelo); el razonamiento cuenta como salida
            generationConfig: { maxOutputTokens: 8192 },
        });
    });

    it("acomoda la conversación del asistente: sin turnos vacíos, sin dos seguidos del mismo rol y empezando por el estudiante", async () => {
        fetchMock.mockResolvedValue(respuesta(200, RESPUESTA_OK));
        await llamarGemini({ mensajes: [
            { role: "system", content: "Instrucciones" },
            { role: "assistant", content: "Turno recortado del asistente" },
            { role: "user", content: "Primero" },
            { role: "user", content: "Segundo" },
            { role: "assistant", content: "" },
            { role: "user", content: "Tercero" },
        ] });

        expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).contents).toEqual([
            { role: "user", parts: [{ text: "Primero" }, { text: "Segundo" }, { text: "Tercero" }] },
        ]);
    });

    it("manda la imagen de un CV escaneado como datos en línea", async () => {
        fetchMock.mockResolvedValue(respuesta(200, RESPUESTA_OK));
        await llamarGemini({ mensajes: [{ role: "user", content: [
            { type: "text", text: "Extrae el CV" },
            { type: "image_url", image_url: { url: "data:image/png;base64,QUJD" } },
        ] }] });

        expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).contents[0].parts).toEqual([
            { text: "Extrae el CV" },
            { inlineData: { mimeType: "image/png", data: "QUJD" } },
        ]);
    });

    it("usa el modelo de GEMINI_MODELO y no toma el razonamiento como respuesta", async () => {
        vi.stubEnv("GEMINI_MODELO", "models/gemini-otro");
        fetchMock.mockResolvedValue(respuesta(200, { candidates: [{ content: { parts: [
            { text: "pensando…", thought: true }, { text: "respuesta" },
        ] } }] }));

        expect(await llamarGemini({ mensajes: [{ role: "user", content: "x" }] })).toEqual({ texto: "respuesta", tokensEntrada: 0, tokensSalida: 0 });
        expect(fetchMock.mock.calls[0][0]).toBe(`${URL_API_GEMINI}/gemini-otro:generateContent`);
    });

    it("sin GEMINI_API_KEY falla sin llamar a Google", async () => {
        vi.stubEnv("GEMINI_API_KEY", "");
        await expect(llamarGemini({ mensajes: [{ role: "user", content: "x" }] })).rejects.toBeInstanceOf(ErrorProveedorIa);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
        ["responde un error (sin repetir el cuerpo, HZ-77)", () => fetchMock.mockResolvedValue(new Response("CV de Ana López", { status: 403 })), "Gemini respondió 403.", false],
        ["responde sin texto (ya se cobró)", () => fetchMock.mockResolvedValue(respuesta(200, { candidates: [] })), "Gemini respondió sin texto.", true],
    ])("RN-GEN-02 si %s lanza ErrorProveedorIa", async (_caso, preparar, mensaje, respondio) => {
        preparar();
        const error = await llamarGemini({ mensajes: [{ role: "user", content: "x" }] }).catch((e) => e);
        expect(error).toMatchObject({ message: mensaje, respondio });
        expect(error.message).not.toContain("Ana");
    });
});
