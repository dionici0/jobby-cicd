import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusVacante } from "@prisma/client";

const mocks = vi.hoisted(() => ({
    permiso: vi.fn(), vacantes: vi.fn(), conteo: vi.fn(), empresas: vi.fn(), bitacora: vi.fn(), tabla: vi.fn(), admin: vi.fn(),
}));
vi.mock("@/lib/auth/exigirPermisoAdmin", () => ({ exigirPermisoAdmin: mocks.permiso }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        vacante: { findMany: mocks.vacantes, count: mocks.conteo },
        empresa: { findMany: mocks.empresas },
        bitacoraAdmin: { findMany: mocks.bitacora },
        admin: { findUnique: mocks.admin },
    },
}));
vi.mock("@/components/admin/TablaVacantesAdmin", () => ({ default: mocks.tabla }));

import VacantesAdminPage from "./page";

function fila(id: number, cambios: Record<string, unknown> = {}) {
    return {
        id, titulo: `Vacante ${id}`, estatus: EstatusVacante.ABIERTA, fecha_limite: null, createdAt: new Date("2026-11-01T12:00:00Z"),
        procesoConcluidoAt: null, causaConclusion: null, empresa: { id: 4, nombre_comercial: "Empresa Uno" }, _count: { postulaciones: 1 },
        ...cambios,
    };
}

async function pagina(searchParams: Record<string, string> = {}) {
    return renderToStaticMarkup(await VacantesAdminPage({ searchParams: Promise.resolve(searchParams) }));
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.vacantes.mockResolvedValue([]);
    mocks.conteo.mockResolvedValue(0);
    mocks.empresas.mockResolvedValue([{ id: 4, nombre_comercial: "Empresa Uno" }]);
    mocks.bitacora.mockResolvedValue([]);
    mocks.tabla.mockReturnValue(null);
    mocks.permiso.mockResolvedValue(9);
    mocks.admin.mockResolvedValue({ esSuperAdmin: false });
});

describe("VacantesAdminPage (RN-ADM-06)", () => {
    it("RN-ADM-06 revisa el permiso antes de leer", async () => {
        mocks.permiso.mockRejectedValue(new Error("REDIRECT:/admin"));
        await expect(pagina()).rejects.toThrow("REDIRECT:/admin");
        expect(mocks.permiso).toHaveBeenCalledWith("admin.vacantes.ver");
        expect(mocks.vacantes).not.toHaveBeenCalled();
    });

    it("RN-ADM-06 la lista y el total usan el mismo filtro por empresa y estado", async () => {
        mocks.conteo.mockResolvedValue(45);
        const html = await pagina({ empresa: "4", estado: "PAUSADA", page: "2" });
        const consulta = mocks.vacantes.mock.calls[0][0];
        expect(consulta.where).toEqual({ AND: [{ empresaId: 4 }, { estatus: "PAUSADA" }] });
        expect(mocks.conteo.mock.calls[0][0].where).toEqual(consulta.where);
        expect(consulta).toMatchObject({ skip: 20, take: 20, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
        expect(html).toContain("Página 2 de 3");
        expect(html).toContain("/admin/vacantes?empresa=4&amp;estado=PAUSADA&amp;page=3");
        expect(html).toContain("Quitar filtros");
    });

    it("RN-ADM-06 la búsqueda por texto llega a la lista y al total y se conserva al cambiar de página", async () => {
        mocks.conteo.mockResolvedValue(45);
        const html = await pagina({ q: "barista", page: "2" });
        const consulta = mocks.vacantes.mock.calls[0][0];
        expect(JSON.stringify(consulta.where)).toContain('"contains":"barista"');
        expect(mocks.conteo.mock.calls[0][0].where).toEqual(consulta.where);
        expect(html).toContain('value="barista"');
        expect(html).toContain("/admin/vacantes?q=barista&amp;page=3");
        expect(html).toContain("Quitar filtros");
    });

    it("RN-VAC-12 lee de la bitácora solo los motivos de las retiradas y se los pasa a la tabla", async () => {
        mocks.vacantes.mockResolvedValue([
            fila(1, { estatus: EstatusVacante.CERRADA, procesoConcluidoAt: new Date(), causaConclusion: "RETIRADA_ESCUELA" }),
            fila(2),
        ]);
        mocks.bitacora.mockResolvedValue([{ objetivoId: 1, motivo: "Oferta engañosa" }]);
        await pagina();
        expect(mocks.bitacora.mock.calls[0][0].where.objetivoId).toEqual({ in: [1] });
        const { vacantes } = mocks.tabla.mock.calls[0][0];
        expect(vacantes.map((v: { id: number; retirable: boolean; retiro: unknown }) => [v.id, v.retirable, v.retiro])).toEqual([
            [1, false, { motivo: "Oferta engañosa" }],
            [2, true, null],
        ]);
    });

    it("RN-ADM-06 el botón «Retirar» depende del permiso del admin", async () => {
        await pagina();
        expect(mocks.admin).toHaveBeenCalledWith({ where: { usuarioId: 9 }, select: { esSuperAdmin: true } });
        expect(mocks.tabla.mock.calls[0][0].puedeRetirar).toBe(true);
    });

    it("una página inválida o enorme vuelve a la primera", async () => {
        await pagina({ page: "1e400" });
        expect(mocks.vacantes.mock.calls[0][0].skip).toBe(0);
    });

    it("el filtro de empresas ofrece las que tienen vacantes", async () => {
        const html = await pagina();
        expect(mocks.empresas.mock.calls[0][0].where).toEqual({ vacantes: { some: {} } });
        expect(html).toContain("Visibles en el catálogo");
        expect(html).toContain(">Empresa Uno</option>");
        expect(html).not.toContain("Quitar filtros");
    });
});
