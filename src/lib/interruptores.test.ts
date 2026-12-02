import { afterEach, describe, expect, it, vi } from "vitest";
import {
    APAGADOS_SI_NO_EXISTEN,
    VARIABLES_INTERRUPTOR,
    estaEncendido,
    interpretarInterruptor,
    metadatosSiEncendido,
    responderFuncionApagada,
    type Interruptor,
} from "./interruptores";

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("interpretarInterruptor", () => {
    it.each(["false", "0", "off", "no", "apagado", "FALSE", "Off", " off ", "No", "APAGADO"])(
        "RN-GEN-01 / RN-GEN-02 cuenta %j como apagado",
        (valor) => {
            expect(interpretarInterruptor(valor)).toBe(false);
        },
    );

    it("RN-GEN-01 / RN-GEN-02 cuenta una variable que no existe como encendida (PM, 2026-11-03)", () => {
        expect(interpretarInterruptor(undefined)).toBe(true);
    });

    it.each(["", "   ", "true", "1", "on", "si", "sí", "encendido", "fasle", "cualquier cosa"])(
        "RN-GEN-01 / RN-GEN-02 cuenta cualquier otro valor (%j) como encendido",
        (valor) => {
            expect(interpretarInterruptor(valor)).toBe(true);
        },
    );

    it.each([undefined, "", "   "])("DEC-085 sin valor (%j) toma el valor por defecto que se le pida", (valor) => {
        expect(interpretarInterruptor(valor, false)).toBe(false);
        expect(interpretarInterruptor(valor, true)).toBe(true);
    });

    it("DEC-085 con valor, el valor por defecto no cuenta", () => {
        expect(interpretarInterruptor("true", false)).toBe(true);
        expect(interpretarInterruptor("apagado", true)).toBe(false);
    });
});

describe("estaEncendido", () => {
    const casos: Array<[Interruptor, string]> = [
        ["reloj", "INTERRUPTOR_RELOJ"],
        ["suscripciones", "INTERRUPTOR_SUSCRIPCIONES"],
        ["cvIa", "INTERRUPTOR_CV_IA"],
        ["resumenPostulaciones", "INTERRUPTOR_RESUMEN_POSTULACIONES"],
        ["tv", "INTERRUPTOR_TV"],
    ];

    it("RN-GEN-01 / RN-GEN-02 lee una variable por función", () => {
        expect(VARIABLES_INTERRUPTOR).toEqual({
            ...Object.fromEntries(casos), testimonios: "INTERRUPTOR_TESTIMONIOS",
            chat: "INTERRUPTOR_CHAT", comunidad: "INTERRUPTOR_COMUNIDAD", acreditaciones: "INTERRUPTOR_ACREDITACIONES",
        });
        expect(APAGADOS_SI_NO_EXISTEN).toEqual(["testimonios", "chat", "comunidad", "acreditaciones"]);
    });

    it.each([
        ["chat", "INTERRUPTOR_CHAT"],
        ["comunidad", "INTERRUPTOR_COMUNIDAD"],
        ["acreditaciones", "INTERRUPTOR_ACREDITACIONES"],
    ] as const)("RN-GEN-01 (PM 2026-11-24, DEC-090) %s viene apagado si %s no existe o está vacía, y se enciende con true", (interruptor, variable) => {
        vi.stubEnv(variable, undefined);
        expect(estaEncendido(interruptor)).toBe(false);
        vi.stubEnv(variable, "");
        expect(estaEncendido(interruptor)).toBe(false);
        vi.stubEnv(variable, "true");
        expect(estaEncendido(interruptor)).toBe(true);
        vi.stubEnv(variable, "apagado");
        expect(estaEncendido(interruptor)).toBe(false);
    });

    it.each([undefined, ""])("DEC-085 los testimonios vienen apagados si INTERRUPTOR_TESTIMONIOS es %j", (valor) => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", valor);
        expect(estaEncendido("testimonios")).toBe(false);
    });

    it.each(["true", "1", "encendido"])("DEC-085 los testimonios se encienden con INTERRUPTOR_TESTIMONIOS=%s", (valor) => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", valor);
        expect(estaEncendido("testimonios")).toBe(true);
    });

    it("DEC-085 los testimonios se apagan con un valor de apagado, como los demás", () => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", "false");
        expect(estaEncendido("testimonios")).toBe(false);
    });

    it.each(casos)("RN-GEN-01 / RN-GEN-02 %s viene encendido si %s no existe", (interruptor, variable) => {
        vi.stubEnv(variable, undefined);
        expect(estaEncendido(interruptor)).toBe(true);
    });

    it.each(casos)("RN-GEN-01 / RN-GEN-02 %s se apaga con %s=false", (interruptor, variable) => {
        vi.stubEnv(variable, "false");
        expect(estaEncendido(interruptor)).toBe(false);
    });

    it("RN-GEN-01 / RN-GEN-02 apagar un interruptor no apaga los demás", () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "off");
        vi.stubEnv("INTERRUPTOR_SUSCRIPCIONES", undefined);
        vi.stubEnv("INTERRUPTOR_CV_IA", "true");

        expect(estaEncendido("reloj")).toBe(false);
        expect(estaEncendido("suscripciones")).toBe(true);
        expect(estaEncendido("cvIa")).toBe(true);
    });

    it("RN-GEN-01 / RN-GEN-02 lee la variable en cada llamada", () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "0");
        expect(estaEncendido("reloj")).toBe(false);

        vi.stubEnv("INTERRUPTOR_RELOJ", "1");
        expect(estaEncendido("reloj")).toBe(true);
    });
});

describe("responderFuncionApagada", () => {
    it("RN-GEN-01 / RN-GEN-02 responde 404 en JSON", async () => {
        const respuesta = responderFuncionApagada();

        expect(respuesta.status).toBe(404);
        await expect(respuesta.json()).resolves.toEqual({ error: "Esta función no está disponible." });
    });
});

describe("metadatosSiEncendido (RN-GEN-01)", () => {
    it("RN-GEN-01 encendida da los metadatos de la página; apagada, ninguno, para que su título no quede en la pestaña", async () => {
        const generar = metadatosSiEncendido("acreditaciones", { title: "Validación de Experiencias" });
        vi.stubEnv("INTERRUPTOR_ACREDITACIONES", "true");
        expect(await generar()).toEqual({ title: "Validación de Experiencias" });
        vi.stubEnv("INTERRUPTOR_ACREDITACIONES", undefined);
        expect(await generar()).toEqual({});
    });
});
