// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        deviceLinkCode: { create: vi.fn(), findUnique: vi.fn() },
        estudiante: { findUnique: vi.fn() },
    },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { GET as getCodigo } from "./code/route";
import { GET as getPoll } from "./poll/route";

function crearPoll(code = "123456") {
    return new Request(`https://example.test/api/smartwatch/poll?code=${code}`);
}

describe("APIs del reloj con su interruptor", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("RN-GEN-01 con el reloj apagado /api/smartwatch/code se niega sin crear códigos", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "false");

        const respuesta = await getCodigo();

        expect(respuesta.status).toBe(404);
        await expect(respuesta.json()).resolves.toEqual({ error: "Esta función no está disponible." });
        expect(prismaMock.deviceLinkCode.create).not.toHaveBeenCalled();
    });

    it("RN-GEN-01 con el reloj apagado /api/smartwatch/poll se niega sin consultar códigos", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "false");

        const respuesta = await getPoll(crearPoll());

        expect(respuesta.status).toBe(404);
        expect(prismaMock.deviceLinkCode.findUnique).not.toHaveBeenCalled();
        expect(prismaMock.estudiante.findUnique).not.toHaveBeenCalled();
    });

    it("RN-GEN-01 con el reloj encendido /api/smartwatch/code funciona como hoy", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", undefined);
        const expiresAt = new Date("2026-11-03T12:10:00.000Z");
        prismaMock.deviceLinkCode.create.mockResolvedValue({ codigo: "654321", expiresAt });

        const respuesta = await getCodigo();

        expect(respuesta.status).toBe(200);
        await expect(respuesta.json()).resolves.toEqual({ codigo: "654321", expiresAt: expiresAt.toISOString() });
        expect(prismaMock.deviceLinkCode.create).toHaveBeenCalledTimes(1);
    });

    it("RN-GEN-01 con el reloj encendido /api/smartwatch/poll consulta el código como hoy", async () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "true");
        prismaMock.deviceLinkCode.findUnique.mockResolvedValue(null);

        const respuesta = await getPoll(crearPoll());

        expect(respuesta.status).toBe(404);
        await expect(respuesta.json()).resolves.toEqual({ error: "Código inválido o no existe" });
        expect(prismaMock.deviceLinkCode.findUnique).toHaveBeenCalledWith({ where: { codigo: "123456" } });
    });
});
