import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ grupos: vi.fn(), vacantes: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { postulacion: { groupBy: mocks.grupos }, vacante: { findMany: mocks.vacantes } } }));

import { decodeId } from "@/lib/utils/hash";
import { contarPostulacionesSinAbrir, filtroPostulacionesSinAbrir, textoPostulacionesSinAbrir } from "./postulacionesNuevas";

const ahora = new Date("2026-11-22T18:00:00Z");

beforeEach(() => {
    vi.resetAllMocks();
});

describe("contarPostulacionesSinAbrir (RN-NOT-02, RN-NOT-08, DEC-068)", () => {
    it("RN-NOT-02 cuenta solo las que siguen en «Enviada» con la gracia terminada y con estudiante (PM, 2026-11-22)", () => {
        expect(filtroPostulacionesSinAbrir(19, ahora)).toEqual({
            vacante: { empresaId: 19 }, estatus: "ENVIADA", editableHasta: { lte: ahora }, estudianteId: { not: null },
        });
    });

    it("RN-NOT-08 agrupa por vacante, de la que tiene más a la que tiene menos, con enlace a sus candidatos", async () => {
        mocks.grupos.mockResolvedValue([
            { vacanteId: 3, _count: { _all: 1 } }, { vacanteId: 5, _count: { _all: 4 } }, { vacanteId: 4, _count: { _all: 1 } },
        ]);
        mocks.vacantes.mockResolvedValue([{ id: 3, titulo: "Contador" }, { id: 4, titulo: "Chef" }, { id: 5, titulo: "Diseñador" }]);

        const resultado = await contarPostulacionesSinAbrir(19, ahora);

        expect(mocks.grupos).toHaveBeenCalledExactlyOnceWith({
            by: ["vacanteId"], where: filtroPostulacionesSinAbrir(19, ahora), _count: { _all: true },
        });
        expect(resultado.total).toBe(6);
        expect(resultado.totalVacantes).toBe(3);
        expect(resultado.vacantes.map((v) => [v.titulo, v.total])).toEqual([["Diseñador", 4], ["Contador", 1], ["Chef", 1]]);
        expect(resultado.vacantes.map((v) => decodeId(v.enlace.split("/").at(-1)!))).toEqual([5, 3, 4]);
    });

    it("RN-NOT-08 muestra hasta 5 vacantes, pero el total cuenta todas", async () => {
        mocks.grupos.mockResolvedValue(Array.from({ length: 7 }, (_, i) => ({ vacanteId: i + 1, _count: { _all: 2 } })));
        mocks.vacantes.mockResolvedValue(Array.from({ length: 7 }, (_, i) => ({ id: i + 1, titulo: `Vacante ${i + 1}` })));
        const resultado = await contarPostulacionesSinAbrir(19, ahora);
        expect(resultado).toMatchObject({ total: 14, totalVacantes: 7 });
        expect(resultado.vacantes).toHaveLength(5);
    });

    it("RN-NOT-08 «Ver todas» (sin límite) lista todas las vacantes", async () => {
        mocks.grupos.mockResolvedValue(Array.from({ length: 7 }, (_, i) => ({ vacanteId: i + 1, _count: { _all: 1 } })));
        mocks.vacantes.mockResolvedValue(Array.from({ length: 7 }, (_, i) => ({ id: i + 1, titulo: `Vacante ${i + 1}` })));
        expect((await contarPostulacionesSinAbrir(19, ahora, null)).vacantes).toHaveLength(7);
    });

    it("RN-NOT-02 sin postulaciones sin abrir no consulta las vacantes", async () => {
        mocks.grupos.mockResolvedValue([]);
        expect(await contarPostulacionesSinAbrir(19, ahora)).toEqual({ total: 0, totalVacantes: 0, vacantes: [] });
        expect(mocks.vacantes).not.toHaveBeenCalled();
    });

    it("el texto de cada fila", () => {
        expect(textoPostulacionesSinAbrir(1)).toBe("1 postulación nueva sin abrir");
        expect(textoPostulacionesSinAbrir(3)).toBe("3 postulaciones nuevas sin abrir");
    });
});
