import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: mocks.queryRaw } }));

import { LIMITES_POR_MINUTO, claveLimiteComunidad, revisarLimiteFrecuencia } from "./limiteFrecuencia";

const ahora = new Date("2026-11-29T18:00:00Z");

/** Simula la fila de `ContadorIntentos` después de sumar la acción: cuántas lleva y desde cuándo. */
function contador(intentos: number, desdeMs = 0) {
    mocks.queryRaw.mockResolvedValue([{ intentos, ventanaInicio: new Date(ahora.getTime() - desdeMs) }]);
}

beforeEach(() => vi.resetAllMocks());

describe("límite de frecuencia de comunidad en la base (HZ-45)", () => {
    it("HZ-45 por minuto: 30 «me gusta», 10 comentarios, 20 seguimientos y 5 reportes", () => {
        expect(LIMITES_POR_MINUTO).toEqual({ reaccion: 30, comentario: 10, seguimiento: 20, reporte: 5 });
    });

    it("HZ-45 cuenta en `ContadorIntentos` con una clave por acción y usuario", async () => {
        contador(1);

        expect(await revisarLimiteFrecuencia(40, "comentario", ahora)).toEqual({ permitido: true });
        const [, clave] = mocks.queryRaw.mock.calls[0];
        expect(clave).toBe(claveLimiteComunidad("comentario", 40));
        expect(clave).toBe("comunidad:comentario:40");
    });

    it("HZ-45 la acción que llega al límite todavía pasa", async () => {
        contador(LIMITES_POR_MINUTO.comentario);

        expect(await revisarLimiteFrecuencia(40, "comentario", ahora)).toEqual({ permitido: true });
    });

    it("HZ-45 la siguiente espera a que termine el minuto que empezó con la primera", async () => {
        contador(LIMITES_POR_MINUTO.comentario + 1, 45_000);

        expect(await revisarLimiteFrecuencia(40, "comentario", ahora)).toEqual({ permitido: false, reintentarEnSegundos: 15 });
    });

    it("HZ-45 nunca dice que espere 0 segundos", async () => {
        contador(LIMITES_POR_MINUTO.reporte + 1, 59_999);

        expect(await revisarLimiteFrecuencia(40, "reporte", ahora)).toEqual({ permitido: false, reintentarEnSegundos: 1 });
    });
});
