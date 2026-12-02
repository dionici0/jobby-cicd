import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ borrar: vi.fn() }));
vi.mock("@/lib/auth/limiteIntentos", () => ({ borrarContadoresVencidos: mocks.borrar }));

import { borrarContadoresDeIntentosVencidos } from "./contadoresVencidos";

beforeEach(() => vi.resetAllMocks());

describe("trabajo diario contadoresVencidos (HZ-45)", () => {
    it("HZ-45 borra los contadores vencidos y dice cuántos", async () => {
        mocks.borrar.mockResolvedValue(12);
        expect(await borrarContadoresDeIntentosVencidos({ hoy: "2026-11-04", presupuesto: { agotado: () => false } }))
            .toEqual({ procesados: 12, fallidos: 0, omitidos: 0, incompleto: false });
    });

    it("sin tiempo, lo deja para la siguiente corrida", async () => {
        expect(await borrarContadoresDeIntentosVencidos({ hoy: "2026-11-04", presupuesto: { agotado: () => true } }))
            .toMatchObject({ procesados: 0, incompleto: true });
        expect(mocks.borrar).not.toHaveBeenCalled();
    });
});
