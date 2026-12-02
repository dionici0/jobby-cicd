import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";

const mocks = vi.hoisted(() => ({
    getUsuarioAutenticado: vi.fn(),
    findEstudiante: vi.fn(),
    findVacantes: vi.fn(),
}));

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.getUsuarioAutenticado }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        estudiante: { findUnique: mocks.findEstudiante },
        vacante: { findMany: mocks.findVacantes },
    },
}));

import { obtenerRecomendacionesExplicablesAction } from "./recomendaciones";
import { urlPerfilPublicoVacante } from "@/lib/vacanteUrls";

const detalle = {
    id: 41, empresaId: 7, titulo: "Barista", modalidad: "PRESENCIAL", tipo_contrato: "MEDIO_TIEMPO",
    estado: "Quintana Roo", municipio: "Bacalar", empresa: { nombre_comercial: "Café", logo_url: null },
};

describe("obtenerRecomendacionesExplicablesAction (DEC-089, opción B)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getUsuarioAutenticado.mockResolvedValue({ id: 1, estudiante: { id: 2 } });
        mocks.findEstudiante.mockResolvedValue({ habilidades: ["React", "Barismo"] });
        mocks.findVacantes.mockResolvedValue([]);
    });

    it("RN-GEN-05: solo considera vacantes abiertas de empresas aprobadas con la cuenta activa", async () => {
        const resultado = await obtenerRecomendacionesExplicablesAction();

        expect(resultado).toEqual({ success: true, recomendaciones: [] });
        const { where } = mocks.findVacantes.mock.calls[0][0];
        expect(where).toMatchObject({ estatus: "ABIERTA", empresa: EMPRESA_VISIBLE });
    });

    it("DEC-089 sin habilidades en el perfil no consulta vacantes", async () => {
        mocks.findEstudiante.mockResolvedValue({ habilidades: [] });
        expect(await obtenerRecomendacionesExplicablesAction()).toEqual({ success: true, recomendaciones: [] });
        expect(mocks.findVacantes).not.toHaveBeenCalled();
    });

    it("DEC-089 HZ-117 HZ-127 dice qué habilidades tiene y le faltan, con nombres en español y el enlace a la vacante", async () => {
        mocks.findVacantes
            .mockResolvedValueOnce([{ id: 41, habilidades_req: ["Barismo", "Latte art"], createdAt: new Date() }])
            .mockResolvedValueOnce([detalle]);

        const resultado = await obtenerRecomendacionesExplicablesAction();

        expect(resultado.recomendaciones).toEqual([expect.objectContaining({
            vacanteId: 41, enlace: urlPerfilPublicoVacante(7, 41), modalidad: "Presencial", tipoContrato: "Medio tiempo",
            habilidadesCoincidentes: ["Barismo"], habilidadesFaltantes: ["Latte art"],
        })]);
        // Los detalles solo de las elegidas
        expect(mocks.findVacantes.mock.calls[1][0].where).toEqual({ id: { in: [41] } });
    });

    it("HZ-133 no lee el logo de las empresas: el widget no lo muestra", async () => {
        mocks.findVacantes
            .mockResolvedValueOnce([{ id: 41, habilidades_req: ["Barismo"], createdAt: new Date() }])
            .mockResolvedValueOnce([detalle]);

        await obtenerRecomendacionesExplicablesAction();

        expect(mocks.findVacantes.mock.calls[1][0].select.empresa).toEqual({ select: { nombre_comercial: true } });
    });
});
