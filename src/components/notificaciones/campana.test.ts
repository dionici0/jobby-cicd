import { describe, expect, it } from "vitest";
import { explicarCampana } from "./campana";

describe("explicarCampana (HZ-126, DEC-068)", () => {
    it("DEC-068 nombra por separado los avisos sin leer y las postulaciones sin abrir", () => {
        expect(explicarCampana(2, 1)).toBe("2 avisos sin leer · 1 postulación sin abrir");
        expect(explicarCampana(0, 3)).toBe("3 postulaciones sin abrir");
        expect(explicarCampana(1, 0)).toBe("1 aviso sin leer");
        expect(explicarCampana(0, 0)).toBe("Sin pendientes");
    });
});
