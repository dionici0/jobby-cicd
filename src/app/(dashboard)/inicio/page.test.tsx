import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    findVacantes: vi.fn(),
    recomendaciones: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { findMany: mocks.findVacantes } } }));
vi.mock("@/lib/syncPerfilEstudiante", () => ({ obtenerEstudianteYSincronizarHito: vi.fn() }));
vi.mock("@/actions/vacantes/recomendaciones", () => ({
    obtenerRecomendacionesExplicablesAction: mocks.recomendaciones,
}));
vi.mock("./BienvenidaPerfilCompleto", () => ({ default: () => null }));
vi.mock("./FiltrosVacantes", () => ({ default: () => null }));
vi.mock("@/components/vacantes/RecomendacionesExplicablesWidget", () => ({ default: () => null }));

import InicioPage from "./page";

describe("/inicio (vacantes del estudiante)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue(null);
        mocks.findVacantes.mockResolvedValue([]);
        mocks.recomendaciones.mockResolvedValue({ success: true, recomendaciones: [] });
    });

    it("RN-GEN-05: solo lista vacantes de empresas aprobadas con la cuenta activa, también al filtrar", async () => {
        await InicioPage({ searchParams: Promise.resolve({ q: "dev", modalidad: "REMOTO" }) });

        const { where } = mocks.findVacantes.mock.calls[0][0];
        expect(where.AND[0]).toMatchObject({ estatus: "ABIERTA", empresa: EMPRESA_VISIBLE });
        expect(where.AND).toHaveLength(2); // la búsqueda va aparte y no pisa la visibilidad
        expect(where.modalidad).toBe("REMOTO");
    });
});
