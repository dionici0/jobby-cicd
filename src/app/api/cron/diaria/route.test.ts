// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResumenTareaDiaria } from "@/lib/tareaDiaria/ejecutarTareaDiaria";

const { ejecutar } = vi.hoisted(() => ({ ejecutar: vi.fn<() => Promise<ResumenTareaDiaria>>() }));
vi.mock("@/lib/tareaDiaria/ejecutarTareaDiaria", () => ({ ejecutarTareaDiaria: ejecutar }));

import { GET } from "./route";

const secret = "throwaway-unit-test-cron-secret";
const resumen: ResumenTareaDiaria = {
    ok: true, completa: true, fecha: "2026-11-03", inicio: "2026-11-03T06:00:00.000Z", duracionMs: 1200,
    trabajos: { correos: { procesados: 4, fallidos: 0, omitidos: 0, incompleto: false } },
};

function solicitud(authorization?: string) {
    return new Request("https://example.test/api/cron/diaria", {
        headers: authorization === undefined ? {} : { authorization },
    });
}

beforeEach(() => {
    vi.stubEnv("CRON_SECRET", secret);
    ejecutar.mockReset().mockResolvedValue(resumen);
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("RN-NOT-09 GET /api/cron/diaria", () => {
    it.each([undefined, "", "Bearer wrong-secret", secret, `bearer ${secret}`])(
        "RN-NOT-09 rechaza sin el Bearer correcto (%s) y no corre ningún trabajo",
        async (authorization) => {
            const respuesta = await GET(solicitud(authorization));
            expect(respuesta.status).toBe(401);
            expect(ejecutar).not.toHaveBeenCalled();
        },
    );

    it.each([undefined, ""])("RN-NOT-09 rechaza si CRON_SECRET no está configurado (%s)", async (valor) => {
        vi.stubEnv("CRON_SECRET", valor);
        const respuesta = await GET(solicitud(`Bearer ${valor}`));
        expect(respuesta.status).toBe(401);
        expect(ejecutar).not.toHaveBeenCalled();
    });

    it("RN-NOT-09 con el Bearer correcto responde los conteos de cada trabajo", async () => {
        const respuesta = await GET(solicitud(`Bearer ${secret}`));
        expect(respuesta.status).toBe(200);
        expect(await respuesta.json()).toEqual(resumen);
        expect(ejecutar).toHaveBeenCalledOnce();
    });

    it("RN-NOT-09 responde 500 con los conteos cuando algún elemento falló", async () => {
        const conFallos = { ...resumen, ok: false };
        ejecutar.mockResolvedValue(conFallos);
        const respuesta = await GET(solicitud(`Bearer ${secret}`));
        expect(respuesta.status).toBe(500);
        expect(await respuesta.json()).toEqual(conFallos);
    });

    it("RN-NOT-09 si la tarea no puede cargarse, sin token sigue respondiendo 401 y con token un 500 sin detalles", async () => {
        vi.resetModules();
        vi.doMock("@/lib/tareaDiaria/ejecutarTareaDiaria", () => {
            throw new Error("No se pudo cargar el módulo: ZEPTOMAIL_TOKEN=clave-secreta");
        });
        try {
            const { GET: getSinTarea } = await import("./route");
            expect((await getSinTarea(solicitud())).status).toBe(401);
            const respuesta = await getSinTarea(solicitud(`Bearer ${secret}`));
            const cuerpo = await respuesta.text();
            expect(respuesta.status).toBe(500);
            expect(JSON.parse(cuerpo)).toEqual({ ok: false, error: "Error al ejecutar la tarea diaria." });
            expect(cuerpo).not.toContain("ZEPTOMAIL_TOKEN");
        } finally {
            // Se vuelve al mock del archivo, no al módulo real: si no, las pruebas siguientes correrían
            // la tarea de verdad contra la base.
            vi.doMock("@/lib/tareaDiaria/ejecutarTareaDiaria", () => ({ ejecutarTareaDiaria: ejecutar }));
        }
    });

    it("RN-NOT-09 un error inesperado responde 500 sin detalles internos", async () => {
        ejecutar.mockRejectedValue(new Error(`Prisma connection failed: ${secret}`));
        const respuesta = await GET(solicitud(`Bearer ${secret}`));
        const cuerpo = await respuesta.text();
        expect(respuesta.status).toBe(500);
        expect(JSON.parse(cuerpo)).toEqual({ ok: false, error: "Error al ejecutar la tarea diaria." });
        expect(cuerpo).not.toContain(secret);
        expect(cuerpo).not.toContain("Prisma");
    });
});
