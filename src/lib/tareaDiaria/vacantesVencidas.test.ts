import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = { vacante: { updateMany: vi.fn() }, bitacoraAdmin: { create: vi.fn() }, admin: { findUnique: vi.fn() } };
    return {
        tx, candidatas: vi.fn(), bloquear: vi.fn(),
        transaccion: vi.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)),
    };
});
vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { findMany: mocks.candidatas } } }));
vi.mock("@/lib/postulaciones/transaccion", () => ({
    ErrorProcesoSeleccion: class extends Error {}, bloquearVacante: mocks.bloquear,
    ejecutarTransaccionSeleccion: mocks.transaccion,
}));

import { vencerVacantes } from "./vacantesVencidas";

const hoy = "2026-11-03";
const corte = new Date("2026-11-03T00:00:00.000Z");
const actualizada = new Date("2026-10-01T12:00:00.000Z");
const correr = () => vencerVacantes({ hoy, presupuesto: { agotado: () => false } });

function vacante(id: number, fechaLimite: string, estatus = "ABIERTA") {
    return { id, empresaId: 2, estatus, fecha_limite: new Date(fechaLimite), updatedAt: actualizada };
}

let vacantes: Map<number, ReturnType<typeof vacante>>;
function usar(...lista: ReturnType<typeof vacante>[]) {
    vacantes = new Map(lista.map((v) => [v.id, v]));
    mocks.candidatas.mockResolvedValue(lista.map(({ id }) => ({ id })));
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.transaccion.mockImplementation(async (operacion) => operacion(mocks.tx));
    mocks.bloquear.mockImplementation(async (_tx: unknown, id: number) => vacantes.get(id) ?? null);
    mocks.tx.vacante.updateMany.mockResolvedValue({ count: 1 });
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

describe("RN-VAC-07 la tarea diaria marca las vacantes vencidas (RN-VAC-04)", () => {
    it("RN-VAC-07 busca abiertas y pausadas cuya fecha límite es anterior a hoy en Chetumal", async () => {
        usar();
        await correr();
        expect(mocks.candidatas).toHaveBeenCalledWith({
            where: { id: { gt: 0 }, estatus: { in: ["ABIERTA", "PAUSADA"] }, fecha_limite: { lt: corte } },
            select: { id: true }, orderBy: { id: "asc" }, take: 100,
        });
    });

    it("RN-VAC-07 una vacante con fecha límite de ayer queda vencida", async () => {
        usar(vacante(1, "2026-11-02T00:00:00.000Z"), vacante(2, "2026-11-02T05:00:00.000Z", "PAUSADA"));

        expect(await correr()).toEqual({ procesados: 2, fallidos: 0, omitidos: 0, incompleto: false });

        expect(mocks.tx.vacante.updateMany).toHaveBeenCalledWith({
            where: { id: 1, empresaId: 2, updatedAt: actualizada, estatus: "ABIERTA", fecha_limite: { lt: corte } },
            data: { estatus: "VENCIDA" },
        });
        expect(mocks.tx.vacante.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: expect.objectContaining({ id: 2, estatus: "PAUSADA" }),
        }));
        // RN-ADM-07 (DEC-050): el vencimiento queda en la bitácora como «Sistema»
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledWith({ data: {
            actorTipo: "SISTEMA", adminId: null, actorNombre: null, accion: "VACANTE_VENCIDA", objetivoTipo: "VACANTE", objetivoId: 1,
            motivo: null, antes: { estatus: "ABIERTA" }, despues: { estatus: "VENCIDA" },
        } });
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledTimes(2);
    });

    it("RN-VAC-04 una vacante con fecha límite de hoy sigue abierta hasta terminar el día", async () => {
        usar(vacante(1, "2026-11-03T00:00:00.000Z"), vacante(2, "2026-11-03T05:00:00.000Z"));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 2 });
        expect(mocks.tx.vacante.updateMany).not.toHaveBeenCalled();
    });

    it("RN-VAC-07 no toca una vacante que cambió antes de bloquearla (cerrada o extendida)", async () => {
        usar(vacante(1, "2026-11-02T00:00:00.000Z", "CERRADA"), vacante(2, "2026-11-20T00:00:00.000Z"));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 2 });
        expect(mocks.tx.vacante.updateMany).not.toHaveBeenCalled();
    });

    it("RN-VAC-07 si una vacante falla, las demás se vencen igual", async () => {
        usar(vacante(1, "2026-11-01T00:00:00.000Z"), vacante(2, "2026-11-01T00:00:00.000Z"));
        mocks.tx.vacante.updateMany.mockResolvedValueOnce({ count: 0 });

        expect(await correr()).toEqual({ procesados: 1, fallidos: 1, omitidos: 0, incompleto: false });
        expect(mocks.transaccion).toHaveBeenCalledTimes(2);
    });

    it("RN-VAC-07 correr la tarea dos veces no la vence de nuevo", async () => {
        usar(vacante(1, "2026-11-02T00:00:00.000Z"));
        await correr();
        vacantes.set(1, { ...vacante(1, "2026-11-02T00:00:00.000Z"), estatus: "VENCIDA" });
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });
        expect(mocks.tx.vacante.updateMany).toHaveBeenCalledOnce();
    });
});
