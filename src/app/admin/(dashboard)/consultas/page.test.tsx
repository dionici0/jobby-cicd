import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ permiso: vi.fn(), conteo: vi.fn(), consultas: vi.fn(), admin: vi.fn() }));
vi.mock("@/lib/auth/exigirPermisoAdmin", () => ({ exigirPermisoAdmin: mocks.permiso }));
vi.mock("@/lib/prisma", () => ({
    prisma: { consultaSoporte: { count: mocks.conteo, findMany: mocks.consultas }, admin: { findUnique: mocks.admin } },
}));
vi.mock("@/components/admin/AccionesConsulta", () => ({
    default: ({ consultaId, atendida }: { consultaId: number; atendida: boolean }) =>
        <button data-consulta={consultaId}>{atendida ? "Regresar a pendientes" : "Marcar como atendida"}</button>,
}));

import ConsultasAdminPage from "./page";

function consulta(id: number, cambios: Record<string, unknown> = {}) {
    return {
        id, nombre: `Persona ${id}`, correo: `persona${id}@gmail.com`, perfil: "ESTUDIANTE", mensaje: `Duda número ${id}`,
        createdAt: new Date("2026-11-23T15:05:00Z"), atendidaAt: null, atendidaPorNombre: null, ...cambios,
    };
}

async function pagina(searchParams: Record<string, string> = {}) {
    return renderToStaticMarkup(await ConsultasAdminPage({ searchParams: Promise.resolve(searchParams) }));
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.permiso.mockResolvedValue(70);
    mocks.admin.mockResolvedValue({ esSuperAdmin: false });
    mocks.conteo.mockImplementation(async ({ where }: { where: { atendidaAt: unknown } }) => (where.atendidaAt === null ? 2 : 5));
    mocks.consultas.mockResolvedValue([consulta(1), consulta(2)]);
});

describe("ConsultasAdminPage (RN-NOT-10)", () => {
    it("RN-NOT-10 abre en «Pendientes», de la más antigua a la más reciente, con el número de cada pestaña", async () => {
        const html = await pagina();
        expect(mocks.permiso).toHaveBeenCalledWith("admin.consultas.ver");
        expect(mocks.consultas).toHaveBeenCalledWith(expect.objectContaining({
            where: { atendidaAt: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: 0, take: 20,
        }));
        expect(html).toContain("Pendientes (2)");
        expect(html).toContain("Atendidas (5)");
        expect(html).toContain('aria-current="page"');
    });

    it("RN-NOT-10 cada consulta muestra quién escribió, su perfil, la fecha de Chetumal, el mensaje y «Responder por correo»", async () => {
        const html = await pagina();
        expect(html).toContain("Persona 1");
        expect(html).toContain("persona1@gmail.com");
        expect(html).toContain("Estudiante o egresado");
        expect(html).toContain("Duda número 1");
        // 15:05 UTC son las 10:05 en Chetumal
        expect(html).toContain("Recibida el 23 nov 2026, 10:05");
        expect(html).toContain('href="mailto:persona1@gmail.com?subject=Tu%20consulta%20en%20Joby"');
        expect(html).toContain('href="/admin/consultas/1"');
        expect(html).toContain("Marcar como atendida");
    });

    it("RN-NOT-10 «Atendidas» es el archivo: dice quién la atendió y cuándo, y se puede regresar (PM, 2026-11-23)", async () => {
        mocks.consultas.mockResolvedValue([consulta(3, { atendidaAt: new Date("2026-11-23T20:30:00Z"), atendidaPorNombre: "Laura Pérez" })]);
        const html = await pagina({ estado: "atendidas" });
        expect(mocks.consultas).toHaveBeenCalledWith(expect.objectContaining({
            where: { atendidaAt: { not: null } }, orderBy: [{ atendidaAt: "desc" }, { id: "desc" }],
        }));
        expect(html).toContain("Atendida por Laura Pérez el 23 nov 2026, 15:30");
        expect(html).toContain("Regresar a pendientes");
    });

    it("RN-NOT-10 sin consultas lo dice", async () => {
        mocks.conteo.mockResolvedValue(0);
        mocks.consultas.mockResolvedValue([]);
        expect(await pagina()).toContain("No hay consultas pendientes.");
        expect(await pagina({ estado: "atendidas" })).toContain("Todavía no hay consultas atendidas.");
    });

    it("pagina de 20 en 20 y una página que ya no existe muestra la última", async () => {
        mocks.conteo.mockResolvedValue(45);
        let html = await pagina({ page: "2" });
        expect(mocks.consultas).toHaveBeenLastCalledWith(expect.objectContaining({ skip: 20, take: 20 }));
        expect(html).toContain("Página 2 de 3");
        expect(html).toContain('href="/admin/consultas"');
        expect(html).toContain('href="/admin/consultas?page=3"');

        html = await pagina({ estado: "atendidas", page: "9" });
        expect(mocks.consultas).toHaveBeenLastCalledWith(expect.objectContaining({ skip: 40 }));
        expect(html).toContain("Página 3 de 3");
        expect(html).toContain('href="/admin/consultas?estado=atendidas&amp;page=2"');
    });
});
