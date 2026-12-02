import { describe, expect, it } from "vitest";
import {
    getSecreto,
    leerVariablesObligatorias,
    SECRETOS_OBLIGATORIOS,
    verificarSecretosObligatorios,
} from "./env";

const ENTORNO_VALIDO = {
    SESSION_SECRET: "clave-de-sesion",
    ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef",
    POSTULAR_INTENT_SECRET: "clave-de-intencion",
};

function entornoSin(nombre: string, valor?: string) {
    return { ...ENTORNO_VALIDO, [nombre]: valor };
}

describe("getSecreto", () => {
    it.each(SECRETOS_OBLIGATORIOS)("RN-CTA-15 falla nombrando %s si no está definida", (nombre) => {
        expect(() => getSecreto(nombre, entornoSin(nombre))).toThrow(
            `Falta la variable de entorno ${nombre}`,
        );
    });

    it.each(SECRETOS_OBLIGATORIOS)("RN-CTA-15 trata %s vacía o con solo espacios como faltante", (nombre) => {
        expect(() => getSecreto(nombre, entornoSin(nombre, ""))).toThrow(nombre);
        expect(() => getSecreto(nombre, entornoSin(nombre, "   "))).toThrow(nombre);
    });

    it("RN-CTA-15 devuelve el valor definido, sin cambiarlo", () => {
        expect(getSecreto("SESSION_SECRET", ENTORNO_VALIDO)).toBe("clave-de-sesion");
        expect(getSecreto("POSTULAR_INTENT_SECRET", ENTORNO_VALIDO)).toBe("clave-de-intencion");
    });

    it("RN-CTA-15 no usa SESSION_SECRET cuando falta POSTULAR_INTENT_SECRET", () => {
        expect(() => getSecreto("POSTULAR_INTENT_SECRET", entornoSin("POSTULAR_INTENT_SECRET"))).toThrow(
            "POSTULAR_INTENT_SECRET",
        );
    });

    it("RN-CTA-15 no usa POSTULAR_INTENT_SECRET cuando falta SESSION_SECRET", () => {
        expect(() => getSecreto("SESSION_SECRET", entornoSin("SESSION_SECRET"))).toThrow("SESSION_SECRET");
    });
});

describe("getSecreto con ENCRYPTION_KEY", () => {
    it("RN-CTA-15 acepta una ENCRYPTION_KEY de exactamente 32 caracteres", () => {
        expect(getSecreto("ENCRYPTION_KEY", ENTORNO_VALIDO)).toBe(ENTORNO_VALIDO.ENCRYPTION_KEY);
    });

    it.each([1, 16, 31, 33, 64])("RN-CTA-15 rechaza una ENCRYPTION_KEY de %i caracteres", (longitud) => {
        const entorno = entornoSin("ENCRYPTION_KEY", "a".repeat(longitud));
        expect(() => getSecreto("ENCRYPTION_KEY", entorno)).toThrow(
            `ENCRYPTION_KEY debe tener exactamente 32 caracteres ASCII (tiene ${longitud})`,
        );
    });

    it("RN-CTA-15 rechaza 32 caracteres que no son ASCII (la clave debe tener 32 bytes)", () => {
        const entorno = entornoSin("ENCRYPTION_KEY", "ñ".repeat(32));
        expect(() => getSecreto("ENCRYPTION_KEY", entorno)).toThrow("ENCRYPTION_KEY debe tener exactamente 32");
    });
});

describe("verificarSecretosObligatorios", () => {
    it("RN-CTA-15 no falla con las tres claves válidas", () => {
        expect(() => verificarSecretosObligatorios(ENTORNO_VALIDO)).not.toThrow();
    });

    it.each(SECRETOS_OBLIGATORIOS)("RN-CTA-15 falla al arrancar nombrando %s si falta", (nombre) => {
        const otras = SECRETOS_OBLIGATORIOS.filter((otro) => otro !== nombre);
        let mensaje = "";
        try {
            verificarSecretosObligatorios(entornoSin(nombre));
        } catch (error) {
            mensaje = (error as Error).message;
        }
        expect(mensaje).toContain(`Falta la variable de entorno ${nombre}`);
        for (const otro of otras) expect(mensaje).not.toContain(otro);
    });

    it("RN-CTA-15 nombra todas las claves con problemas en un solo error", () => {
        expect(() => verificarSecretosObligatorios({ ENCRYPTION_KEY: "corta" })).toThrow(
            /SESSION_SECRET[\s\S]*ENCRYPTION_KEY debe tener exactamente 32[\s\S]*POSTULAR_INTENT_SECRET/,
        );
    });
});

describe("leerVariablesObligatorias", () => {
    it("devuelve los valores cuando todas están definidas", () => {
        expect(leerVariablesObligatorias(["A", "B"], { A: "1", B: "2" })).toEqual({ A: "1", B: "2" });
    });

    it("falla nombrando todas las que faltan", () => {
        expect(() => leerVariablesObligatorias(["A", "B", "C"], { B: "2", C: " " })).toThrow(
            "Faltan variables de entorno: A, C.",
        );
    });
});
