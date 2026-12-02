import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstadoCuenta, EstatusEmpresa } from "@prisma/client";

const mocks = vi.hoisted(() => ({ session: vi.fn(), usuario: vi.fn(), postulacion: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({
    prisma: { user: { findUnique: mocks.usuario }, postulacion: { findUnique: mocks.postulacion } },
}));
vi.mock("@/actions/postulaciones", () => ({ cancelarPostulacionAction: vi.fn() }));

import { GET } from "./route";
import { AVISO_EMPRESA_EN_CORRECCIONES, AVISO_EMPRESA_SUSPENDIDA } from "@/lib/empresas/permisosEmpresa";

function postulacion(estadoCuenta: EstadoCuenta, estatus_verificacion: EstatusEmpresa = EstatusEmpresa.APROBADA, estatus = "ACEPTADA") {
    return {
        id: 10, estudianteId: 42, estatus, editableHasta: new Date("2026-10-01T12:05:00Z"),
        canceladaAt: null, resueltaAt: null, createdAt: new Date("2026-10-01T12:00:00Z"),
        vacante: {
            id: 3, titulo: "Practicas", descripcion: "Desc",
            empresa: { id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png", estatus_verificacion, usuario: { estadoCuenta } },
        },
    };
}

async function detalle() {
    const respuesta = await GET(new Request("http://localhost/api/v1/postulaciones/10"), { params: Promise.resolve({ id: "10" }) });
    return { status: respuesta.status, cuerpo: await respuesta.json() };
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ userId: 9 });
    mocks.usuario.mockResolvedValue({ rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", estudiante: { id: 42 } });
});

describe("GET /api/v1/postulaciones/[id] (RN-GEN-05)", () => {
    it.each([
        { caso: "desactivada", estado: EstadoCuenta.DESACTIVADA, estatus: EstatusEmpresa.APROBADA },
        { caso: "rechazada", estado: EstadoCuenta.ACTIVA, estatus: EstatusEmpresa.RECHAZADA },
    ])("RN-GEN-05 la app recibe a una empresa $caso como Usuario no disponible, sin logo", async ({ estado, estatus }) => {
        mocks.postulacion.mockResolvedValue(postulacion(estado, estatus));
        const { status, cuerpo } = await detalle();
        expect(status).toBe(200);
        expect(cuerpo.data.vacante).toEqual({
            id: 3, titulo: "Practicas", descripcion: "Desc",
            empresa: { id: 4, nombre_comercial: "Usuario no disponible", logo_url: null, disponible: false },
        });
        expect(cuerpo.data.estatus).toBe("ACEPTADA");
    });

    it("RN-EMP-17 el detalle trae el mismo aviso neutro que la web, sin el motivo del admin (DEC-064)", async () => {
        const conMotivo = (estatus: EstatusEmpresa, estatusPostulacion: string) => {
            const fila = postulacion(EstadoCuenta.ACTIVA, estatus, estatusPostulacion);
            return { ...fila, vacante: { ...fila.vacante, empresa: { ...fila.vacante.empresa, motivo_rechazo: "Reporte de fraude" } } };
        };
        mocks.postulacion.mockResolvedValue(conMotivo(EstatusEmpresa.SUSPENDIDA, "EN_REVISION"));
        let { cuerpo } = await detalle();
        expect(cuerpo.data.avisoEmpresa).toBe(AVISO_EMPRESA_SUSPENDIDA);
        expect(JSON.stringify(cuerpo)).not.toContain("Reporte de fraude");

        mocks.postulacion.mockResolvedValue(conMotivo(EstatusEmpresa.REQUIERE_CAMBIOS, "VISTA"));
        ({ cuerpo } = await detalle());
        expect(cuerpo.data.avisoEmpresa).toBe(AVISO_EMPRESA_EN_CORRECCIONES);

        mocks.postulacion.mockResolvedValue(conMotivo(EstatusEmpresa.SUSPENDIDA, "RECHAZADA"));
        ({ cuerpo } = await detalle());
        expect(cuerpo.data.avisoEmpresa).toBeNull();
    });

    it("RN-GEN-05 conserva el nombre y logo de una empresa que se muestra", async () => {
        mocks.postulacion.mockResolvedValue(postulacion(EstadoCuenta.ACTIVA));
        const { cuerpo } = await detalle();
        expect(mocks.postulacion.mock.calls[0][0].include.vacante.select.empresa.select).toMatchObject({
            usuario: { select: { estadoCuenta: true } },
        });
        expect(cuerpo.data.vacante.empresa).toEqual({ id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png", disponible: true });
    });
});
