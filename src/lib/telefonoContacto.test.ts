import { describe, expect, it } from "vitest";
import { MENSAJE_TELEFONO_INVALIDO, esTelefonoValido, normalizarTelefono, validarTelefono } from "./telefonoContacto";

describe("teléfono de contacto (RN-POS-15, DEC-037)", () => {
    it.each([
        "9831234567", "983 123 4567", "983-123-4567", "(983) 123 4567", "+52 983 123 4567",
        "+501 612 3456", "6123456", "+501-612-3456", "983.123.4567",
    ])("RN-POS-15 acepta un teléfono de México o de Belice: %s", (telefono) => {
        expect(esTelefonoValido(telefono)).toBe(true);
    });

    it.each([
        ["menos de 7 dígitos", "612 345"],
        ["más de 15 dígitos", "+52 983 123 4567 8901"],
        ["un + en medio", "983+1234567"],
        ["letras", "983-ABC-4567"],
        ["más de 25 caracteres", "+52 (983) 123 - 45 - 67 - 00"],
    ])("rechaza %s", (_caso, telefono) => {
        expect(esTelefonoValido(telefono)).toBe(false);
    });

    it("normaliza espacios y deja vacío como null", () => {
        expect(normalizarTelefono("  983   123  4567 ")).toBe("983 123 4567");
        expect(normalizarTelefono("   ")).toBeNull();
        expect(normalizarTelefono(undefined)).toBeNull();
        expect(normalizarTelefono(9831234567)).toBeNull();
    });

    it("validarTelefono: vacío es opcional, uno válido se normaliza y uno inválido da el mensaje", () => {
        expect(validarTelefono("")).toEqual({ ok: true, telefono: null });
        expect(validarTelefono(" +501  612 3456 ")).toEqual({ ok: true, telefono: "+501 612 3456" });
        expect(validarTelefono("12")).toEqual({ ok: false, mensaje: MENSAJE_TELEFONO_INVALIDO });
        // Lo que no es texto no borra el teléfono: se rechaza
        expect(validarTelefono(9831234567)).toEqual({ ok: false, mensaje: MENSAJE_TELEFONO_INVALIDO });
        expect(validarTelefono(undefined)).toEqual({ ok: true, telefono: null });
    });
});
