import { afterEach, describe, expect, it, vi } from "vitest";
import { enlacePerfilPublico, leerEnlacePerfilPublico, urlPerfilPublico } from "./enlace";

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("RN-GEN-03 enlace firmado del perfil público (HZ-76)", () => {
    it("RN-GEN-03 el enlace de un estudiante siempre es el mismo y se lee de vuelta", () => {
        const enlace = enlacePerfilPublico(42);
        expect(enlacePerfilPublico(42)).toBe(enlace);
        expect(enlace).toMatch(/^16-[A-Za-z0-9_-]{22}$/);
        expect(leerEnlacePerfilPublico(enlace)).toBe(42);
        expect(urlPerfilPublico(42)).toBe(`/p/${enlace}`);
    });

    it("RN-GEN-03 cambiar el id con la firma de otro estudiante no abre su perfil", () => {
        const firma42 = enlacePerfilPublico(42).slice(enlacePerfilPublico(42).indexOf("-") + 1);
        expect(leerEnlacePerfilPublico(`17-${firma42}`)).toBeNull();
        expect(leerEnlacePerfilPublico(`1-${firma42}`)).toBeNull();
    });

    it("RN-GEN-03 una firma alterada o recortada no sirve", () => {
        const enlace = enlacePerfilPublico(7);
        const ultimo = enlace.at(-1) === "A" ? "B" : "A";
        expect(leerEnlacePerfilPublico(`${enlace.slice(0, -1)}${ultimo}`)).toBeNull();
        expect(leerEnlacePerfilPublico(enlace.slice(0, -1))).toBeNull();
    });

    it.each([
        ["vacío", ""],
        ["sin firma", "7"],
        ["sin id", "-abcdefghijklmnopqrstuv"],
        ["id con ceros a la izquierda", `07-${"a".repeat(22)}`],
        ["id con mayúsculas", `A-${"a".repeat(22)}`],
        ["el formato cifrado anterior", "0123456789abcdef0123456789abcdef:abcd"],
        ["un número suelto", "42"],
    ])("RN-GEN-03 un enlace mal formado (%s) no abre nada", (_caso, enlace) => {
        expect(leerEnlacePerfilPublico(enlace)).toBeNull();
    });

    it("RN-GEN-03 con otra ENCRYPTION_KEY el enlace deja de servir", () => {
        const enlace = enlacePerfilPublico(42);
        vi.stubEnv("ENCRYPTION_KEY", "fedcba9876543210fedcba9876543210");
        expect(leerEnlacePerfilPublico(enlace)).toBeNull();
    });

    it.each([undefined, ""])("RN-CTA-15 sin ENCRYPTION_KEY (%j) no firma: no hay clave de respaldo", (valor) => {
        vi.stubEnv("ENCRYPTION_KEY", valor);
        expect(() => enlacePerfilPublico(1)).toThrow("Falta la variable de entorno ENCRYPTION_KEY");
    });

    it("RN-CTA-15 sin ENCRYPTION_KEY leer un enlace falla en vez de tratarlo como inválido", () => {
        const enlace = enlacePerfilPublico(1);
        vi.stubEnv("ENCRYPTION_KEY", undefined);
        expect(() => leerEnlacePerfilPublico(enlace)).toThrow("ENCRYPTION_KEY");
        expect(() => leerEnlacePerfilPublico("")).toThrow("ENCRYPTION_KEY");
    });

    it("RN-CTA-15 rechaza una ENCRYPTION_KEY que no tiene 32 caracteres", () => {
        vi.stubEnv("ENCRYPTION_KEY", "clave-corta");
        expect(() => enlacePerfilPublico(1)).toThrow("ENCRYPTION_KEY debe tener exactamente 32 caracteres");
    });
});
