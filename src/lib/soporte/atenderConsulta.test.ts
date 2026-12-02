import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ updateMany: vi.fn(), count: vi.fn(), bitacora: vi.fn(), adminFind: vi.fn() }));

vi.mock("@/lib/prisma", () => {
    const tx = {
        consultaSoporte: { updateMany: mocks.updateMany, count: mocks.count },
        bitacoraAdmin: { create: mocks.bitacora },
        admin: { findUnique: mocks.adminFind },
    };
    return { prisma: { $transaction: async (fn: (cliente: typeof tx) => unknown) => fn(tx) } };
});

import { ErrorConsulta, marcarConsultaAtendida, regresarConsultaAPendientes } from "./atenderConsulta";

const ahora = new Date("2026-11-23T18:00:00Z");
const LAURA = { id: 3, nombre: "Laura", apellidoPaterno: "Pérez" };

beforeEach(() => {
    vi.resetAllMocks();
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.count.mockResolvedValue(1);
    mocks.bitacora.mockResolvedValue({});
});

describe("RN-NOT-10 marcar una consulta como atendida (DEC-056, DEC-050)", () => {
    it("RN-NOT-10 la marca con el admin en la fecha y lo deja en la bitácora sin datos de quien escribió", async () => {
        await marcarConsultaAtendida(LAURA, 41, ahora);
        expect(mocks.updateMany).toHaveBeenCalledWith({
            where: { id: 41, atendidaAt: null },
            data: { atendidaAt: ahora, atendidaPorAdminId: 3, atendidaPorNombre: "Laura Pérez" },
        });
        expect(mocks.bitacora).toHaveBeenCalledWith({
            data: {
                actorTipo: "ADMIN", adminId: 3, actorNombre: "Laura Pérez", accion: "CONSULTA_ATENDIDA",
                objetivoTipo: "CONSULTA", objetivoId: 41, motivo: null,
                antes: { estado: "PENDIENTE" }, despues: { estado: "ATENDIDA" },
            },
        });
        // El nombre ya viene con el admin: no se vuelve a buscar
        expect(mocks.adminFind).not.toHaveBeenCalled();
    });

    it("RN-NOT-10 si otro admin ya la marcó, no la cambia ni deja otro registro", async () => {
        mocks.updateMany.mockResolvedValue({ count: 0 });
        await expect(marcarConsultaAtendida(LAURA, 41, ahora)).rejects.toThrow(new ErrorConsulta("Esta consulta ya estaba marcada como atendida."));
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });

    it("RN-NOT-10 una consulta que no existe da su propio error", async () => {
        mocks.updateMany.mockResolvedValue({ count: 0 });
        mocks.count.mockResolvedValue(0);
        await expect(marcarConsultaAtendida(LAURA, 999, ahora)).rejects.toThrow("Esta consulta ya no existe.");
    });

    it("RN-NOT-10 regresarla a pendientes borra quién la atendió y también queda en la bitácora (PM, 2026-11-23)", async () => {
        await regresarConsultaAPendientes(LAURA, 41);
        expect(mocks.updateMany).toHaveBeenCalledWith({
            where: { id: 41, atendidaAt: { not: null } },
            data: { atendidaAt: null, atendidaPorAdminId: null, atendidaPorNombre: null },
        });
        expect(mocks.bitacora).toHaveBeenCalledWith({ data: expect.objectContaining({
            accion: "CONSULTA_REGRESADA_A_PENDIENTES", objetivoTipo: "CONSULTA", objetivoId: 41,
            antes: { estado: "ATENDIDA" }, despues: { estado: "PENDIENTE" },
        }) });
    });

    it("RN-NOT-10 regresar una que ya está en pendientes no hace nada", async () => {
        mocks.updateMany.mockResolvedValue({ count: 0 });
        await expect(regresarConsultaAPendientes(LAURA, 41)).rejects.toThrow("Esta consulta ya está en pendientes.");
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });
});
