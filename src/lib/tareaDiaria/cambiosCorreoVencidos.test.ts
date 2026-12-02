import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ borrar: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { cambioCorreoPendiente: { deleteMany: mocks.borrar } } }));

import { borrarCambiosCorreoVencidos } from "./cambiosCorreoVencidos";

describe("cambiosCorreoVencidos (RN-EMP-16)", () => {
    it("RN-EMP-16 borra en una sentencia los cambios de correo cuyo último envío pasó hace 48 horas", async () => {
        mocks.borrar.mockResolvedValue({ count: 3 });
        const ahora = new Date("2026-11-18T12:00:00.000Z");
        expect(await borrarCambiosCorreoVencidos({ hoy: "2026-11-18", presupuesto: { agotado: () => false } }, ahora))
            .toMatchObject({ procesados: 3, incompleto: false });
        expect(mocks.borrar).toHaveBeenCalledWith({ where: { ultimoEnvioAt: { lt: new Date("2026-11-16T12:00:00.000Z") } } });
    });

    it("sin tiempo, no borra y deja el trabajo para la siguiente corrida", async () => {
        mocks.borrar.mockClear();
        expect(await borrarCambiosCorreoVencidos({ hoy: "2026-11-18", presupuesto: { agotado: () => true } })).toMatchObject({ incompleto: true });
        expect(mocks.borrar).not.toHaveBeenCalled();
    });
});
