import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    outbox: vi.fn(), cierre: vi.fn(), trabajos: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { trabajoCierre: { findMany: mocks.trabajos } } }));
vi.mock("@/lib/notificaciones/outboxProcessor", () => ({ procesarOutboxEventos: mocks.outbox }));
vi.mock("@/lib/trabajos/procesarCierreVacante", () => ({ procesarLoteCierreVacante: mocks.cierre }));

import { procesarCierresPorLotes, reintentarCorreos } from "./colas";

const hoy = "2026-11-03";
const sinLimite = { agotado: () => false };
const lote = (procesados: number, cambios: Record<string, number> = {}) =>
    ({ procesados, omitidos: 0, errores: 0, ...cambios });

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

describe("RN-NOT-09 correos de la cola", () => {
    it("RN-NOT-09 envía toda la cola en lotes de 100, sin el tope de 25", async () => {
        mocks.outbox.mockResolvedValueOnce(lote(100)).mockResolvedValueOnce(lote(98, { errores: 1, omitidos: 1 })).mockResolvedValueOnce(lote(30));

        expect(await reintentarCorreos({ hoy, presupuesto: sinLimite })).toEqual({
            procesados: 228, fallidos: 1, omitidos: 1, incompleto: false,
        });
        expect(mocks.outbox.mock.calls).toEqual([[100], [100], [100]]);
    });

    it("RN-NOT-09 un correo que falla se cuenta y la misma corrida no lo vuelve a pedir", async () => {
        // Un fallo deja el correo con notBefore en el futuro: el lote siguiente ya no lo trae.
        mocks.outbox.mockResolvedValueOnce(lote(3, { errores: 1 }));
        expect(await reintentarCorreos({ hoy, presupuesto: sinLimite })).toMatchObject({ procesados: 3, fallidos: 1 });
        expect(mocks.outbox).toHaveBeenCalledOnce();
    });

    it("RN-NOT-09 sin tiempo no toma otro lote y lo informa", async () => {
        expect(await reintentarCorreos({ hoy, presupuesto: { agotado: () => true } })).toMatchObject({ incompleto: true });
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("RN-NOT-09 si la cola falla conserva lo enviado y no expone el error", async () => {
        mocks.outbox.mockResolvedValueOnce(lote(100)).mockRejectedValueOnce(new Error("Prisma: timeout"));
        expect(await reintentarCorreos({ hoy, presupuesto: sinLimite })).toEqual({
            procesados: 100, fallidos: 0, omitidos: 0, incompleto: true, error: "No se pudo procesar la cola.",
        });
    });
});

describe("RN-NOT-09 cierres de convocatoria por lotes", () => {
    const correr = (presupuesto = sinLimite) => procesarCierresPorLotes({ hoy, presupuesto });

    it("RN-NOT-09 termina cada trabajo de cierre aunque tenga más de 25 postulaciones", async () => {
        mocks.trabajos.mockResolvedValue([{ id: 7 }, { id: 8 }]);
        mocks.cierre
            .mockResolvedValueOnce({ procesados: 25, finalizado: false, cursor: 40 })
            .mockResolvedValueOnce({ procesados: 25, finalizado: false, cursor: 80 })
            .mockResolvedValueOnce({ procesados: 3, finalizado: true, cursor: 90 })
            .mockResolvedValueOnce({ procesados: 1, finalizado: true, cursor: 95 });

        expect(await correr()).toEqual({ procesados: 2, fallidos: 0, omitidos: 0, incompleto: false });
        expect(mocks.cierre.mock.calls).toEqual([[25, 7], [25, 7], [25, 7], [25, 8]]);
        expect(mocks.trabajos).toHaveBeenCalledWith({
            where: { id: { gt: 0 }, estado: { in: ["PENDIENTE", "EN_PROCESO"] } },
            select: { id: true }, orderBy: { id: "asc" }, take: 100,
        });
    });

    it("RN-NOT-09 un trabajo que falla no detiene a los demás", async () => {
        mocks.trabajos.mockResolvedValue([{ id: 7 }, { id: 8 }, { id: 9 }]);
        mocks.cierre
            .mockRejectedValueOnce(new Error("La candidatura cambió durante el cierre."))
            .mockResolvedValueOnce({ procesados: 0, finalizado: false, error: "Causa de conclusion no soportada: null." })
            .mockResolvedValueOnce({ procesados: 2, finalizado: true, cursor: 4 });

        expect(await correr()).toEqual({ procesados: 1, fallidos: 2, omitidos: 0, incompleto: false });
        expect(mocks.cierre.mock.calls).toEqual([[25, 7], [25, 8], [25, 9]]);
    });

    it("RN-NOT-09 deja para la siguiente corrida un trabajo ocupado o con postulaciones en su gracia", async () => {
        mocks.trabajos.mockResolvedValue([{ id: 7 }, { id: 8 }]);
        mocks.cierre
            .mockResolvedValueOnce({ procesados: 0, finalizado: false, busy: true })
            .mockResolvedValueOnce({ procesados: 0, finalizado: false, cursor: 0 });

        expect(await correr()).toEqual({ procesados: 0, fallidos: 0, omitidos: 2, incompleto: false });
    });

    it("RN-NOT-09 si se acaba el tiempo a la mitad de un trabajo, lo informa y conserva su avance", async () => {
        let llamadas = 0;
        mocks.trabajos.mockResolvedValue([{ id: 7 }]);
        mocks.cierre.mockImplementation(async () => { llamadas++; return { procesados: 25, finalizado: false, cursor: llamadas * 25 }; });

        expect(await correr({ agotado: () => llamadas >= 2 })).toEqual({ procesados: 0, fallidos: 0, omitidos: 0, incompleto: true });
        expect(mocks.cierre).toHaveBeenCalledTimes(2);
    });
});
