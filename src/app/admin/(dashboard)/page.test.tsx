import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ empresas: vi.fn(), vacantes: vi.fn(), consultas: vi.fn(), admin: vi.fn(), exigir: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        empresa: { count: mocks.empresas }, vacante: { count: mocks.vacantes }, consultaSoporte: { count: mocks.consultas },
        admin: { findUnique: mocks.admin },
    },
}));
vi.mock("@/lib/auth/exigirPermisoAdmin", () => ({ exigirPermisoAdmin: mocks.exigir }));

import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { filtroPestanaEmpresas } from "@/lib/empresas/listaEmpresasAdmin";
import AdminDashboardPage from "./page";

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T18:00:00Z"));
    mocks.empresas.mockResolvedValue(0);
    mocks.vacantes.mockResolvedValue(7);
    mocks.consultas.mockResolvedValue(0);
    mocks.exigir.mockResolvedValue(70);
    mocks.admin.mockResolvedValue({ esSuperAdmin: false });
});

describe("AdminDashboardPage (RN-ADM-06)", () => {
    it("RN-ADM-06 «Vacantes Activas» cuenta lo mismo que el catálogo y lleva a la lista con ese filtro (DEC-046)", async () => {
        const html = renderToStaticMarkup(await AdminDashboardPage());
        expect(mocks.vacantes).toHaveBeenCalledWith({ where: filtroVacanteVisibleParaEstudiantes(new Date()) });
        expect(html).toContain('href="/admin/vacantes?estado=CATALOGO"');
        expect(html).not.toContain('href="#"');
        vi.useRealTimers();
    });

    it("HZ-54 «Cuentas Suspendidas» ya no dice «Penalizadas sin acceso»: entran, pero no ven candidatos", async () => {
        const html = renderToStaticMarkup(await AdminDashboardPage());
        expect(html).not.toContain("Penalizadas sin acceso");
        expect(html).toContain("Sin candidatos y con vacantes pausadas");
        vi.useRealTimers();
    });

    it("RN-ADM-02 «Configurar sistema» solo aparece para el superadmin (DEC-048)", async () => {
        expect(renderToStaticMarkup(await AdminDashboardPage())).not.toContain("Configurar sistema");
        expect(mocks.exigir).toHaveBeenCalledWith("admin.dashboard");

        mocks.admin.mockResolvedValue({ esSuperAdmin: true });
        const html = renderToStaticMarkup(await AdminDashboardPage());
        expect(html).toContain("Configurar sistema");
        expect(html).toContain('href="/admin/configuracion"');
        vi.useRealTimers();
    });

    it("HZ-18 hay tarjeta para las empresas que no envían su solicitud y lleva a su pestaña", async () => {
        mocks.empresas.mockImplementation(async ({ where }: { where: { estatus_verificacion: string } }) =>
            (where.estatus_verificacion === "SIN_ENVIAR" ? 4 : 0));
        const html = renderToStaticMarkup(await AdminDashboardPage());
        expect(mocks.empresas).toHaveBeenCalledWith({ where: filtroPestanaEmpresas("SIN_ENVIAR") });
        expect(html).toContain("Sin Enviar");
        expect(html).toContain('href="/admin/empresas?tab=SIN_ENVIAR"');
        vi.useRealTimers();
    });

    it("RN-ADM-05 cada tarjeta cuenta lo mismo que su pestaña: «Empresas Activas» ya no cuenta a las desactivadas", async () => {
        mocks.empresas.mockImplementation(async ({ where }: { where: object }) =>
            (JSON.stringify(where) === JSON.stringify(filtroPestanaEmpresas("DESACTIVADAS")) ? 2 : 0));
        const html = renderToStaticMarkup(await AdminDashboardPage());

        expect(mocks.empresas).toHaveBeenCalledWith({ where: filtroPestanaEmpresas("APROBADA") });
        expect(filtroPestanaEmpresas("APROBADA")).toMatchObject({ usuario: { estadoCuenta: { not: "DESACTIVADA" } } });
        expect(html).toContain('href="/admin/empresas?tab=DESACTIVADAS"');
        // Cada tarjeta muestra su número: 2 desactivadas y ninguna activa
        const numeroDe = (titulo: string) => html.match(new RegExp(`${titulo}</p><h3[^>]*>(\\d+)</h3>`))?.[1];
        expect(numeroDe("Cuentas Desactivadas")).toBe("2");
        expect(numeroDe("Empresas Activas")).toBe("0");
        vi.useRealTimers();
    });

    it("RN-NOT-10 «Consultas Pendientes» cuenta las que nadie ha atendido y lleva a la bandeja (DEC-056)", async () => {
        mocks.consultas.mockResolvedValue(3);
        const html = renderToStaticMarkup(await AdminDashboardPage());
        expect(mocks.consultas).toHaveBeenCalledWith({ where: { atendidaAt: null } });
        expect(html).toContain("Consultas Pendientes");
        expect(html).toContain('href="/admin/consultas"');
        vi.useRealTimers();
    });
});
