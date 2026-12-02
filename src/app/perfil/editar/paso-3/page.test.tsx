// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const { prismaMock, getSessionMock } = vi.hoisted(() => ({
    prismaMock: { user: { findUnique: vi.fn() } },
    getSessionMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/session", () => ({ getSession: getSessionMock }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("./FormPaso3", () => ({ default: () => null }));

import Paso3Page from "./page";
import FormPaso3 from "./FormPaso3";

async function obtenerPropsFormulario() {
    const pagina = (await Paso3Page()) as ReactElement<{ children: ReactElement[] }>;
    const formulario = pagina.props.children.find((hijo) => hijo.type === FormPaso3);
    return formulario?.props as { cvIaDisponible: boolean };
}

describe("página del paso 3 con el interruptor del CV con IA", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        getSessionMock.mockResolvedValue({ userId: 7 });
        prismaMock.user.findUnique.mockResolvedValue({
            id: 7,
            estudiante: { enlaces: null, cvArchivoId: null, carrera: { nombre: "Contaduría" } },
        });
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("RN-GEN-02 pasa el CV con IA apagado al formulario", async () => {
        vi.stubEnv("INTERRUPTOR_CV_IA", "0");

        await expect(obtenerPropsFormulario()).resolves.toMatchObject({ cvIaDisponible: false });
    });

    it("RN-GEN-02 pasa el CV con IA encendido si su variable no existe", async () => {
        vi.stubEnv("INTERRUPTOR_CV_IA", undefined);

        await expect(obtenerPropsFormulario()).resolves.toMatchObject({ cvIaDisponible: true });
    });
});
