// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const { prismaMock, getSessionMock } = vi.hoisted(() => ({
    prismaMock: {
        user: { findUnique: vi.fn() },
        carrera: { findMany: vi.fn() },
        deviceLinkCode: { findFirst: vi.fn() },
        perfilComunidad: { findUnique: vi.fn() },
    },
    getSessionMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/session", () => ({ getSession: getSessionMock }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("./FormConfiguracion", () => ({ default: () => null }));
vi.mock("@/components/comunidad/SeccionComunidadConfiguracion", () => ({ default: () => null }));

import ConfiguracionPage from "./page";
import FormConfiguracion from "./FormConfiguracion";
import SeccionComunidadConfiguracion from "@/components/comunidad/SeccionComunidadConfiguracion";

type PropsFormulario = { relojDisponible: boolean; relojVinculado: boolean };

async function obtenerPropsFormulario() {
    const pagina = (await ConfiguracionPage()) as ReactElement<{ children: ReactElement[] }>;
    const formulario = pagina.props.children.find((hijo) => hijo && hijo.type === FormConfiguracion);
    return formulario?.props as PropsFormulario;
}

describe("página de Configuración con el interruptor del reloj", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        getSessionMock.mockResolvedValue({ userId: 7 });
        prismaMock.user.findUnique.mockResolvedValue({
            id: 7,
            estudiante: {
                id: 3,
                nombre: "Ana",
                apellidoPaterno: "Pérez",
                apellidoMaterno: null,
                matricula: "20260001",
                carreraId: 1,
                nombre_modificado_at: null,
                cambio_carrera_usado: false,
                periodo_academico: 3,
            },
        });
        prismaMock.carrera.findMany.mockResolvedValue([]);
        prismaMock.perfilComunidad.findUnique.mockResolvedValue(null);
        prismaMock.deviceLinkCode.findFirst.mockResolvedValue({ id: 1 });
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("RN-GEN-01 con el reloj apagado no consulta el reloj vinculado y oculta la sección", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "false");

        const props = await obtenerPropsFormulario();

        expect(props).toMatchObject({ relojDisponible: false, relojVinculado: false });
        expect(prismaMock.deviceLinkCode.findFirst).not.toHaveBeenCalled();
    });

    it("RN-GEN-01 con la comunidad apagada no consulta su perfil ni muestra su sección; encendida, sí", async () => {
        const tieneSeccion = async () => {
            const pagina = (await ConfiguracionPage()) as ReactElement<{ children: (ReactElement | false)[] }>;
            return pagina.props.children.some((hijo) => hijo && hijo.type === SeccionComunidadConfiguracion);
        };
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        expect(await tieneSeccion()).toBe(false);
        expect(prismaMock.perfilComunidad.findUnique).not.toHaveBeenCalled();

        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "true");
        expect(await tieneSeccion()).toBe(true);
        expect(prismaMock.perfilComunidad.findUnique).toHaveBeenCalledWith({ where: { estudianteId: 3 } });
    });

    it("RN-GEN-01 con el reloj encendido consulta el reloj vinculado, como hoy", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", undefined);

        const props = await obtenerPropsFormulario();

        expect(props).toMatchObject({ relojDisponible: true, relojVinculado: true });
        expect(prismaMock.deviceLinkCode.findFirst).toHaveBeenCalledWith({
            where: { usuarioId: 7, status: "VINCULADO" },
        });
    });
});
