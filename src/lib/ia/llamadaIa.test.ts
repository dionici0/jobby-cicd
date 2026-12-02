import { describe, expect, it } from "vitest";
import { limpiarRespuestaJson } from "./llamadaIa";

describe("limpiarRespuestaJson", () => {
    it.each([
        ["<think>pensando</think>\n{\"a\":1}", "{\"a\":1}"],
        ["```json\n{\"a\":1}\n```", "{\"a\":1}"],
        ["Aquí tienes: {\"a\":1} gracias", "{\"a\":1}"],
        ["Lista: [1,2] fin", "[1,2]"],
        ["sin json", "sin json"],
    ])("limpia %j", (entrada, esperado) => {
        expect(limpiarRespuestaJson(entrada)).toBe(esperado);
    });
});
