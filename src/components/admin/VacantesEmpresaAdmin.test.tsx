import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ vacantes: vi.fn(), conteo: vi.fn(), bitacora: vi.fn(), tabla: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: { vacante: { findMany: mocks.vacantes, count: mocks.conteo }, bitacoraAdmin: { findMany: mocks.bitacora } },
}));
vi.mock("./TablaVacantesAdmin", () => ({ default: mocks.tabla }));

import VacantesEmpresaAdmin from "./VacantesEmpresaAdmin";

async function html(empresaId = 4) {
    return renderToStaticMarkup(await VacantesEmpresaAdmin({ empresaId, puedeRetirar: true }));
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.vacantes.mockResolvedValue([]);
    mocks.conteo.mockResolvedValue(0);
    mocks.tabla.mockReturnValue(null);
});

describe("VacantesEmpresaAdmin (RN-ADM-06)", () => {
    it("RN-ADM-06 la ficha muestra las vacantes de esa empresa, sin la columna de empresa", async () => {
        await html();
        expect(mocks.vacantes.mock.calls[0][0]).toMatchObject({ where: { empresaId: 4 }, take: 20 });
        expect(mocks.tabla.mock.calls[0][0]).toMatchObject({ mostrarEmpresa: false, puedeRetirar: true, vacantes: [] });
    });

    it("con más de las que caben, enlaza a la lista filtrada por la empresa", async () => {
        mocks.conteo.mockResolvedValue(25);
        expect(await html()).toContain('href="/admin/vacantes?empresa=4"');
        mocks.conteo.mockResolvedValue(3);
        expect(await html()).not.toContain("/admin/vacantes?empresa=4");
    });
});
