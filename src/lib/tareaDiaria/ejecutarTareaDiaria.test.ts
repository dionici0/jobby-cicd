import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContextoTrabajo, ResultadoTrabajo } from "./lotes";

type Trabajo = (contexto: ContextoTrabajo) => Promise<ResultadoTrabajo>;

const mocks = vi.hoisted(() => ({
    contadores: vi.fn<Trabajo>(), registros: vi.fn<Trabajo>(), cuentas: vi.fn<Trabajo>(), vencidas: vi.fn<Trabajo>(), cierresLotes: vi.fn<Trabajo>(),
    recordatorios: vi.fn<Trabajo>(), cierresSinRespuesta: vi.fn<Trabajo>(), correos: vi.fn<Trabajo>(),
    constancias: vi.fn<Trabajo>(), cambiosCorreo: vi.fn<Trabajo>(), suspensiones: vi.fn<Trabajo>(), resumen: vi.fn<Trabajo>(),
}));
vi.mock("./contadoresVencidos", () => ({ borrarContadoresDeIntentosVencidos: mocks.contadores }));
vi.mock("./registrosSinVerificar", () => ({ purgarRegistrosSinVerificar: mocks.registros }));
vi.mock("./cuentasProgramadas", () => ({ borrarCuentasProgramadas: mocks.cuentas }));
vi.mock("./vacantesVencidas", () => ({ vencerVacantes: mocks.vencidas }));
vi.mock("./constanciasSinEnviar", () => ({ borrarConstanciasSinEnviar: mocks.constancias }));
vi.mock("./cambiosCorreoVencidos", () => ({ borrarCambiosCorreoVencidos: mocks.cambiosCorreo }));
vi.mock("./suspensionesVencidas", () => ({ cerrarVacantesDeSuspendidas: mocks.suspensiones }));
vi.mock("./resumenPostulaciones", () => ({ enviarResumenesDePostulaciones: mocks.resumen }));
vi.mock("./colas", () => ({
    procesarCierresPorLotes: mocks.cierresLotes, reintentarCorreos: mocks.correos,
}));
vi.mock("./candidatosSinRespuesta", () => ({
    enviarRecordatoriosSinRespuesta: mocks.recordatorios, cerrarPostulacionesSinRespuesta: mocks.cierresSinRespuesta,
}));

import { ejecutarTareaDiaria } from "./ejecutarTareaDiaria";

const ahora = new Date("2026-11-03T06:00:00.000Z");
const ok = (procesados = 1): ResultadoTrabajo => ({ procesados, fallidos: 0, omitidos: 0, incompleto: false });
const ORDEN = [
    // DEC-024 (KAN-41): sin `reservasVencidas`, ya no hay reservas de plaza
    // KAN-38: la CSF sin enviar a los 30 días (RN-EMP-12) y los cambios de correo sin confirmar (RN-EMP-16)
    "contadoresVencidos", "registrosSinVerificar", "cuentasProgramadas", "constanciasSinEnviar", "cambiosCorreoVencidos",
    // KAN-37: las postulaciones de una empresa con 30 días de suspensión (RN-EMP-09)
    "vacantesVencidas", "cierresPorLotes", "suspensionesVencidas", "recordatoriosSinRespuesta", "cierresSinRespuesta",
    // KAN-43: el resumen de postulaciones nuevas, después de los cierres y antes de los correos (RN-NOT-03)
    "resumenPostulaciones", "correos",
];

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    for (const trabajo of Object.values(mocks)) trabajo.mockResolvedValue(ok());
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("RN-NOT-09 ejecutarTareaDiaria", () => {
    it("RN-NOT-09 corre todos los trabajos con la fecha de Chetumal y deja los correos al final", async () => {
        const resumen = await ejecutarTareaDiaria(new Date("2026-11-04T04:30:00.000Z")); // 23:30 del día 3

        expect(Object.keys(resumen.trabajos)).toEqual(ORDEN);
        expect(resumen).toMatchObject({ ok: true, completa: true, fecha: "2026-11-03" });
        expect(mocks.registros.mock.calls[0][0].hoy).toBe("2026-11-03");
        const ultimoAntesDeCorreos = Math.max(...Object.entries(mocks)
            .filter(([nombre]) => nombre !== "correos")
            .map(([, trabajo]) => trabajo.mock.invocationCallOrder[0]));
        expect(mocks.correos.mock.invocationCallOrder[0]).toBeGreaterThan(ultimoAntesDeCorreos);
    });

    it("RN-NOT-09 si un trabajo falla, los demás corren igual y la respuesta no expone el error", async () => {
        mocks.vencidas.mockRejectedValue(new Error("Prisma: password=secreto"));
        mocks.recordatorios.mockResolvedValue({ procesados: 2, fallidos: 1, omitidos: 0, incompleto: false });

        const resumen = await ejecutarTareaDiaria(ahora);

        expect(resumen.ok).toBe(false);
        expect(resumen.trabajos.vacantesVencidas).toEqual({
            procesados: 0, fallidos: 0, omitidos: 0, incompleto: true, error: "No se pudo completar el trabajo.",
        });
        expect(resumen.trabajos.recordatoriosSinRespuesta.fallidos).toBe(1);
        expect(JSON.stringify(resumen)).not.toContain("secreto");
        for (const trabajo of Object.values(mocks)) expect(trabajo).toHaveBeenCalledOnce();
        expect(console.error).toHaveBeenCalledWith("[tarea-diaria] vacantesVencidas: el trabajo falló", expect.any(Error));
    });

    it("RN-NOT-09 guarda 10 de los 50 segundos para enviar los correos encolados", async () => {
        let agotadoParaTrabajos: boolean | undefined;
        let agotadoParaCorreos: boolean | undefined;
        mocks.cierresSinRespuesta.mockImplementation(async ({ presupuesto }) => {
            vi.advanceTimersByTime(45_000);
            agotadoParaTrabajos = presupuesto.agotado();
            return ok();
        });
        mocks.correos.mockImplementation(async ({ presupuesto }) => {
            agotadoParaCorreos = presupuesto.agotado();
            vi.advanceTimersByTime(6_000);
            expect(presupuesto.agotado()).toBe(true);
            return ok();
        });

        await ejecutarTareaDiaria(ahora);

        expect(agotadoParaTrabajos).toBe(true);
        expect(agotadoParaCorreos).toBe(false);
    });

    it("RN-NOT-09 si se agota el tiempo lo dice en la respuesta y en los logs; la siguiente corrida continúa", async () => {
        mocks.cierresSinRespuesta.mockResolvedValue({ procesados: 40, fallidos: 0, omitidos: 0, incompleto: true });

        const resumen = await ejecutarTareaDiaria(ahora);

        expect(resumen).toMatchObject({ ok: true, completa: false });
        expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("No terminó: cierresSinRespuesta"));
        expect(console.info).toHaveBeenCalledWith(
            expect.stringContaining("[tarea-diaria] 2026-11-03"), expect.stringContaining('"cierresSinRespuesta":{"procesados":40'),
        );
    });
});
