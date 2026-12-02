import { describe, expect, it } from "vitest";
import { AVISO_MATRICULA_PENDIENTE, AVISO_RFC_PENDIENTE, codigoVencido, destinoTrasLimpiarCookie } from "./registroPendiente";

const ahora = new Date("2026-11-03T12:00:00Z");
const ORIGEN = "https://joby.test/verificar-correo/limpiar";

describe("codigoVencido", () => {
    it("RN-CTA-06 un código que vence después de ahora sigue vigente", () => {
        expect(codigoVencido(new Date("2026-11-03T12:10:00Z"), ahora)).toBe(false);
        expect(codigoVencido(ahora, ahora)).toBe(false);
    });

    it("RN-CTA-06 un código que ya venció, o que se borró al vencer, libera la matrícula o el RFC", () => {
        expect(codigoVencido(new Date("2026-11-03T11:59:59Z"), ahora)).toBe(true);
        expect(codigoVencido(null, ahora)).toBe(true);
    });
});

describe("avisos de registro pendiente", () => {
    it("RN-CTA-06 no muestran ningún correo", () => {
        expect(AVISO_MATRICULA_PENDIENTE).not.toContain("@");
        expect(AVISO_RFC_PENDIENTE).not.toContain("@");
    });
});

describe("destinoTrasLimpiarCookie (HZ-14)", () => {
    it.each([
        ["/", "/"],
        ["/login", "/login"],
        ["/registro?tipo=empresa", "/registro?tipo=empresa"],
        ["/login?redirect=%2Fvacantes%2F5", "/login?redirect=%2Fvacantes%2F5"],
    ])("regresa a %s", (desde, esperado) => {
        expect(destinoTrasLimpiarCookie(desde, ORIGEN)).toBe(esperado);
    });

    it.each([null, "", "//evil.test/login", "https://evil.test/", "/inicio", "/verificar-correo?email=a", "login", "/\\evil.test"])(
        "manda a /login con %j",
        (desde) => {
            expect(destinoTrasLimpiarCookie(desde, ORIGEN)).toBe("/login");
        },
    );
});
