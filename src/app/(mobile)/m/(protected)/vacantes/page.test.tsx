// DEC-095: el catálogo de la app aplica la misma visibilidad que /vacantes, pagina de 10 en 10 y marca a las que ya se postuló.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";

const mocks = vi.hoisted(() => ({
    usuario: vi.fn(),
    contar: vi.fn(),
    vacantes: vi.fn(),
    postulaciones: vi.fn(),
    redirect: vi.fn((ruta: string) => { throw new Error(`redirect:${ruta}`); }),
}));

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { count: mocks.contar, findMany: mocks.vacantes }, postulacion: { findMany: mocks.postulaciones } } }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/components/mobile/MobileHeader", () => ({ MobileHeader: () => null }));
vi.mock("@/components/mobile/vacantes/BuscadorVacantes", () => ({ BuscadorVacantes: () => null }));
vi.mock("@/components/mobile/vacantes/FiltrosVacantesSheet", () => ({ FiltrosVacantesSheet: () => null }));

import VacantesMovilPage from "./page";

const fila = (id: number) => ({
    id, titulo: `Vacante ${id}`, descripcion: "d", modalidad: "REMOTO", tipo_contrato: "ESTADIA", horario: null, municipio: null, estado: null,
    sueldo_min: null, sueldo_max: null, habilidades_req: [], idiomas_req: [], fecha_limite: null, estatus: "ABIERTA", procesoConcluidoAt: null,
    createdAt: new Date(), empresa: { id: 2, nombre_comercial: "Acme", logo_url: null, estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "ACTIVA" } },
});

beforeEach(() => {
    vi.clearAllMocks();
    mocks.usuario.mockResolvedValue({ id: 1, estudiante: { id: 10 } });
    mocks.contar.mockResolvedValue(25);
    mocks.vacantes.mockResolvedValue([fila(7), fila(8)]);
    mocks.postulaciones.mockResolvedValue([{ vacanteId: 8 }]);
});

describe("/m/vacantes (DEC-095)", () => {
    it("RN-VAC-04 RN-GEN-05 usa la visibilidad del catálogo y pagina de 10 en 10", async () => {
        await VacantesMovilPage({ searchParams: Promise.resolve({ q: "dev", page: "2" }) });
        const consulta = mocks.vacantes.mock.calls[0][0];
        expect(consulta.where.AND[0]).toMatchObject({ estatus: "ABIERTA", empresa: EMPRESA_VISIBLE });
        expect(consulta).toMatchObject({ skip: 10, take: 10 });
        expect(mocks.contar).toHaveBeenCalledWith({ where: consulta.where });
        expect(mocks.postulaciones).toHaveBeenCalledWith({ where: { estudianteId: 10 }, select: { vacanteId: true } });
    });

    it("marca «Ya te postulaste», enlaza con el id ofuscado y muestra la página actual", async () => {
        const html = renderToStaticMarkup(await VacantesMovilPage({ searchParams: Promise.resolve({ page: "2" }) }));
        expect(html.match(/Ya te postulaste/g)).toHaveLength(1);
        expect(html).not.toMatch(/href="\/m\/vacantes\/7"/);
        expect(html).toMatch(/href="\/m\/vacantes\/[A-Z0-9]+"/);
        expect(html).toMatch(/2(<!-- -->)? de (<!-- -->)?3/);
    });

    it("sin cuenta de estudiante lleva al login de la app", async () => {
        mocks.usuario.mockResolvedValue(null);
        await expect(VacantesMovilPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("redirect:/m/login");
    });
});
