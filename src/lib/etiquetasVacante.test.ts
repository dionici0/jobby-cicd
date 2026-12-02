import { describe, expect, it } from "vitest";
import { etiquetaContrato, etiquetaModalidad } from "./etiquetasVacante";

describe("etiquetas de vacante (HZ-117)", () => {
    it("HZ-117 muestra la modalidad y el contrato con su nombre, no con el valor interno", () => {
        expect(etiquetaModalidad("HIBRIDO")).toBe("Híbrido");
        expect(etiquetaModalidad("PRESENCIAL")).toBe("Presencial");
        expect(etiquetaContrato("TIEMPO_COMPLETO")).toBe("Tiempo completo");
        expect(etiquetaContrato("ESTADIA")).toBe("Estadía");
    });

    it("un valor vacío no muestra nada y uno desconocido se muestra tal cual", () => {
        expect(etiquetaModalidad(null)).toBe("");
        expect(etiquetaContrato("OTRO")).toBe("OTRO");
    });
});
