// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, getSessionMock } = vi.hoisted(() => ({
    prismaMock: {
        deviceLinkCode: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    },
    getSessionMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/session", () => ({ getSession: getSessionMock }));

import { desvincularRelojAction, vincularRelojAction } from "./smartwatch";

const apagado = { success: false, error: "Esta función no está disponible." };

describe("acciones del reloj con su interruptor", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        getSessionMock.mockResolvedValue({ userId: 7 });
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("RN-GEN-01 con el reloj apagado vincularRelojAction se niega sin tocar la base", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "false");

        await expect(vincularRelojAction("123456")).resolves.toEqual(apagado);
        expect(getSessionMock).not.toHaveBeenCalled();
        expect(prismaMock.deviceLinkCode.findFirst).not.toHaveBeenCalled();
        expect(prismaMock.deviceLinkCode.findUnique).not.toHaveBeenCalled();
        expect(prismaMock.deviceLinkCode.update).not.toHaveBeenCalled();
    });

    it("RN-GEN-01 con el reloj apagado desvincularRelojAction se niega sin tocar la base", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "false");

        await expect(desvincularRelojAction()).resolves.toEqual(apagado);
        expect(getSessionMock).not.toHaveBeenCalled();
        expect(prismaMock.deviceLinkCode.deleteMany).not.toHaveBeenCalled();
    });

    it("RN-GEN-01 con el reloj encendido vincularRelojAction funciona como hoy", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", undefined);
        prismaMock.deviceLinkCode.findFirst.mockResolvedValue(null);
        prismaMock.deviceLinkCode.findUnique.mockResolvedValue(null);

        await expect(vincularRelojAction("123456")).resolves.toEqual({
            success: false,
            error: "Código inválido o no existe",
        });
        expect(prismaMock.deviceLinkCode.findUnique).toHaveBeenCalledWith({ where: { codigo: "123456" } });
    });

    it("RN-GEN-01 con el reloj encendido desvincularRelojAction funciona como hoy", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "on");
        prismaMock.deviceLinkCode.deleteMany.mockResolvedValue({ count: 1 });

        await expect(desvincularRelojAction()).resolves.toEqual({ success: true });
        expect(prismaMock.deviceLinkCode.deleteMany).toHaveBeenCalledWith({
            where: { usuarioId: 7, status: "VINCULADO" },
        });
    });
});
