import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusEmpresa, EstatusVacante, RolUsuario } from "@prisma/client";

const mocks = vi.hoisted(() => ({
    usuario: vi.fn(),
    vacantes: vi.fn(),
    conteo: vi.fn(),
    after: vi.fn(),
    cliente: vi.fn(),
    bitacora: vi.fn(),
}));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/prisma", () => ({
    prisma: { vacante: { findMany: mocks.vacantes, count: mocks.conteo }, bitacoraAdmin: { findMany: mocks.bitacora } },
}));
vi.mock("next/navigation", () => ({
    redirect: (ruta: string): never => {
        throw new Error(`REDIRECT:${ruta}`);
    },
}));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/components/empresa/VacantesClient", () => ({ default: mocks.cliente }));
vi.mock("@/lib/habilidadesUsadas", () => ({ obtenerOpcionesDeSugerencia: async () => ["React", "Contabilidad fiscal"] }));

import VacantesPage from "./page";

const cuenta = {
    id: 7, rol: RolUsuario.EMPRESA,
    empresa: { id: 4, usuarioId: 7, estatus_verificacion: EstatusEmpresa.APROBADA, primeraAprobacionAt: null },
};

beforeEach(() => {
    vi.resetAllMocks();
    mocks.usuario.mockResolvedValue(cuenta);
    mocks.vacantes.mockResolvedValue([]);
    mocks.conteo.mockResolvedValue(0);
    mocks.cliente.mockReturnValue(null);
});

async function htmlPagina(tab?: string) {
    return renderToStaticMarkup(
        await VacantesPage({ searchParams: Promise.resolve(tab ? { tab } : {}) }),
    );
}

describe("VacantesPage", () => {
    it("redirige sin empresa autenticada antes de leer", async () => {
        mocks.usuario.mockResolvedValue(null);
        await expect(htmlPagina()).rejects.toThrow("REDIRECT:/login?tipo=empresa");
        expect(mocks.vacantes).not.toHaveBeenCalled();
    });

    it("filtra activas por defecto con select minimo", async () => {
        await htmlPagina();
        expect(mocks.vacantes).toHaveBeenCalledWith({
            where: { empresaId: 4, estatus: { in: [EstatusVacante.ABIERTA, EstatusVacante.PAUSADA] } },
            select: expect.objectContaining({ id: true, _count: expect.anything() }),
            orderBy: { createdAt: "desc" },
        });
        expect(mocks.cliente.mock.calls[0][0]).toMatchObject({
            totalVacantes: 0, filtroTab: "activas", aviso: null,
            permisos: expect.objectContaining({ gestionarVacantes: true, verCandidatos: true, cerrarVacante: true }),
        });
    });

    it.each(["vencidas", "cerradas"] as const)("filtra %s por searchParams", async (tab) => {
        await htmlPagina(tab);
        const esperado = tab === "vencidas" ? EstatusVacante.VENCIDA : EstatusVacante.CERRADA;
        expect(mocks.vacantes).toHaveBeenCalledWith({
            where: { empresaId: 4, estatus: esperado },
            select: expect.anything(),
            orderBy: { createdAt: "desc" },
        });
        expect(mocks.cliente.mock.calls[0][0].filtroTab).toBe(tab);
    });

    it("RN-VAC-12 una vacante que retiró la escuela llega con su motivo; las demás, sin retiro", async () => {
        // Sin aprobar no se revisa si se pueden eliminar: la prueba solo mira el retiro
        mocks.usuario.mockResolvedValue({ ...cuenta, empresa: { ...cuenta.empresa, estatus_verificacion: EstatusEmpresa.SUSPENDIDA } });
        const base = { estatus: EstatusVacante.CERRADA, createdAt: new Date(), procesoConcluidoAt: new Date(), _count: { postulaciones: 0 } };
        mocks.vacantes.mockResolvedValue([
            { ...base, id: 1, causaConclusion: "RETIRADA_ESCUELA" },
            { ...base, id: 2, causaConclusion: "CANCELADA_EMPRESA" },
        ]);
        mocks.bitacora.mockResolvedValue([{ objetivoId: 1, motivo: "Pedía un pago a los candidatos" }]);
        await htmlPagina("cerradas");
        expect(mocks.bitacora.mock.calls[0][0].where).toMatchObject({ objetivoTipo: "VACANTE", objetivoId: { in: [1] } });
        const retiros = mocks.cliente.mock.calls[0][0].vacantes.map((v: { id: number; retiro: unknown }) => [v.id, v.retiro]);
        expect(retiros).toEqual(expect.arrayContaining([[1, { motivo: "Pedía un pago a los candidatos" }], [2, null]]));
    });

    it("ignora un tab invalido y programa la sincronizacion fuera del render", async () => {
        await htmlPagina("inexistente");
        expect(mocks.cliente.mock.calls[0][0].filtroTab).toBe("activas");
        expect(mocks.after).toHaveBeenCalledTimes(1);
    });
});
