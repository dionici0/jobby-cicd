import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ minimax: vi.fn(), gemini: vi.fn() }));
vi.mock("./minimax", async (original) => ({ ...(await original<typeof import("./minimax")>()), llamarMiniMax: m.minimax }));
vi.mock("./gemini", async (original) => ({ ...(await original<typeof import("./gemini")>()), llamarGemini: m.gemini }));

import { claveProveedorIa, llamarIa, modeloIa, nombreProveedorIa, proveedorIa, proveedorIaDesconocido } from "./proveedorIa";

const peticion = { mensajes: [{ role: "user" as const, content: "Hola" }] };

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("IA_PROVEEDOR", "");
    vi.stubEnv("GEMINI_MODELO", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("proveedor del CV con IA (DEC-094)", () => {
    it("DEC-094 sin IA_PROVEEDOR (o con otro valor) contesta MiniMax, como hasta ahora", async () => {
        for (const valor of ["", "minimax", "openai"]) {
            vi.stubEnv("IA_PROVEEDOR", valor);
            expect(proveedorIa()).toBe("minimax");
        }
        await llamarIa(peticion);
        expect(m.minimax).toHaveBeenCalledWith(peticion);
        expect(m.gemini).not.toHaveBeenCalled();
        expect(nombreProveedorIa()).toBe("MiniMax");
        expect(modeloIa()).toBe("MiniMax-M3");
        expect(claveProveedorIa()).toBe("MINIMAX_API_KEY");
    });

    it("DEC-094 con IA_PROVEEDOR=gemini contesta Gemini y el registro de uso guarda su modelo", async () => {
        vi.stubEnv("IA_PROVEEDOR", " Gemini ");
        await llamarIa(peticion);
        expect(m.gemini).toHaveBeenCalledWith(peticion);
        expect(m.minimax).not.toHaveBeenCalled();
        expect(nombreProveedorIa()).toBe("Google Gemini");
        expect(modeloIa()).toBe("gemini-flash-latest");
        expect(claveProveedorIa()).toBe("GEMINI_API_KEY");
    });

    it("DEC-094 la revisión de producción lo decide con las variables que recibe y reconoce un valor equivocado", () => {
        expect(proveedorIa({ IA_PROVEEDOR: "gemini" })).toBe("gemini");
        expect(nombreProveedorIa({})).toBe("MiniMax");
        expect(proveedorIaDesconocido({ IA_PROVEEDOR: "google" })).toBe(true);
        for (const valor of [undefined, "", "minimax", "GEMINI"]) expect(proveedorIaDesconocido({ IA_PROVEEDOR: valor })).toBe(false);
    });
});
