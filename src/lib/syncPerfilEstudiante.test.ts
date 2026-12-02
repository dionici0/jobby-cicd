import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ usuario: vi.fn(), estudiante: vi.fn(), actualizar: vi.fn(), revalidar: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        user: { findUnique: mocks.usuario },
        estudiante: { findUnique: mocks.estudiante, update: mocks.actualizar },
    },
}));

import { marcarPerfilCompletoSiAplica, obtenerEstudianteYSincronizarHito } from "./syncPerfilEstudiante";

// Perfil al 100 % con la experiencia agregada en /perfil (HZ-09) y sin la fecha de «perfil completado»
const alCien = {
    id: 42, estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "Hola", habilidades: ["React"],
    foto_perfil_url: "/foto.png", cvArchivoId: 55, perfil_completado_at: null,
    experiencias: [], experienciasAcreditadas: [{ id: 1 }], proyectos: [],
};

beforeEach(() => {
    vi.resetAllMocks();
    mocks.usuario.mockResolvedValue({ id: 9, estudiante: alCien });
    mocks.estudiante.mockResolvedValue(alCien);
    mocks.actualizar.mockResolvedValue({});
});

describe("hito de perfil completado (HZ-102)", () => {
    it("HZ-102 al pintar el panel guarda la fecha sin llamar a revalidatePath, que Next no permite ahí", async () => {
        const resultado = await obtenerEstudianteYSincronizarHito(9);

        expect(mocks.actualizar).toHaveBeenCalledWith({ where: { id: 42 }, data: { perfil_completado_at: expect.any(Date) } });
        expect(mocks.revalidar).not.toHaveBeenCalled();
        expect(resultado?.estudiante.perfil_completado_at).toBeInstanceOf(Date);
    });

    it("HZ-09 el panel trae las experiencias agregadas en el perfil para la barra", async () => {
        await obtenerEstudianteYSincronizarHito(9);

        const { include } = mocks.usuario.mock.calls[0][0].include.estudiante;
        expect(include).toMatchObject({ experienciasAcreditadas: { select: { id: true } } });
    });

    it("HZ-102 marcar tampoco revalida: las acciones lo hacen después con revalidateDashboardEstudiante", async () => {
        expect(await marcarPerfilCompletoSiAplica(42)).toBe(true);
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });

    it("con la fecha ya guardada no vuelve a guardarla", async () => {
        mocks.usuario.mockResolvedValue({ id: 9, estudiante: { ...alCien, perfil_completado_at: new Date("2026-10-01") } });

        await obtenerEstudianteYSincronizarHito(9);

        expect(mocks.actualizar).not.toHaveBeenCalled();
    });
});
