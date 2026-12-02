import { describe, expect, it } from "vitest";
import { destinoInterno, esRutaInterna, rutaConRedirect } from "./rutaInterna";

describe("RN-CTA-09 solo rutas internas", () => {
    it.each(["/inicio", "/v/abc123", "/empresa/inicio?tab=1", "/perfil#datos"])("RN-CTA-09 acepta %s", (ruta) => {
        expect(esRutaInterna(ruta)).toBe(true);
    });

    it.each([
        "https://google.com",
        "//google.com",
        "/\\google.com",
        "/\t/google.com",
        "/\n/google.com",
        "javascript:alert(1)",
        "inicio",
        "",
        null,
        undefined,
        `/${"a".repeat(600)}`,
    ])("RN-CTA-09 rechaza %j", (ruta) => {
        expect(esRutaInterna(ruta)).toBe(false);
    });

    it("RN-CTA-09 cualquier otra dirección lleva al inicio del rol", () => {
        expect(destinoInterno("https://google.com", "/empresa/inicio")).toBe("/empresa/inicio");
        expect(destinoInterno(null, "/inicio")).toBe("/inicio");
        expect(destinoInterno("/v/abc", "/inicio")).toBe("/v/abc");
    });
});

describe("RN-CTA-16 el login y el registro se pasan la vacante (HZ-134)", () => {
    it("HZ-134 lleva el redirect interno, codificado", () => {
        expect(rutaConRedirect("/registro", "/v/xyz?a=1")).toBe("/registro?redirect=%2Fv%2Fxyz%3Fa%3D1");
        expect(rutaConRedirect("/login", "/v/xyz")).toBe("/login?redirect=%2Fv%2Fxyz");
    });

    it.each([null, undefined, "", "https://otro.sitio", "//otro.sitio"])("HZ-134 sin un redirect interno (%s) queda la ruta sola", (redirect) => {
        expect(rutaConRedirect("/login", redirect)).toBe("/login");
    });
});
