import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = {
        $queryRaw: vi.fn(async () => []),
        $executeRaw: vi.fn(async () => 1),
        user: { findUnique: vi.fn(), updateMany: vi.fn() },
        postulacion: { findMany: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
        postulacionEvento: { create: vi.fn() },
        solicitudContacto: { updateMany: vi.fn() },
        notificacion: { create: vi.fn() },
        outboxEvento: { create: vi.fn(), updateMany: vi.fn() },
        vacante: { findMany: vi.fn(), updateMany: vi.fn() },
        trabajoCierre: { findFirst: vi.fn(), create: vi.fn() },
        bitacoraAdmin: { create: vi.fn() },
        admin: { findUnique: vi.fn(async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" })) },
    };
    return {
        tx,
        actor: vi.fn(),
        cuenta: vi.fn(),
        cascadas: vi.fn(),
        omitir: vi.fn(),
        lote: vi.fn(),
    };
});

vi.mock("@/lib/postulaciones/transaccion", async (original) => ({
    ...(await original<typeof import("@/lib/postulaciones/transaccion")>()),
    ejecutarTransaccionSeleccion: vi.fn(async (operacion: (tx: unknown) => unknown) => operacion(mocks.tx)),
    bloquearCuentaActor: mocks.actor,
}));
vi.mock("@/lib/postulaciones/cascadasCuenta", () => ({
    bloquearCuentaCascada: mocks.cuenta,
    bloquearCascadasCuenta: mocks.cascadas,
    omitirOutboxCuenta: mocks.omitir,
}));
vi.mock("@/lib/trabajos/procesarCierreVacante", () => ({
    CAUSA_EMPRESA_DESACTIVADA: "EMPRESA_DESACTIVADA",
    procesarLoteCierreVacante: mocks.lote,
}));

import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { desactivarCuenta, procesarCierresDesactivacion, reactivarCuenta } from "./desactivacion";

const ahora = new Date("2026-11-05T15:00:00Z");
const ADMIN = 1;

function estudiante(cambios: Record<string, unknown> = {}) {
    return {
        id: 7, correo: "ana@utchetumal.edu.mx", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" as const, updatedAt: new Date("2026-11-01"),
        estudiante: { id: 42 }, empresa: null, ...cambios,
    };
}
function empresa(cambios: Record<string, unknown> = {}) {
    return {
        id: 8, correo: "rh@acme.com", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, updatedAt: new Date("2026-11-01"),
        estudiante: null, empresa: { id: 5 }, ...cambios,
    };
}
function post(id: number, estatus: string) {
    return {
        id, estatus, version: 3,
        vacante: { id: 30, titulo: "Practicante de soporte", empresa: { usuarioId: 8, usuario: { correo: "rh@acme.com" } } },
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    mocks.actor.mockResolvedValue({ id: ADMIN, rol: "ADMIN", admin: { id: 1, esSuperAdmin: false } });
    mocks.cuenta.mockResolvedValue(estudiante());
    mocks.cascadas.mockResolvedValue([100, 101, 102]);
    mocks.tx.user.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.postulacion.findMany.mockResolvedValue([]);
    mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.vacante.findMany.mockResolvedValue([]);
    mocks.tx.vacante.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.trabajoCierre.create.mockImplementation(async ({ data }: { data: { vacanteId: number } }) => ({ id: 900 + data.vacanteId }));
});
afterEach(() => { vi.useRealTimers(); });

describe("desactivar una cuenta (RN-CTA-11, RN-CTA-10, DEC-011)", () => {
    it("RN-CTA-11 exige un motivo", async () => {
        await expect(desactivarCuenta(ADMIN, 7, "   ")).rejects.toThrow("Escribe el motivo de la desactivación.");
        expect(mocks.tx.user.updateMany).not.toHaveBeenCalled();
    });

    it("RN-CTA-10 desactiva, guarda motivo y admin, y corta todas sus sesiones al instante", async () => {
        await desactivarCuenta(ADMIN, 7, " Matrícula usurpada ");
        expect(mocks.actor).toHaveBeenCalledWith(mocks.tx, { usuarioId: ADMIN, rol: "ADMIN", exigirVerificado: false });
        expect(mocks.tx.user.updateMany).toHaveBeenCalledWith({
            where: { id: 7, estadoCuenta: "ACTIVA" as const, updatedAt: new Date("2026-11-01") },
            data: {
                estadoCuenta: "DESACTIVADA" as const, estadoCuentaAt: ahora, estadoCuentaMotivo: "Matrícula usurpada",
                estadoCuentaPorId: ADMIN, sesionVersion: { increment: 1 }, deletedAt: null, scheduledDeletionAt: null,
            },
        });
    });

    it("RN-ADM-07 desactivar una cuenta queda en la bitácora con quién, el motivo y el estado antes y después (DEC-050)", async () => {
        await desactivarCuenta(ADMIN, 7, " Matrícula usurpada ");
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "ADMIN", adminId: 1, actorNombre: "Rosa Díaz", accion: "CUENTA_DESACTIVADA", objetivoTipo: "ESTUDIANTE",
            objetivoId: 42, motivo: "Matrícula usurpada", antes: { estadoCuenta: "ACTIVA" }, despues: { estadoCuenta: "DESACTIVADA" },
        } });
    });

    it("DEC-011 si el estudiante había pedido su baja, la desactivación manda y cancela el borrado", async () => {
        mocks.cuenta.mockResolvedValue(estudiante({ estadoCuenta: "BAJA_SOLICITADA" as const }));
        await desactivarCuenta(ADMIN, 7, "Fraude");
        expect(mocks.tx.user.updateMany.mock.calls[0][0]).toMatchObject({
            where: { estadoCuenta: "BAJA_SOLICITADA" as const },
            data: { estadoCuenta: "DESACTIVADA" as const, deletedAt: null, scheduledDeletionAt: null },
        });
    });

    it.each([
        ["ya desactivada", estudiante({ estadoCuenta: "DESACTIVADA" as const }), "Esta cuenta ya está desactivada."],
        ["sin verificar", estudiante({ estadoCuenta: "PENDIENTE" as const }), "Esta cuenta todavía no verifica su correo; se borra sola a los 7 días."],
        ["de admin", estudiante({ rol: "ADMIN" }), "Solo se desactivan cuentas de estudiantes y empresas."],
        ["que no existe", null, "Solo se desactivan cuentas de estudiantes y empresas."],
    ])("RN-CTA-11 no desactiva una cuenta %s", async (_caso, cuenta, mensaje) => {
        mocks.cuenta.mockResolvedValue(cuenta);
        await expect(desactivarCuenta(ADMIN, 7, "Motivo")).rejects.toThrow(mensaje);
        expect(mocks.tx.user.updateMany).not.toHaveBeenCalled();
    });

    it("si la cuenta cambió a la vez, no deja nada a medias", async () => {
        mocks.tx.user.updateMany.mockResolvedValue({ count: 0 });
        await expect(desactivarCuenta(ADMIN, 7, "Motivo")).rejects.toBeInstanceOf(ErrorProcesoSeleccion);
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
    });

    it("RN-CTA-11 los correos que esperaban salir hacia la cuenta desactivada ya no se mandan", async () => {
        await desactivarCuenta(ADMIN, 7, "Motivo");
        expect(mocks.tx.outboxEvento.updateMany).toHaveBeenCalledWith({
            where: { destinatarioEmail: "ana@utchetumal.edu.mx", estado: { in: ["PENDIENTE", "ERROR"] } },
            data: { estado: "OMITIDO" },
        });
        // El aviso de la desactivación se encola después, así que sí sale
        expect(mocks.tx.outboxEvento.updateMany.mock.invocationCallOrder.at(-1)!)
            .toBeLessThan(mocks.tx.outboxEvento.create.mock.invocationCallOrder.at(-1)!);
    });

    it("RN-CTA-11 avisa a la persona por correo, sin el motivo", async () => {
        await desactivarCuenta(ADMIN, 7, "Acoso en comunidad");
        const correo = mocks.tx.outboxEvento.create.mock.calls.at(-1)![0].data;
        expect(correo).toMatchObject({ tipo: "ESTADO_CUENTA", destinatarioEmail: "ana@utchetumal.edu.mx", asunto: "Tu cuenta de Joby fue desactivada" });
        expect(correo.mensaje).toContain("comunícate con Vinculación de la UT Chetumal");
        expect(correo.mensaje).not.toContain("Acoso");
    });
});

describe("desactivar a un estudiante (RN-CTA-11, DEC-024)", () => {
    it("RN-CTA-11 sus postulaciones en proceso pasan a CANCELADA y la escuela firma el cambio", async () => {
        mocks.tx.postulacion.findMany.mockResolvedValue([post(100, "ENVIADA"), post(101, "EN_REVISION")]);
        await desactivarCuenta(ADMIN, 7, "Motivo");
        expect(mocks.tx.postulacion.findMany.mock.calls[0][0].where).toEqual({
            estudianteId: 42, estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION", "ACEPTADA"] },
        });
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledTimes(2);
        expect(mocks.tx.postulacion.updateMany.mock.calls[0][0]).toEqual({
            where: { id: 100, version: 3, estatus: "ENVIADA" },
            data: { estatus: "CANCELADA", motivoResolucion: "CUENTA_DESACTIVADA", canceladaAt: ahora, resueltaAt: ahora, version: { increment: 1 } },
        });
        expect(mocks.tx.postulacionEvento.create.mock.calls[0][0].data).toMatchObject({
            postulacionId: 100, secuencia: 4, tipo: "CANCELADA", actorRol: "ADMIN", actorId: ADMIN, estatusNuevo: "CANCELADA",
        });
        // Los correos que tenía pendientes sobre sus postulaciones ya no salen
        expect(mocks.omitir).toHaveBeenCalledWith(mocks.tx, [100, 101, 102]);
    });

    it("RN-CTA-11 DEC-024 si estaba seleccionado, la selección se conserva y se avisa a la empresa", async () => {
        mocks.tx.postulacion.findMany.mockResolvedValue([post(102, "ACEPTADA")]);
        await desactivarCuenta(ADMIN, 7, "Motivo");
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.notificacion.create.mock.calls[0][0].data).toMatchObject({
            usuarioId: 8, mensaje: "La persona que seleccionaste para «Practicante de soporte» ya no está disponible en Joby.",
        });
        expect(mocks.tx.outboxEvento.create.mock.calls[0][0].data).toMatchObject({ destinatarioEmail: "rh@acme.com", tipo: "ESTADO_CUENTA" });
        // La campana de la empresa se entera del aviso
        expect(mocks.tx.$executeRaw.mock.calls[0].slice(1)).toEqual([8]);
    });

    it("DEC-024 (KAN-41) ya no lee plazas: avisa a la empresa por cada selección", async () => {
        mocks.tx.postulacion.findMany.mockResolvedValue([post(103, "ACEPTADA"), post(104, "ACEPTADA")]);
        await desactivarCuenta(ADMIN, 7, "Motivo");
        expect(mocks.tx.postulacion.findMany.mock.calls[0][0].include).not.toHaveProperty("asignacionPlaza");
        expect(mocks.tx.notificacion.create).toHaveBeenCalledTimes(2);
    });

    it("RN-CTA-11 al desactivar una baja solicitada no se repite el aviso del seleccionado, que ya se dio con la baja", async () => {
        mocks.cuenta.mockResolvedValue({ ...(await mocks.cuenta()), estadoCuenta: "BAJA_SOLICITADA" });
        mocks.tx.postulacion.findMany.mockResolvedValue([post(102, "ACEPTADA")]);
        await desactivarCuenta(ADMIN, 7, "Motivo");
        expect(mocks.tx.notificacion.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.create.mock.calls.map(([arg]) => arg.data.claveDeduplicacion)).not.toContainEqual(expect.stringContaining("seleccion-no-disponible"));
    });

    it("no toca vacantes cuando se desactiva un estudiante", async () => {
        await desactivarCuenta(ADMIN, 7, "Motivo");
        expect(mocks.tx.vacante.findMany).not.toHaveBeenCalled();
    });
});

describe("desactivar a una empresa (RN-CTA-11, RN-EMP-09)", () => {
    beforeEach(() => mocks.cuenta.mockResolvedValue(empresa()));

    it("RN-CTA-11 cierra sus vacantes y deja un trabajo de cierre para las que tienen candidatos en proceso", async () => {
        mocks.tx.vacante.findMany.mockResolvedValue([
            { id: 30, procesoConcluidoAt: null, causaConclusion: null, cerrada_en: null, updatedAt: ahora },
            { id: 31, procesoConcluidoAt: null, causaConclusion: null, cerrada_en: new Date("2026-10-01"), updatedAt: ahora },
        ]);
        mocks.tx.postulacion.count.mockImplementation(async ({ where }: { where: { vacanteId: number } }) => where.vacanteId === 30 ? 3 : 0);
        const resultado = await desactivarCuenta(ADMIN, 8, "Empresa fraudulenta");
        expect(mocks.tx.vacante.updateMany).toHaveBeenCalledWith({
            where: { id: 30, empresaId: 5, updatedAt: ahora, procesoConcluidoAt: null },
            data: { estatus: "CERRADA", cerrada_en: ahora, procesoConcluidoAt: ahora, causaConclusion: "EMPRESA_DESACTIVADA" },
        });
        expect(mocks.tx.vacante.updateMany.mock.calls[1][0].data.cerrada_en).toEqual(new Date("2026-10-01"));
        expect(mocks.tx.trabajoCierre.create).toHaveBeenCalledOnce();
        expect(mocks.tx.trabajoCierre.create.mock.calls[0][0].data).toMatchObject({ vacanteId: 30, estado: "PENDIENTE", totalAfectadas: 3 });
        expect(resultado).toEqual({ trabajosCierre: [930] });
        expect(mocks.omitir).not.toHaveBeenCalled();
    });

    it("una vacante ya concluida por otra causa conserva su propio cierre", async () => {
        mocks.tx.vacante.findMany.mockResolvedValue([
            { id: 30, procesoConcluidoAt: ahora, causaConclusion: "CANCELADA_EMPRESA", cerrada_en: ahora, updatedAt: ahora },
        ]);
        expect(await desactivarCuenta(ADMIN, 8, "Motivo")).toEqual({ trabajosCierre: [] });
        expect(mocks.tx.vacante.updateMany).not.toHaveBeenCalled();
    });

    it("RN-CTA-11 si esa vacante tiene su cierre pendiente, se procesa de inmediato con los demás", async () => {
        mocks.tx.vacante.findMany.mockResolvedValue([
            { id: 30, procesoConcluidoAt: ahora, causaConclusion: "CANCELADA_EMPRESA", cerrada_en: ahora, updatedAt: ahora },
        ]);
        mocks.tx.trabajoCierre.findFirst.mockResolvedValue({ id: 77 });
        expect(await desactivarCuenta(ADMIN, 8, "Motivo")).toEqual({ trabajosCierre: [77] });
        expect(mocks.tx.trabajoCierre.create).not.toHaveBeenCalled();
        expect(mocks.tx.vacante.updateMany).not.toHaveBeenCalled();
    });

    it("RN-CTA-11 si alguien tiene la vacante ocupada, espera y reintenta antes de dejarla a la tarea diaria", async () => {
        mocks.lote
            .mockResolvedValueOnce({ procesados: 0, finalizado: false, busy: true })
            .mockResolvedValueOnce({ procesados: 4, finalizado: true });
        const proceso = procesarCierresDesactivacion([930]);
        await vi.advanceTimersByTimeAsync(1_000);
        await proceso;
        expect(mocks.lote).toHaveBeenCalledTimes(2);
    });

    it("si la vacante sigue ocupada tras los reintentos, la deja a la tarea diaria", async () => {
        mocks.lote.mockResolvedValue({ procesados: 0, finalizado: false, busy: true });
        const proceso = procesarCierresDesactivacion([930]);
        await vi.advanceTimersByTimeAsync(5_000);
        await proceso;
        expect(mocks.lote).toHaveBeenCalledTimes(4);
    });

    it("RN-CTA-11 procesa los cierres de inmediato, lote por lote, hasta terminar", async () => {
        mocks.lote.mockResolvedValueOnce({ procesados: 25, finalizado: false }).mockResolvedValueOnce({ procesados: 3, finalizado: true });
        await procesarCierresDesactivacion([930]);
        expect(mocks.lote).toHaveBeenCalledTimes(2);
        expect(mocks.lote).toHaveBeenCalledWith(25, 930);
    });

    it("si solo quedan postulaciones en sus 5 minutos de gracia, las deja para la tarea diaria", async () => {
        mocks.lote.mockResolvedValue({ procesados: 0, finalizado: false });
        await procesarCierresDesactivacion([930, 931]);
        expect(mocks.lote).toHaveBeenCalledTimes(2);
    });
});

describe("reactivar una cuenta (RN-CTA-11)", () => {
    it("RN-CTA-11 vuelve a estar activa, sin reabrir lo cerrado, y avisa por correo", async () => {
        mocks.cuenta.mockResolvedValue(estudiante({ estadoCuenta: "DESACTIVADA" as const }));
        await reactivarCuenta(ADMIN, 7, "Se aclaró el caso");
        expect(mocks.tx.user.updateMany).toHaveBeenCalledWith({
            where: { id: 7, estadoCuenta: "DESACTIVADA" as const, updatedAt: new Date("2026-11-01") },
            data: { estadoCuenta: "ACTIVA" as const, estadoCuentaAt: ahora, estadoCuentaMotivo: "Se aclaró el caso", estadoCuentaPorId: ADMIN },
        });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.vacante.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.create.mock.calls[0][0].data).toMatchObject({
            asunto: "Tu cuenta de Joby está activa de nuevo", enlace: expect.stringMatching(/\/login$/),
        });
    });

    it("RN-ADM-07 reactivar la cuenta de una empresa queda en su bitácora (DEC-050)", async () => {
        mocks.cuenta.mockResolvedValue(empresa({ estadoCuenta: "DESACTIVADA" as const }));
        await reactivarCuenta(ADMIN, 7, "Se aclaró el caso");
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "ADMIN", adminId: 1, actorNombre: "Rosa Díaz", accion: "CUENTA_REACTIVADA", objetivoTipo: "EMPRESA",
            objetivoId: 5, motivo: "Se aclaró el caso", antes: { estadoCuenta: "DESACTIVADA" }, despues: { estadoCuenta: "ACTIVA" },
        } });
    });

    it("una cuenta de admin no se reactiva por aquí", async () => {
        mocks.cuenta.mockResolvedValue(estudiante({ rol: "ADMIN", estadoCuenta: "DESACTIVADA" }));
        await expect(reactivarCuenta(ADMIN, 7, "")).rejects.toThrow("Esta cuenta no está desactivada.");
    });

    it("solo se reactiva una cuenta desactivada", async () => {
        await expect(reactivarCuenta(ADMIN, 7, "")).rejects.toThrow("Esta cuenta no está desactivada.");
        expect(mocks.tx.user.updateMany).not.toHaveBeenCalled();
    });
});
