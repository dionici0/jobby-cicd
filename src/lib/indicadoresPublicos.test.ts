import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPRESA_VISIBLE, ESTUDIANTE_VISIBLE } from "@/lib/cuentas/visibilidad";

const mocks = vi.hoisted(() => ({
    contarEstudiantes: vi.fn(),
    contarEmpresas: vi.fn(),
    contarVacantes: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
    prisma: {
        estudiante: { count: mocks.contarEstudiantes },
        empresa: { count: mocks.contarEmpresas },
        vacante: { count: mocks.contarVacantes },
    },
}));

import { obtenerIndicadoresPublicos } from "./indicadoresPublicos";

describe("obtenerIndicadoresPublicos", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.contarEstudiantes.mockResolvedValue(10);
        mocks.contarEmpresas.mockResolvedValue(3);
        mocks.contarVacantes.mockResolvedValue(5);
    });

    it("RN-GEN-05: solo cuenta estudiantes con la cuenta activa", async () => {
        await obtenerIndicadoresPublicos();

        expect(mocks.contarEstudiantes).toHaveBeenCalledWith({ where: ESTUDIANTE_VISIBLE });
    });

    it("RN-GEN-05: solo cuenta empresas aprobadas con la cuenta activa", async () => {
        await obtenerIndicadoresPublicos();

        expect(mocks.contarEmpresas).toHaveBeenCalledWith({ where: EMPRESA_VISIBLE });
    });

    it("RN-GEN-05: solo cuenta vacantes abiertas de empresas visibles", async () => {
        const resultado = await obtenerIndicadoresPublicos();

        const { where } = mocks.contarVacantes.mock.calls[0][0];
        expect(where).toMatchObject({ estatus: "ABIERTA", empresa: EMPRESA_VISIBLE });
        expect(resultado).toMatchObject({ estudiantesRegistrados: 10, empresasVerificadas: 3, vacantesAbiertas: 5 });
    });
});
