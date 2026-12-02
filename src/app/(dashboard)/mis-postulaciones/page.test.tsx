import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AutorMensaje, EstadoCuenta, EstatusEmpresa } from "@prisma/client";

const mocks = vi.hoisted(() => ({
    session: vi.fn(), usuario: vi.fn(), postulaciones: vi.fn(), conteo: vi.fn(), total: vi.fn(), tarjeta: vi.fn(),
}));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        user: { findUnique: mocks.usuario },
        postulacion: { findMany: mocks.postulaciones, groupBy: mocks.conteo, count: mocks.total },
    },
}));
vi.mock("next/navigation", () => ({
    redirect: (ruta: string): never => { throw new Error(`REDIRECT:${ruta}`); },
}));
vi.mock("@/lib/utils/hash", () => ({ encodeId: (id: number) => `hash-${id}` }));
vi.mock("./PostulacionCard", () => ({ default: mocks.tarjeta }));

import MisPostulacionesPage from "./page";

const DIA = 24 * 60 * 60 * 1000;

function postulacion(id: number, empresa: { estatus_verificacion: EstatusEmpresa; estadoCuenta: EstadoCuenta }, extra: Record<string, unknown> = {}) {
    const fecha = new Date();
    return {
        id, estatus: "ACEPTADA", createdAt: fecha, editableHasta: fecha, motivoResolucion: null, vacanteId: 3,
        cvArchivoId: null, perfil_snapshot: null, solicitudesContacto: [], eventos: [],
        vacante: {
            id: 3, empresaId: 4, titulo: "Practicas", estatus: "CERRADA",
            empresa: {
                id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png",
                estatus_verificacion: empresa.estatus_verificacion, usuario: { estadoCuenta: empresa.estadoCuenta },
            },
        },
        ...extra,
    };
}

const aprobada = { estatus_verificacion: EstatusEmpresa.APROBADA, estadoCuenta: EstadoCuenta.ACTIVA };

async function pagina(searchParams: { cursor?: string; filtro?: string } = {}) {
    return renderToStaticMarkup(await MisPostulacionesPage({ searchParams }));
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ userId: 9 });
    mocks.usuario.mockResolvedValue({ estudiante: { id: 42 } });
    mocks.conteo.mockResolvedValue([]);
    mocks.total.mockResolvedValue(0);
    mocks.postulaciones.mockResolvedValue([]);
    mocks.tarjeta.mockReturnValue(null);
});

describe("MisPostulacionesPage: lo que llega al navegador (RN-POS-12, RN-POS-05)", () => {
    it("RN-POS-12 la consulta no lee notas internas ni la copia de la vacante; de la empresa, solo lo que se muestra", async () => {
        await pagina();
        const { select } = mocks.postulaciones.mock.calls[0][0];
        expect(select.vacante.select.empresa).toEqual({
            select: {
                id: true, nombre_comercial: true, logo_url: true,
                estatus_verificacion: true, usuario: { select: { estadoCuenta: true } },
            },
        });
        // RN-GEN-05: la copia de la vacante trae el nombre real de la empresa
        expect(select).not.toHaveProperty("vacante_snapshot");
        // Del historial, solo el último mensaje de la empresa o de Joby, sin la nota interna
        expect(select.eventos.select).toEqual({ mensajePublico: true, autorMensaje: true });
        expect(select.eventos.take).toBe(1);
        expect(select.eventos.where).toEqual({
            autorMensaje: { in: [AutorMensaje.EMPRESA, AutorMensaje.JOBY] }, tipo: { not: "VISTA" }, mensajePublico: { not: null },
        });
    });

    it("RN-POS-12 RN-POS-05 la tarjeta no recibe notas, RFC, el CV ni la copia completa del perfil", async () => {
        mocks.postulaciones.mockResolvedValue([postulacion(1, aprobada, {
            cvArchivoId: 55,
            perfil_snapshot: { bio: "Mi bio", habilidades: ["React"], idiomas: ["Inglés"] },
            eventos: [{ mensajePublico: "Te esperamos el lunes", autorMensaje: AutorMensaje.EMPRESA }],
        })]);
        await pagina();
        const enviada = mocks.tarjeta.mock.calls[0][0].postulacion;
        const texto = JSON.stringify(enviada);
        for (const campo of ["notaInterna", "rfc", "razon_social", "perfil_snapshot", "cvArchivoId", "estatus_verificacion", "data:application/pdf"]) {
            expect(texto).not.toContain(campo);
        }
        expect(enviada.envio).toEqual({ bio: "Mi bio", habilidades: ["React"], idiomas: ["Inglés"], urlCV: "/api/cv/postulacion/hash-1" });
        expect(enviada.mensaje).toEqual({ texto: "Te esperamos el lunes", etiqueta: "Mensaje de la empresa", deJoby: false });
    });
});

describe("MisPostulacionesPage: pestañas y conteos (RN-POS-14)", () => {
    it("RN-POS-14 «Todas» filtra en la consulta las terminadas hace más de 30 días, y su conteo usa el mismo filtro", async () => {
        mocks.total.mockResolvedValue(3);
        mocks.conteo.mockResolvedValue([
            { estatus: "ENVIADA", _count: { _all: 2 } }, { estatus: "RECHAZADA", _count: { _all: 4 } },
        ]);
        const html = await pagina();
        const { where } = mocks.postulaciones.mock.calls[0][0];
        expect(where.estudianteId).toBe(42);
        expect(where.OR).toHaveLength(4);
        expect(mocks.total.mock.calls[0][0].where).toEqual(where);
        // «Todas» muestra 3 (lo que se ve), «No seleccionadas» cuenta todas las suyas
        expect(html).toMatch(/Todas<span[^>]*>3</);
        expect(html).toMatch(/No seleccionadas<span[^>]*>4</);
    });

    it("RN-POS-14 si todo terminó hace más de 30 días, «Todas» lo explica; el encabezado cuenta todas", async () => {
        mocks.total.mockResolvedValue(0);
        mocks.conteo.mockResolvedValue([{ estatus: "RECHAZADA", _count: { _all: 2 } }]);
        const html = await pagina();
        expect(html).toContain("No tienes postulaciones recientes");
        expect(html).toContain("Las que terminaron hace más de 30 días siguen en «No seleccionadas» y «Canceladas».");
        expect(html).not.toContain("Aún no has postulado");
        expect(html).toMatch(/Gestiona tus <span[^>]*>2<\/span>/);
    });

    it("RN-POS-14 en «No seleccionadas» se ven también las de hace más de 30 días: solo filtra por estatus", async () => {
        await pagina({ filtro: "RECHAZADA" });
        expect(mocks.postulaciones.mock.calls[0][0].where).toEqual({ estudianteId: 42, estatus: { in: ["RECHAZADA"] } });
    });

    it("RN-POS-14 «Cargar más» sigue desde la última tarjeta de la página, con el mismo filtro", async () => {
        const pagina1 = Array.from({ length: 21 }, (_, i) => postulacion(100 - i, aprobada, { createdAt: new Date(Date.now() - i * DIA) }));
        mocks.postulaciones.mockResolvedValue(pagina1);
        const html = await pagina({ filtro: "CANCELADA" });
        expect(mocks.tarjeta).toHaveBeenCalledTimes(20);
        expect(html).toContain("/mis-postulaciones?filtro=CANCELADA&amp;cursor=81");

        mocks.tarjeta.mockClear();
        await pagina({ filtro: "CANCELADA", cursor: "81" });
        const consulta = mocks.postulaciones.mock.calls[1][0];
        expect(consulta).toMatchObject({ cursor: { id: 81 }, take: 21, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
        // Sin `skip: 1`: si la tarjeta del cursor ya no cumple el filtro, no se salta la siguiente (revisión de KAN-42)
        expect(consulta).not.toHaveProperty("skip");
        expect(consulta.where).toEqual({ AND: [{ estudianteId: 42, estatus: { in: ["CANCELADA"] } }, { id: { not: 81 } }] });
    });
});

describe("MisPostulacionesPage (RN-GEN-05)", () => {
    it("RN-GEN-05 una empresa desactivada o suspendida aparece como Usuario no disponible, sin logo", async () => {
        mocks.postulaciones.mockResolvedValue([
            postulacion(1, { estatus_verificacion: EstatusEmpresa.APROBADA, estadoCuenta: EstadoCuenta.DESACTIVADA }),
            postulacion(2, { estatus_verificacion: EstatusEmpresa.SUSPENDIDA, estadoCuenta: EstadoCuenta.ACTIVA }),
            postulacion(3, aprobada),
        ]);

        await pagina();

        const empresas = mocks.tarjeta.mock.calls.map(([props]) => [props.postulacion.id, props.postulacion.vacante.empresa]);
        expect(empresas).toEqual([
            [1, { id: 4, nombre_comercial: "Usuario no disponible", logo_url: null, disponible: false }],
            [2, { id: 4, nombre_comercial: "Usuario no disponible", logo_url: null, disponible: false }],
            [3, { id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png", disponible: true }],
        ]);
        expect(mocks.tarjeta.mock.calls[0][0].postulacion).toMatchObject({ estatus: "ACEPTADA", vacante: { titulo: "Practicas" } });
    });

    it("RN-GEN-05 la invitación de chat de una empresa que ya no se muestra no se anuncia", async () => {
        const invitacion = { id: 70 };
        mocks.postulaciones.mockResolvedValue([
            postulacion(1, { estatus_verificacion: EstatusEmpresa.SUSPENDIDA, estadoCuenta: EstadoCuenta.ACTIVA }, { solicitudesContacto: [invitacion] }),
            postulacion(2, aprobada, { solicitudesContacto: [invitacion] }),
        ]);

        await pagina();

        const invitaciones = mocks.tarjeta.mock.calls.map(([props]) => [props.postulacion.id, props.postulacion.tieneInvitacionChat]);
        expect(invitaciones).toEqual([[1, false], [2, true]]);
    });
});
