import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ permiso: vi.fn(), consulta: vi.fn(), admin: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/auth/exigirPermisoAdmin", () => ({ exigirPermisoAdmin: mocks.permiso }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/lib/prisma", () => ({
    prisma: { consultaSoporte: { findUnique: mocks.consulta }, admin: { findUnique: mocks.admin } },
}));
vi.mock("@/components/admin/AccionesConsulta", () => ({
    default: ({ atendida }: { atendida: boolean }) => <button>{atendida ? "Regresar a pendientes" : "Marcar como atendida"}</button>,
}));

import ConsultaAdminPage from "./page";

const CONSULTA = {
    id: 41, nombre: "Ana <b>López</b>", correo: "ana@gmail.com", perfil: "EMPRESA", mensaje: "Mi empresa\nfue rechazada",
    createdAt: new Date("2026-11-23T15:05:00Z"), atendidaAt: null, atendidaPorNombre: null,
};

async function pagina(id: string) {
    return renderToStaticMarkup(await ConsultaAdminPage({ params: Promise.resolve({ id }) }));
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.permiso.mockResolvedValue(70);
    mocks.admin.mockResolvedValue({ esSuperAdmin: false });
    mocks.consulta.mockResolvedValue(CONSULTA);
    mocks.notFound.mockImplementation(() => { throw new Error("NOT_FOUND"); });
});

describe("ConsultaAdminPage (RN-NOT-10)", () => {
    it("RN-NOT-10 la página de la consulta, a la que llevan el aviso y el correo, la muestra con sus acciones", async () => {
        const html = await pagina("41");
        expect(mocks.permiso).toHaveBeenCalledWith("admin.consultas.ver");
        expect(mocks.consulta).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 41 } }));
        // React escapa lo que escribió la persona
        expect(html).toContain("Ana &lt;b&gt;López&lt;/b&gt;");
        expect(html).toContain("Reclutador de una empresa");
        expect(html).toContain("Marcar como atendida");
        expect(html).toContain("Volver a la bandeja");
        expect(html).toContain('<h1 class="sr-only">Consulta de Ana &lt;b&gt;López&lt;/b&gt;</h1>');
        expect(html).toContain('href="/admin/consultas"');
        // Aquí el nombre no es enlace a sí misma
        expect(html).not.toContain('href="/admin/consultas/41"');
    });

    it("RN-NOT-10 si ya está atendida, «Volver» lleva a «Atendidas»", async () => {
        mocks.consulta.mockResolvedValue({ ...CONSULTA, atendidaAt: new Date("2026-11-23T20:00:00Z"), atendidaPorNombre: "Beto Ruiz" });
        const html = await pagina("41");
        expect(html).toContain('href="/admin/consultas?estado=atendidas"');
        expect(html).toContain("Atendida por Beto Ruiz");
    });

    it("una consulta que no existe o un id que no es número da 404", async () => {
        mocks.consulta.mockResolvedValue(null);
        await expect(pagina("41")).rejects.toThrow("NOT_FOUND");
        await expect(pagina("abc")).rejects.toThrow("NOT_FOUND");
        await expect(pagina("1e3")).rejects.toThrow("NOT_FOUND");
        // No cabe en la columna: 404, no un error de la base (revisión)
        await expect(pagina("2147483648")).rejects.toThrow("NOT_FOUND");
        await expect(pagina("99999999999")).rejects.toThrow("NOT_FOUND");
        expect(mocks.consulta).toHaveBeenCalledTimes(1);
    });
});
