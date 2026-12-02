import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    usuario: vi.fn(),
    perfil: vi.fn(),
    experiencia: vi.fn(),
    publicacionPrevia: vi.fn(),
    crear: vi.fn(),
}));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/actions/comunidad/helpers", () => ({ obtenerOCrearPerfilComunidad: mocks.perfil }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        experienciaEstudiante: { findUnique: mocks.experiencia, update: vi.fn() },
        publicacion: { findFirst: mocks.publicacionPrevia, create: mocks.crear, update: vi.fn() },
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { publicarTarjetaLogroAction } from "./publicacion";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

function experiencia(empresa: unknown) {
    return {
        id: 3, estudianteId: 42, puestoFuncion: "Practicante", empresa, empresaNombreExterno: null,
        fechaInicio: new Date("2026-01-01"), fechaFin: new Date("2026-04-30"), esActual: false,
        comentarioEmpresa: null, aportacionLogro: null,
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.usuario.mockResolvedValue({ id: 9, estudiante: { id: 42 } });
    mocks.perfil.mockResolvedValue({ perfil: { id: 5, presenciaSocialActiva: true } });
    mocks.publicacionPrevia.mockResolvedValue(null);
    mocks.crear.mockResolvedValue({ id: 70 });
});

describe("publicarTarjetaLogroAction (RN-GEN-05)", () => {
    it.each([
        ["con la cuenta desactivada", { estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "DESACTIVADA" } }],
        ["suspendida", { estatus_verificacion: "SUSPENDIDA", usuario: { estadoCuenta: "ACTIVA" } }],
    ])("RN-GEN-05 no publica un logro que nombra a una empresa %s", async (_caso, visibilidad) => {
        mocks.experiencia.mockResolvedValue(experiencia({ nombre_comercial: "Acme", ...visibilidad }));

        expect(await publicarTarjetaLogroAction({ experienciaId: 3 }))
            .toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(mocks.crear).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 con una empresa que se muestra, el logro se publica con su nombre", async () => {
        mocks.experiencia.mockResolvedValue(experiencia({
            nombre_comercial: "Acme", estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "ACTIVA" },
        }));

        const resultado = await publicarTarjetaLogroAction({ experienciaId: 3 });

        expect(resultado).toMatchObject({ success: true });
        expect(mocks.crear.mock.calls[0][0].data.contenido).toContain("Acme");
    });
});
