import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ permiso: vi.fn(), empresas: vi.fn(), conteo: vi.fn(), ediciones: vi.fn() }));
vi.mock("@/lib/auth/exigirPermisoAdmin", () => ({ exigirPermisoAdmin: mocks.permiso }));
vi.mock("@/lib/prisma", () => ({
    prisma: { empresa: { findMany: mocks.empresas, count: mocks.conteo }, bitacoraAdmin: { groupBy: mocks.ediciones } },
}));

import GestionEmpresasPage from "./page";
import { filtroPestanaEmpresas } from "@/lib/empresas/listaEmpresasAdmin";

const AHORA = new Date("2026-11-22T18:00:00Z");

function empresa(id: number, cambios: Record<string, unknown> = {}) {
    return {
        id, nombre_comercial: `Empresa ${id}`, razon_social: null, logo_url: null, nombre: "Ana", apellidoPaterno: "Paz",
        telefono_contacto: null, rfc: null, estatus_verificacion: "PENDIENTE", primeraAprobacionAt: null, updatedAt: AHORA,
        solicitudEnviadaAt: null, descripcion: null, fotos_empresa: [], estado: null, municipio: null, contactoAutorizado: false,
        usuario: { estadoCuenta: "ACTIVA" },
        ...cambios,
    };
}

async function pagina(searchParams: Record<string, string> = {}) {
    return renderToStaticMarkup(await GestionEmpresasPage({ searchParams: Promise.resolve(searchParams) }));
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(AHORA);
    mocks.empresas.mockResolvedValue([]);
    mocks.conteo.mockResolvedValue(0);
    mocks.ediciones.mockResolvedValue([]);
});

describe("lista de empresas del panel (HZ-18, RN-ADM-10)", () => {
    it("HZ-18 una pestaña desconocida no rompe la página: muestra todas", async () => {
        await pagina({ tab: "OTRA" });
        expect(mocks.empresas.mock.calls[0][0].where).toEqual({});
        vi.useRealTimers();
    });

    it("HZ-18 la pestaña «Sin enviar» lista esas empresas", async () => {
        const html = await pagina({ tab: "SIN_ENVIAR" });
        expect(mocks.empresas.mock.calls[0][0].where).toEqual(filtroPestanaEmpresas("SIN_ENVIAR"));
        expect(html).toContain("Sin enviar");
        vi.useRealTimers();
    });

    it("HZ-18 se pagina de 20 en 20 y conserva la búsqueda en los enlaces", async () => {
        mocks.conteo.mockResolvedValue(45);
        const html = await pagina({ tab: "APROBADA", q: "hotel & spa", page: "2" });
        expect(mocks.empresas.mock.calls[0][0]).toMatchObject({ skip: 20, take: 20, orderBy: [{ updatedAt: "desc" }, { id: "desc" }] });
        expect(mocks.conteo).toHaveBeenCalledWith({ where: mocks.empresas.mock.calls[0][0].where });
        expect(html).toContain("Página 2 de 3 · 45 empresas");
        expect(html).toContain('href="/admin/empresas?tab=APROBADA&amp;q=hotel+%26+spa"');
        expect(html).toContain('href="/admin/empresas?tab=APROBADA&amp;q=hotel+%26+spa&amp;page=3"');
        vi.useRealTimers();
    });

    it("RN-ADM-10 en «Pendientes» se ve la fecha de envío y los días de espera, de la más antigua a la más reciente", async () => {
        mocks.empresas.mockResolvedValue([
            empresa(1, { solicitudEnviadaAt: new Date("2026-11-19T15:00:00Z"), updatedAt: AHORA }),
            empresa(2, { solicitudEnviadaAt: null }),
        ]);
        const html = await pagina({ tab: "PENDIENTE" });
        expect(mocks.empresas.mock.calls[0][0].orderBy).toEqual([{ solicitudEnviadaAt: { sort: "asc", nulls: "first" } }, { id: "asc" }]);
        expect(html).toContain(">Enviada<");
        expect(html).toContain("Lleva 3 días");
        expect(html).not.toContain(">Fecha Act.<");
        vi.useRealTimers();
    });

    it("RN-ADM-10 en las demás pestañas sigue la última edición", async () => {
        mocks.empresas.mockResolvedValue([empresa(1, { estatus_verificacion: "APROBADA", solicitudEnviadaAt: new Date("2026-11-19T15:00:00Z") })]);
        const html = await pagina({ tab: "APROBADA" });
        expect(html).toContain(">Fecha Act.<");
        expect(html).not.toContain("Lleva");
        vi.useRealTimers();
    });
});

describe("lista de empresas: «!», desactivadas y sin «Salud» (PM, 2026-11-29)", () => {
    const completa = {
        razon_social: "Hotel Caribe SA", rfc: "HCA010101AB1", estado: "Quintana Roo", municipio: "Othón P. Blanco",
        contactoAutorizado: true, descripcion: "Hotel", logo_url: "data:image/png;base64,AAAA", fotos_empresa: ["data:image/jpeg;base64,AAAA"],
    };

    it("ya no hay columna «Salud»", async () => {
        mocks.empresas.mockResolvedValue([empresa(1)]);
        expect(await pagina()).not.toContain("Salud");
        vi.useRealTimers();
    });

    it("una aprobada a la que le falta algo lleva el «!» con lo que le falta; la completa, no", async () => {
        mocks.empresas.mockResolvedValue([
            empresa(1, { ...completa, estatus_verificacion: "APROBADA", logo_url: null, contactoAutorizado: false }),
            empresa(2, { ...completa, estatus_verificacion: "APROBADA" }),
        ]);
        const html = await pagina({ tab: "APROBADA" });

        expect(html).toContain("Le falta: Autorización del contacto, Logo de la empresa");
        expect(html.match(/Le falta:/g)).toHaveLength(2); // el title y el texto para lector de pantalla, de la primera
        vi.useRealTimers();
    });

    it("RN-ADM-05 la pestaña «Desactivadas» lista esas cuentas, y la fila dice «Desactivada»", async () => {
        mocks.empresas.mockResolvedValue([empresa(1, { ...completa, estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "DESACTIVADA" } })]);
        const html = await pagina({ tab: "DESACTIVADAS" });

        expect(mocks.empresas.mock.calls[0][0].where).toEqual({ usuario: { estadoCuenta: "DESACTIVADA" } });
        expect(html).toContain(">Desactivada<");
        expect(html).toContain(">Desactivadas<");
        vi.useRealTimers();
    });

    it("cada fila lleva a su ficha; suspender ya no está en la lista (está en «Sanciones» de la ficha)", async () => {
        mocks.empresas.mockResolvedValue([empresa(7, { ...completa, estatus_verificacion: "APROBADA" })]);
        const html = await pagina();

        expect(html).toContain('href="/admin/empresas/7"');
        expect(html).toContain("Ver ficha");
        expect(html).not.toContain("Suspender");
        vi.useRealTimers();
    });

    it("DEC-092 la que editó su perfil público en los últimos 7 días lo dice, con enlace a sus cambios", async () => {
        mocks.empresas.mockResolvedValue([empresa(7, { ...completa, estatus_verificacion: "APROBADA" }), empresa(8, { ...completa, estatus_verificacion: "APROBADA" })]);
        mocks.ediciones.mockResolvedValue([{ objetivoId: 7, _max: { createdAt: new Date("2026-11-20T18:00:00Z") } }]);
        const html = await pagina();

        expect(mocks.ediciones).toHaveBeenCalledWith(expect.objectContaining({
            by: ["objetivoId"],
            where: expect.objectContaining({
                objetivoTipo: "EMPRESA", objetivoId: { in: [7, 8] }, accion: "EMPRESA_PERFIL_PUBLICO_EDITADO",
                createdAt: { gte: new Date(AHORA.getTime() - 7 * 86_400_000) },
            }),
        }));
        expect(html).toContain("Editó su perfil hace 2 días");
        expect(html).toContain('href="/admin/empresas/7#historial-empresa"');
        expect(html.match(/Editó su perfil/g)).toHaveLength(1);
        vi.useRealTimers();
    });
});
