import { describe, expect, it } from "vitest";
import { textoPeriodoAcademico } from "./datosAcademicos";

describe("texto del periodo académico (f502330)", () => {
    it.each([
        [3, "CUATRIMESTRAL", "3° cuatrimestre"],
        [3, "CUATRIMESTRE", "3° cuatrimestre"],
        [5, "SEMESTRAL", "5° semestre"],
        [5, "semestre", "5° semestre"],
        [2, null, "2° cuatrimestre"],
        [null, "CUATRIMESTRAL", null],
    ])("%s con %s es %s", (periodo, tipo, esperado) => {
        expect(textoPeriodoAcademico(periodo, tipo)).toBe(esperado);
    });
});
