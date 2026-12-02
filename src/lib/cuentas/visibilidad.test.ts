import { describe, expect, it } from "vitest";
import {
    EMPRESA_VISIBLE, ESTUDIANTE_VISIBLE, PERFIL_VISIBLE, USUARIO_NO_DISPONIBLE,
    empresaVisible, estudianteVisible, perfilVisible,
} from "./visibilidad";

const activa = { estadoCuenta: "ACTIVA" as const };

describe("visibilidad de las cuentas (RN-GEN-05, DEC-069)", () => {
    it("RN-GEN-05 los filtros piden cuenta activa y, para empresas, aprobada", () => {
        expect(ESTUDIANTE_VISIBLE).toEqual({ usuario: { estadoCuenta: "ACTIVA" } });
        expect(EMPRESA_VISIBLE).toEqual({ usuario: { estadoCuenta: "ACTIVA" }, estatus_verificacion: "APROBADA" });
        expect(PERFIL_VISIBLE.OR).toEqual([{ estudiante: ESTUDIANTE_VISIBLE }, { empresa: EMPRESA_VISIBLE }]);
        expect(USUARIO_NO_DISPONIBLE).toBe("Usuario no disponible");
    });

    it.each(["DESACTIVADA", "BAJA_SOLICITADA", "PENDIENTE"] as const)(
        "RN-GEN-05 un estudiante %s no se muestra", (estadoCuenta) => {
            expect(estudianteVisible({ usuario: { estadoCuenta } })).toBe(false);
            expect(perfilVisible({ estudiante: { usuario: { estadoCuenta } } })).toBe(false);
        });

    it("RN-GEN-05 un estudiante activo se muestra", () => {
        expect(estudianteVisible({ usuario: activa })).toBe(true);
        expect(perfilVisible({ estudiante: { usuario: activa }, empresa: null })).toBe(true);
    });

    it.each(["SUSPENDIDA", "REQUIERE_CAMBIOS", "PENDIENTE", "RECHAZADA", "SIN_ENVIAR"] as const)(
        "RN-GEN-05 una empresa %s no se muestra aunque su cuenta esté activa", (estatus_verificacion) => {
            expect(empresaVisible({ estatus_verificacion, usuario: activa })).toBe(false);
        });

    it("RN-GEN-05 una empresa aprobada con la cuenta desactivada no se muestra", () => {
        expect(empresaVisible({ estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "DESACTIVADA" } })).toBe(false);
        expect(perfilVisible({ estudiante: null, empresa: { estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "DESACTIVADA" } } })).toBe(false);
    });

    it("RN-GEN-05 una empresa aprobada y activa se muestra", () => {
        expect(empresaVisible({ estatus_verificacion: "APROBADA", usuario: activa })).toBe(true);
    });

    it("sin dueño o sin datos, no se muestra", () => {
        expect(perfilVisible(null)).toBe(false);
        expect(perfilVisible({ estudiante: null, empresa: null })).toBe(false);
        expect(estudianteVisible({ usuario: null })).toBe(false);
    });
});
