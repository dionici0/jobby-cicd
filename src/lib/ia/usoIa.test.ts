import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { LIMITES_IA, mensajeLimiteIa, periodoDeUso, textoUsoIa } from "./usoIa";

describe("límite del CV con IA (RN-GEN-02, KAN-48)", () => {
    it("RN-GEN-02 son 3 análisis al mes y 4 mensajes al día (PM, 2026-11-23)", () => {
        expect(LIMITES_IA).toEqual({
            CV_PDF_PARSE: { limite: 3, periodo: "mes" },
            CV_ASSISTANT: { limite: 4, periodo: "dia" },
        });
    });

    it("DEC-061 el día se cuenta en Chetumal: las 23:30 del 30 de noviembre siguen en ese día", () => {
        const ahora = new Date("2026-12-01T04:30:00Z"); // 23:30 del 30 de noviembre en Chetumal (UTC−5)
        expect(periodoDeUso("dia", ahora)).toEqual({ desde: new Date("2026-11-30T05:00:00Z"), renuevaEl: "2026-12-01" });
        expect(periodoDeUso("mes", ahora)).toEqual({ desde: new Date("2026-11-01T05:00:00Z"), renuevaEl: "2026-12-01" });
    });

    it("DEC-061 el mes cambia a la medianoche de Chetumal y diciembre se renueva en enero", () => {
        const ahora = new Date("2026-12-01T05:10:00Z"); // 00:10 del 1 de diciembre en Chetumal
        expect(periodoDeUso("mes", ahora)).toEqual({ desde: new Date("2026-12-01T05:00:00Z"), renuevaEl: "2027-01-01" });
    });

    it("dice cuántos quedan y, al llegar al límite, cuándo se renueva", () => {
        expect(textoUsoIa("CV_PDF_PARSE", { limite: 3, restantes: 2, renuevaEl: "2026-12-01" })).toBe("Te quedan 2 de 3 análisis este mes.");
        expect(textoUsoIa("CV_ASSISTANT", { limite: 4, restantes: 3, renuevaEl: "2026-11-24" })).toBe("Te quedan 3 de 4 mensajes hoy.");
        expect(textoUsoIa("CV_PDF_PARSE", { limite: 3, restantes: 0, renuevaEl: "2026-12-01" }))
            .toBe("Ya usaste tus 3 análisis de CV con IA de este mes. Se renuevan el 1 de diciembre.");
        expect(mensajeLimiteIa("CV_ASSISTANT", "2026-11-24")).toBe("Ya usaste tus 4 mensajes con el asistente de hoy. Se renuevan mañana.");
    });
});
