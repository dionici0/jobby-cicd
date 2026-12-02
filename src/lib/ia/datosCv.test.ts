import { describe, expect, it } from "vitest";
import { MAX_HABILIDADES } from "@/lib/habilidades";
import { LIMITES_IMPORTAR, cvSinDatos, normalizarDatosCv, normalizarFecha } from "./datosCv";

describe("datos de un CV analizado (KAN-48)", () => {
    it.each([
        ["2020-03-15", "2020-03-15"],
        ["2020-03", "2020-03-01"],
        ["2020", "2020-01-01"],
        [" 2021-12-01 ", "2021-12-01"],
        ["2020-02-30", ""],
        ["Enero 2020", ""],
        ["", ""],
        [null, ""],
    ])("normaliza la fecha %j a %j", (entrada, esperado) => {
        expect(normalizarFecha(entrada)).toBe(esperado);
    });

    it("acomoda cualquier respuesta a la forma esperada", () => {
        for (const crudo of [null, [1, 2], "texto", 42, {}]) {
            const datos = normalizarDatosCv(crudo);
            expect(datos).toEqual({ resumen: "", habilidades: [], idiomas: [], experiencias: [], educacion: [] });
            expect(cvSinDatos(datos)).toBe(true);
        }
    });

    it("recorta a los límites del guardado, quita repetidos y vacíos, y descarta lo que no es objeto", () => {
        const datos = normalizarDatosCv({
            resumen: "r".repeat(3_000),
            habilidades: [...Array.from({ length: 60 }, (_, i) => `H${i}`), "h1"],
            idiomas: ["Inglés", " inglés ", "", 5, "Francés"],
            experiencias: [null, "x", { empresa: "Acme", puesto: "P".repeat(200), logros: Array(25).fill("hice algo distinto").map((l, i) => `${l} ${i}`), fechaInicio: "2024", fechaFin: "" }],
            educacion: [{ titulo: "TSU", institucion: "UT", año: 1800 }, { titulo: "Curso", institucion: "Platzi", año: "2025" }],
        });
        expect(datos.resumen).toHaveLength(LIMITES_IMPORTAR.resumen);
        // DEC-089: la vista previa ya muestra lo que se guarda: sin repetidas («h1» = «H1») y hasta 15
        expect(datos.habilidades).toHaveLength(MAX_HABILIDADES);
        expect(datos.habilidades.filter((h) => h.toLowerCase() === "h1")).toHaveLength(1);
        expect(datos.idiomas).toEqual(["Inglés", "Francés"]);
        expect(datos.experiencias).toHaveLength(1);
        expect(datos.experiencias[0].puesto).toHaveLength(LIMITES_IMPORTAR.puesto);
        expect(datos.experiencias[0].logros).toHaveLength(LIMITES_IMPORTAR.logros);
        expect(datos.experiencias[0]).toMatchObject({ fechaInicio: "2024-01-01", fechaFin: "" });
        expect(datos.educacion.map((e) => e.año)).toEqual([null, 2025]);
        expect(cvSinDatos(datos)).toBe(false);
    });

    it("DEC-089 las habilidades que trae la IA salen con la forma del catálogo", () => {
        expect(normalizarDatosCv({ habilidades: ["nodejs", "typescript", "Contabilidad Fiscal", "NODE JS"] }).habilidades)
            .toEqual(["Node.js", "TypeScript", "Contabilidad Fiscal"]);
    });
});
