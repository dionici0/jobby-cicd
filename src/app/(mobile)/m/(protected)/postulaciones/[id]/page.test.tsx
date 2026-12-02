// DEC-095: el detalle de una postulación en la app. Solo la del propio estudiante; lo demás, «no encontrado».
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AutorMensaje, EstadoCuenta, EstatusEmpresa, EstatusPostulacion } from "@prisma/client";
import { encodeId } from "@/lib/hash";
import { AVISO_EMPRESA_SUSPENDIDA } from "@/lib/empresas/permisosEmpresa";

const mocks = vi.hoisted(() => ({
    usuario: vi.fn(),
    buscar: vi.fn(),
    notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }),
}));

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/prisma", () => ({ prisma: { postulacion: { findFirst: mocks.buscar } } }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound, redirect: vi.fn(() => { throw new Error("REDIRECT"); }) }));
vi.mock("@/components/mobile/MobileHeader", () => ({ MobileHeader: () => null }));
vi.mock("@/components/mobile/postulaciones/GraciaPostulacion", () => ({ GraciaPostulacion: () => <div>GRACIA</div> }));

import PostulacionMovilPage from "./page";

const AHORA = new Date("2026-12-01T15:00:00.000Z");
const leida = (extra: object = {}) => ({
    id: 33, estatus: EstatusPostulacion.EN_REVISION, createdAt: AHORA, editableHasta: AHORA, motivoResolucion: null, vacanteId: 7,
    cvArchivoId: 5, perfil_snapshot: { bio: "b", habilidades: [], idiomas: [] },
    vacante: {
        id: 7, empresaId: 2, titulo: "Barista", estatus: "ABIERTA", descripcion: "d", tipo_contrato: "MEDIO_TIEMPO", modalidad: "PRESENCIAL",
        horario: null, estado: null, municipio: null, sueldo_min: null, sueldo_max: null, habilidades_req: [], idiomas_req: [], createdAt: AHORA,
        empresa: { id: 2, nombre_comercial: "Café Bacalar", logo_url: null, estatus_verificacion: EstatusEmpresa.APROBADA, usuario: { estadoCuenta: EstadoCuenta.ACTIVA } },
    },
    solicitudesContacto: [], eventos: [{ mensajePublico: "Te llamamos el lunes", autorMensaje: AutorMensaje.EMPRESA }],
    ...extra,
});
const pagina = async (id = encodeId(33)) => renderToStaticMarkup(await PostulacionMovilPage({ params: Promise.resolve({ id }) }));

beforeEach(() => {
    vi.clearAllMocks();
    mocks.usuario.mockResolvedValue({ id: 1, estudiante: { id: 10 } });
    mocks.buscar.mockResolvedValue(leida());
});

describe("/m/postulaciones/[id] (DEC-095)", () => {
    it("solo busca entre las postulaciones del estudiante; una ajena o inexistente da «no encontrado»", async () => {
        mocks.buscar.mockResolvedValue(null);
        await expect(pagina()).rejects.toThrow("NOT_FOUND");
        expect(mocks.buscar.mock.calls[0][0].where).toEqual({ id: 33, estudianteId: 10 });
    });

    it("HZ-67 RN-POS-05 muestra el estatus, el mensaje de la empresa, el CV enviado y el enlace a la vacante", async () => {
        const html = await pagina();
        expect(html).toContain("En Revisión");
        expect(html).toContain("Te llamamos el lunes");
        expect(html).toContain(`href="/api/cv/postulacion/`);
        expect(html).toContain(`href="/m/vacantes/${encodeId(7)}"`);
        expect(html).toContain("GRACIA");
    });

    it("RN-EMP-17 RN-GEN-05 con la empresa suspendida, el aviso neutro; desactivada, «Usuario no disponible» y sin enlace a la vacante", async () => {
        const base = leida();
        mocks.buscar.mockResolvedValue(leida({ vacante: { ...base.vacante, empresa: { ...base.vacante.empresa, estatus_verificacion: EstatusEmpresa.SUSPENDIDA } } }));
        expect(await pagina()).toContain(AVISO_EMPRESA_SUSPENDIDA);

        mocks.buscar.mockResolvedValue(leida({ vacante: { ...base.vacante, empresa: { ...base.vacante.empresa, usuario: { estadoCuenta: EstadoCuenta.DESACTIVADA } } } }));
        const html = await pagina();
        expect(html).toContain("Usuario no disponible");
        expect(html).not.toContain("/m/vacantes/");
    });
});
