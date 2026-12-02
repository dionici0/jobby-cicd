import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorProveedorIa } from "./llamadaIa";
import { MODELO_MINIMAX, URL_API_MINIMAX, llamarMiniMax } from "./minimax";

const fetchMock = vi.fn<typeof fetch>();
const mensajes = [{ role: "user" as const, content: "Hola" }];

function respuesta(status: number, cuerpo?: unknown) {
    return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("MINIMAX_API_KEY", "clave-minimax");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("MINIMAX_API_URL", "");
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("llamarMiniMax", () => {
    it("manda el modelo, los mensajes y los límites, y devuelve el texto con sus tokens", async () => {
        fetchMock.mockResolvedValue(respuesta(200, {
            choices: [{ message: { content: "{\"ok\":true}" } }], usage: { prompt_tokens: 120, completion_tokens: 30 },
        }));

        expect(await llamarMiniMax({ mensajes, temperatura: 0.2, maxTokens: 100 }))
            .toEqual({ texto: "{\"ok\":true}", tokensEntrada: 120, tokensSalida: 30 });

        const [url, opciones] = fetchMock.mock.calls[0];
        expect(url).toBe(URL_API_MINIMAX);
        expect(opciones?.headers).toMatchObject({ Authorization: "Bearer clave-minimax" });
        expect(JSON.parse(String(opciones?.body))).toEqual({ model: MODELO_MINIMAX, messages: mensajes, temperature: 0.2, max_tokens: 100 });
        expect(opciones?.signal).toBeInstanceOf(AbortSignal);
    });

    it("usa la dirección de MINIMAX_API_URL; sin tokens, cuenta 0", async () => {
        vi.stubEnv("MINIMAX_API_URL", "http://127.0.0.1:3049/v1/chat/completions");
        fetchMock.mockResolvedValue(respuesta(200, { choices: [{ message: { content: "hola" } }] }));

        expect(await llamarMiniMax({ mensajes })).toEqual({ texto: "hola", tokensEntrada: 0, tokensSalida: 0 });
        expect(fetchMock.mock.calls[0][0]).toBe("http://127.0.0.1:3049/v1/chat/completions");
    });

    it("DEC-094 no manda GEMINI_API_KEY a MiniMax: es la clave de Google", async () => {
        vi.stubEnv("MINIMAX_API_KEY", "");
        vi.stubEnv("GEMINI_API_KEY", "clave-de-google");
        await expect(llamarMiniMax({ mensajes })).rejects.toMatchObject({ message: "Falta MINIMAX_API_KEY." });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("sin ninguna clave falla sin llamar a MiniMax", async () => {
        vi.stubEnv("MINIMAX_API_KEY", "");
        await expect(llamarMiniMax({ mensajes })).rejects.toBeInstanceOf(ErrorProveedorIa);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("HZ-77 un error de MiniMax lleva el estado pero no el cuerpo, que puede repetir el CV", async () => {
        fetchMock.mockResolvedValue(new Response("Texto del CV de Ana López rechazado", { status: 500 }));
        const error = await llamarMiniMax({ mensajes }).catch((e) => e);
        expect(error).toBeInstanceOf(ErrorProveedorIa);
        expect(error.message).toBe("MiniMax respondió 500.");
        expect(error.message).not.toContain("Ana");
    });

    it.each([
        ["la red falla", () => fetchMock.mockRejectedValue(new TypeError("fetch failed")), "No se pudo conectar con MiniMax.", false],
        ["se agota el tiempo", () => fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError")), "MiniMax no respondió en 50 segundos.", false],
        ["responde un error", () => fetchMock.mockResolvedValue(respuesta(429, { error: "límite" })), "MiniMax respondió 429.", false],
        ["responde sin texto", () => fetchMock.mockResolvedValue(respuesta(200, { choices: [] })), "MiniMax respondió sin texto.", true],
        ["responde sin JSON", () => fetchMock.mockResolvedValue(new Response("<html>", { status: 200 })), "MiniMax respondió sin JSON.", true],
    ])("RN-GEN-02 si %s lanza ErrorProveedorIa y dice si ya respondió (y se cobró)", async (_caso, preparar, mensaje, respondio) => {
        preparar();
        const error = await llamarMiniMax({ mensajes }).catch((e) => e);
        expect(error).toBeInstanceOf(ErrorProveedorIa);
        expect(error).toMatchObject({ message: mensaje, respondio });
    });
});
