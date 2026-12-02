import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";

const mocks = vi.hoisted(() => ({
    findVacantes: vi.fn(),
    notFound: vi.fn(() => {
        throw new Error("NEXT_NOT_FOUND");
    }),
}));

vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { findMany: mocks.findVacantes } } }));
vi.mock("@/components/VacantesCarousel", () => ({ default: () => null }));

import TVDisplayPage, { generateMetadata } from "./page";

describe("/tv (cartelera)", () => {
    it("RN-VAC-03 la cartelera tampoco se indexa (PM, 2026-11-09)", async () => {
        expect((await generateMetadata()).robots).toEqual({ index: false });
    });

    it("RN-GEN-01 apagada, su título no aparece en la pestaña de la página «no encontrado»", async () => {
        vi.stubEnv("INTERRUPTOR_TV", "apagado");
        expect(await generateMetadata()).toEqual({});
        vi.unstubAllEnvs();
    });

    beforeEach(() => {
        vi.clearAllMocks();
        mocks.findVacantes.mockResolvedValue([]);
    });

    it("RN-GEN-05: solo muestra vacantes de empresas aprobadas con la cuenta activa", async () => {
        await TVDisplayPage();

        const { where } = mocks.findVacantes.mock.calls[0][0];
        expect(where).toMatchObject({ estatus: "ABIERTA", empresa: EMPRESA_VISIBLE });
    });
});

describe("/tv con su interruptor (DEC-087)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.findVacantes.mockResolvedValue([]);
    });
    afterEach(() => vi.unstubAllEnvs());

    it("RN-GEN-01 DEC-087 apagada, /tv responde no encontrado sin consultar la base", async () => {
        vi.stubEnv("INTERRUPTOR_TV", "apagado");
        await expect(TVDisplayPage()).rejects.toThrow("NEXT_NOT_FOUND");
        expect(mocks.findVacantes).not.toHaveBeenCalled();
    });

    it("RN-GEN-01 DEC-087 sin la variable, /tv sigue encendida", async () => {
        vi.stubEnv("INTERRUPTOR_TV", undefined);
        await TVDisplayPage();
        expect(mocks.notFound).not.toHaveBeenCalled();
        expect(mocks.findVacantes).toHaveBeenCalledOnce();
    });
});
