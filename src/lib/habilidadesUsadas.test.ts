import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ consulta: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: mocks.consulta } }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));

import { obtenerOpcionesDeSugerencia } from "./habilidadesUsadas";
import { NOMBRES_CATALOGO } from "./habilidades";

describe("obtenerOpcionesDeSugerencia (DEC-089)", () => {
    it("DEC-089 sugiere el catálogo y las de fuera que usan al menos 2 perfiles o vacantes", async () => {
        mocks.consulta.mockResolvedValue([
            { texto: "Contabilidad fiscal", usos: 3 },
            { texto: "Atencion a huespedes", usos: 1 },
        ]);
        const opciones = await obtenerOpcionesDeSugerencia();
        expect(opciones.slice(0, NOMBRES_CATALOGO.length)).toEqual([...NOMBRES_CATALOGO]);
        expect(opciones).toContain("Contabilidad fiscal");
        expect(opciones).not.toContain("Atencion a huespedes");
    });
});
