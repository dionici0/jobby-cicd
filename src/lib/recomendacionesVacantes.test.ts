import { describe, expect, it } from "vitest";
import { elegirRecomendaciones } from "./recomendacionesVacantes";

const dia = (n: number) => new Date(Date.UTC(2026, 10, n));

describe("elegirRecomendaciones (DEC-089, opción B)", () => {
    const vacantes = [
        { id: 1, habilidades_req: ["React", "Node.js", "SQL"], createdAt: dia(1) },
        { id: 2, habilidades_req: ["React"], createdAt: dia(5) },
        { id: 3, habilidades_req: ["Repostería"], createdAt: dia(9) },
        { id: 4, habilidades_req: ["JavaScript", "TypeScript", "Git"], createdAt: dia(3) },
        { id: 5, habilidades_req: ["Inglés - B2"], createdAt: dia(10) },
    ];

    it("DEC-089 solo las que piden al menos una habilidad del estudiante, más coincidencias primero y luego la más reciente", () => {
        const elegidas = elegirRecomendaciones(["reactjs", "nodejs", "typescript"], vacantes);
        expect(elegidas.map((v) => v.id)).toEqual([1, 2, 4]);
        expect(elegidas[0]).toEqual({ id: 1, coincidentes: ["React", "Node.js"], faltantes: ["SQL"] });
        expect(elegidas[2]).toEqual({ id: 4, coincidentes: ["TypeScript"], faltantes: ["JavaScript", "Git"] });
    });

    it("DEC-089 sin falsos positivos: «Java» no recomienda una vacante de JavaScript; los idiomas no cuentan", () => {
        expect(elegirRecomendaciones(["Java", "Inglés - B2"], vacantes)).toEqual([]);
    });

    it("sin habilidades no hay recomendaciones, y se muestran cuatro como máximo", () => {
        expect(elegirRecomendaciones([], vacantes)).toEqual([]);
        const muchas = Array.from({ length: 9 }, (_, i) => ({ id: i + 10, habilidades_req: ["React"], createdAt: dia(i + 1) }));
        expect(elegirRecomendaciones(["React"], muchas).map((v) => v.id)).toEqual([18, 17, 16, 15]);
    });
});
