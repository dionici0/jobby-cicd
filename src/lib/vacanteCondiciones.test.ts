import { describe, expect, it } from "vitest";
import {
    CAMPOS_CONDICIONES, POSTULACIONES_QUE_FIJAN_CONDICIONES, avisoCondicionesFijas, condicionesCambiadas, condicionesDe,
    type CondicionesVacante,
} from "./vacanteCondiciones";

const guardadas: CondicionesVacante = {
    tipo_contrato: "ESTADIA", modalidad: "REMOTO", estado: "Quintana Roo", municipio: "Othón P. Blanco",
    horario: "09:00 - 18:00", sueldo_min: 12000, sueldo_max: null,
};

describe("condiciones de la vacante (RN-VAC-09, DEC-034)", () => {
    it("RN-VAC-09 fija sueldo, modalidad, estado y municipio, horario y tipo de contrato", () => {
        expect([...CAMPOS_CONDICIONES].sort()).toEqual(
            ["estado", "horario", "modalidad", "municipio", "sueldo_max", "sueldo_min", "tipo_contrato"],
        );
    });

    it("RN-VAC-09 las canceladas no cuentan como postulantes", () => {
        expect(POSTULACIONES_QUE_FIJAN_CONDICIONES).toEqual({ estatus: { not: "CANCELADA" } });
    });

    it("las mismas condiciones no son un cambio, aunque lleguen con otros campos", () => {
        expect(condicionesCambiadas({ ...guardadas, titulo: "Otro título", fecha_limite: "2026-12-01" }, guardadas)).toEqual([]);
    });

    it.each([
        ["sueldo_min", 8000], ["sueldo_max", 15000], ["modalidad", "PRESENCIAL"], ["estado", "Yucatán"],
        ["municipio", "Bacalar"], ["horario", "08:00 - 14:00"], ["tipo_contrato", "TIEMPO_COMPLETO"],
    ] as const)("RN-VAC-09 detecta el cambio de %s", (campo, valor) => {
        expect(condicionesCambiadas({ ...guardadas, [campo]: valor }, guardadas)).toEqual([campo]);
    });

    it("vacío, null y undefined son lo mismo, y los textos se comparan sin espacios a los lados", () => {
        expect(condicionesCambiadas({ ...guardadas, sueldo_max: undefined, municipio: "  Othón P. Blanco " }, guardadas)).toEqual([]);
        expect(condicionesCambiadas({ ...guardadas, horario: "" }, { ...guardadas, horario: null })).toEqual([]);
    });

    it("una condición que no llega cuenta como cambio", () => {
        const sinModalidad: Partial<CondicionesVacante> = { ...guardadas };
        delete sinModalidad.modalidad;
        expect(condicionesCambiadas(sinModalidad, guardadas)).toEqual(["modalidad"]);
        expect(condicionesCambiadas(null, guardadas)).toEqual(["tipo_contrato", "modalidad", "estado", "municipio", "horario", "sueldo_min"]);
    });

    it("un horario guardado en otro formato no cambia si llega igual", () => {
        const antiguas = { ...guardadas, horario: "Lunes a Viernes de 9:00 AM a 6:00 PM" };
        expect(condicionesCambiadas(condicionesDe(antiguas), antiguas)).toEqual([]);
    });

    it("el aviso dice cuántos postulantes hay y qué hacer para cambiar condiciones", () => {
        expect(avisoCondicionesFijas(1)).toContain("ya tiene 1 postulante.");
        expect(avisoCondicionesFijas(3)).toContain("ya tiene 3 postulantes.");
        expect(avisoCondicionesFijas(3)).toContain("cierra esta vacante y publica otra");
    });
});
