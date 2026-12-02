import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = { vacante: { updateMany: vi.fn() }, bitacoraAdmin: { create: vi.fn() }, admin: { findUnique: vi.fn() } };
    return {
        tx, vacantes: vi.fn(), bloquearVacante: vi.fn(), responder: vi.fn(),
        transaccion: vi.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)),
    };
});
vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { findMany: mocks.vacantes } } }));
vi.mock("@/lib/postulaciones/transaccion", () => ({
    ErrorProcesoSeleccion: class extends Error {}, ejecutarTransaccionSeleccion: mocks.transaccion,
    bloquearVacante: mocks.bloquearVacante,
}));
vi.mock("@/lib/postulaciones/cierreVacante", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/postulaciones/cierreVacante")>()),
    responderPendientesAlCerrar: mocks.responder,
}));

import { cerrarVacantesDeSuspendidas, corteSuspension, suspensionVencida } from "./suspensionesVencidas";

const hoy = "2026-12-01";
const ahora = new Date("2026-12-01T06:10:00.000Z"); // 01:10 en Chetumal
const presupuesto = { agotado: () => false };
// Suspendida el 1 de noviembre a las 23:30 de Chetumal: el día 30 es el 1 de diciembre
const SUSPENDIDA_AT = new Date("2026-11-02T04:30:00.000Z");
const ACTUALIZADA = new Date("2026-11-02T04:30:00.000Z");

function vacante(cambios: Record<string, unknown> = {}, empresa: Record<string, unknown> = {}) {
    return {
        id: 3, empresaId: 2, titulo: "Desarrollador Junior", estatus: "PAUSADA", procesoConcluidoAt: null, cerrada_en: null,
        updatedAt: ACTUALIZADA,
        empresa: { id: 2, usuarioId: 70, nombre_comercial: "Hotel Caribe", estatus_verificacion: "SUSPENDIDA", suspendidaAt: SUSPENDIDA_AT,
            motivo_rechazo: "Reporte de fraude", ...empresa },
        ...cambios,
    };
}

const correr = (dia = hoy) => cerrarVacantesDeSuspendidas({ hoy: dia, presupuesto });

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    mocks.transaccion.mockImplementation(async (operacion) => operacion(mocks.tx));
    mocks.vacantes.mockResolvedValueOnce([{ id: 3 }]).mockResolvedValue([]);
    mocks.bloquearVacante.mockResolvedValue(vacante());
    mocks.tx.vacante.updateMany.mockResolvedValue({ count: 1 });
    mocks.responder.mockResolvedValue(2);
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("RN-EMP-09 plazo de 30 días de una suspensión (DEC-026, DEC-061)", () => {
    it("RN-EMP-09 se cumple el día 30 de Chetumal, no el 29", () => {
        expect(suspensionVencida(SUSPENDIDA_AT, "2026-11-30")).toBe(false);
        expect(suspensionVencida(SUSPENDIDA_AT, "2026-12-01")).toBe(true);
        expect(suspensionVencida(SUSPENDIDA_AT, "2026-12-15")).toBe(true);
    });

    it("RN-EMP-09 el corte es el inicio del día 29 anterior, en hora de Chetumal", () => {
        // Inicio del 2 de noviembre en Chetumal (UTC-5)
        expect(corteSuspension(hoy)).toEqual(new Date("2026-11-02T05:00:00.000Z"));
        expect(SUSPENDIDA_AT < corteSuspension(hoy)).toBe(true);
        expect(SUSPENDIDA_AT < corteSuspension("2026-11-30")).toBe(false);
    });
});

describe("RN-EMP-09, RN-ADM-04 cierre de las vacantes de una empresa suspendida (PM, 2026-11-19)", () => {
    it("RN-ADM-04 busca las vacantes sin concluir de empresas suspendidas antes del corte", async () => {
        await correr();
        expect(mocks.vacantes).toHaveBeenCalledWith({
            where: {
                id: { gt: 0 },
                procesoConcluidoAt: null,
                empresa: { estatus_verificacion: "SUSPENDIDA", suspendidaAt: { lt: corteSuspension(hoy) } },
            },
            select: { id: true }, orderBy: { id: "asc" }, take: 100,
        });
    });

    it("RN-EMP-09 el día 30 cierra la vacante y responde a sus pendientes en la misma transacción, con la causa de la suspensión", async () => {
        expect(await correr()).toEqual({ procesados: 1, fallidos: 0, omitidos: 0, incompleto: false });
        expect(mocks.bloquearVacante).toHaveBeenCalledWith(mocks.tx, 3);
        expect(mocks.tx.vacante.updateMany).toHaveBeenCalledWith({
            where: { id: 3, updatedAt: ACTUALIZADA, procesoConcluidoAt: null },
            data: { estatus: "CERRADA", procesoConcluidoAt: ahora, causaConclusion: "EMPRESA_SUSPENDIDA", cerrada_en: ahora },
        });
        // Sin el motivo del admin: solo el título y la empresa
        expect(mocks.responder).toHaveBeenCalledWith(mocks.tx, {
            id: 3, titulo: "Desarrollador Junior", causaConclusion: "EMPRESA_SUSPENDIDA",
            empresa: { usuarioId: 70, nombre_comercial: "Hotel Caribe" },
        }, ahora);
        expect(mocks.responder.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.tx.vacante.updateMany.mock.invocationCallOrder[0]);
        // RN-ADM-07 (DEC-050): el cierre automático queda en la bitácora como «Sistema»
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "SISTEMA", adminId: null, actorNombre: null, accion: "VACANTE_CERRADA_POR_SUSPENSION", objetivoTipo: "VACANTE",
            objetivoId: 3, motivo: null, antes: { estatus: expect.any(String) }, despues: { estatus: "CERRADA" },
        } });
    });

    it("RN-EMP-09 una vacante que ya tenía fecha de cierre la conserva", async () => {
        const antes = new Date("2026-10-01T00:00:00.000Z");
        mocks.bloquearVacante.mockResolvedValue(vacante({ estatus: "CERRADA", cerrada_en: antes }));
        await correr();
        expect(mocks.tx.vacante.updateMany.mock.calls[0][0].data.cerrada_en).toBe(antes);
    });

    it.each([
        ["la escuela levantó la suspensión", vacante({}, { estatus_verificacion: "APROBADA", suspendidaAt: null })],
        ["la suspensión todavía no cumple 30 días", vacante({}, { suspendidaAt: new Date("2026-11-03T15:00:00.000Z") })],
        ["la vacante ya se concluyó (cerrada, retirada o empresa desactivada)", vacante({ procesoConcluidoAt: new Date() })],
    ])("RN-EMP-09 no cierra nada si %s", async (_caso, fila) => {
        mocks.bloquearVacante.mockResolvedValue(fila);
        expect(await correr()).toEqual({ procesados: 0, fallidos: 0, omitidos: 1, incompleto: false });
        expect(mocks.tx.vacante.updateMany).not.toHaveBeenCalled();
        expect(mocks.responder).not.toHaveBeenCalled();
    });

    it("si la vacante cambió entre la lectura y la escritura, no responde a nadie y la anota como fallida", async () => {
        mocks.tx.vacante.updateMany.mockResolvedValue({ count: 0 });
        expect(await correr()).toEqual({ procesados: 0, fallidos: 1, omitidos: 0, incompleto: false });
        expect(mocks.responder).not.toHaveBeenCalled();
    });

    it("una vacante que falla se anota y no detiene a las demás", async () => {
        mocks.vacantes.mockReset();
        mocks.vacantes.mockResolvedValueOnce([{ id: 3 }, { id: 4 }]).mockResolvedValue([]);
        mocks.bloquearVacante.mockRejectedValueOnce(new Error("bloqueo")).mockResolvedValue(vacante({ id: 4 }));
        expect(await correr()).toEqual({ procesados: 1, fallidos: 1, omitidos: 0, incompleto: false });
    });
});
