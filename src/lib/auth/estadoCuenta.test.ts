import { describe, expect, it } from "vitest";
import { AVISO_CUENTA_DESACTIVADA, AVISO_SESION_CERRADA, avisoDeSesionCortada, cuentaUtilizable } from "./estadoCuenta";

describe("estado de la cuenta en una sola columna (DEC-014)", () => {
    it.each([
        ["ACTIVA", true, true],
        ["PENDIENTE", true, false],
        ["PENDIENTE", false, true],
        ["BAJA_SOLICITADA", false, false],
        ["DESACTIVADA", false, false],
    ] as const)("RN-CTA-10 una cuenta %s con exigirVerificado=%s se puede usar: %s", (estado, exigirVerificado, esperado) => {
        expect(cuentaUtilizable(estado, exigirVerificado)).toBe(esperado);
    });

    it("RN-CTA-10 RN-CTA-17 el login dice por qué se cortó la sesión", () => {
        expect(avisoDeSesionCortada("desactivada")).toBe(AVISO_CUENTA_DESACTIVADA);
        expect(AVISO_CUENTA_DESACTIVADA).toBe("Tu cuenta está desactivada. Si crees que es un error, comunícate con Vinculación de la UT Chetumal.");
        expect(avisoDeSesionCortada("cerrada")).toBe(AVISO_SESION_CERRADA);
        expect(avisoDeSesionCortada(null)).toBeNull();
    });
});
