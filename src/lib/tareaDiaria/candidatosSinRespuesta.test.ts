import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = {
        postulacion: { count: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
        user: { findUnique: vi.fn() },
        outboxEvento: { createMany: vi.fn(), create: vi.fn() },
        postulacionEvento: { create: vi.fn() },
        notificacion: { create: vi.fn(), createMany: vi.fn() },
        bandejaEstado: { upsert: vi.fn() },
        solicitudContacto: { updateMany: vi.fn() },
        vacante: { findUnique: vi.fn() },
        $executeRaw: vi.fn(),
        $queryRaw: vi.fn(),
    };
    return {
        tx, vacantes: vi.fn(), postulaciones: vi.fn(), bloquearVacante: vi.fn(), bloquearPostulacion: vi.fn(),
        transaccion: vi.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)),
    };
});
vi.mock("@/lib/prisma", () => ({ prisma: {
    vacante: { findMany: mocks.vacantes }, postulacion: { findMany: mocks.postulaciones },
} }));
vi.mock("@/lib/postulaciones/transaccion", () => ({
    ErrorProcesoSeleccion: class extends Error {}, ejecutarTransaccionSeleccion: mocks.transaccion,
    bloquearVacante: mocks.bloquearVacante, bloquearPostulacion: mocks.bloquearPostulacion,
}));

import { encodeId } from "@/lib/utils/hash";
import {
    MENSAJE_CIERRE_SIN_RESPUESTA, cerrarPostulacionesSinRespuesta, claveRecordatorio, enviarRecordatoriosSinRespuesta,
    marcaRecordatorio,
} from "./candidatosSinRespuesta";

const hoy = "2026-11-03";
const ahora = new Date("2026-11-03T06:10:00.000Z"); // 01:10 en Chetumal
const presupuesto = { agotado: () => false };
const MENSAJE_EXACTO = "La convocatoria terminó sin una respuesta de la empresa. Te invitamos a seguir postulando";

function vacante(fechaLimite: string, cambios: Record<string, unknown> = {}) {
    return {
        id: 3, empresaId: 2, titulo: "Desarrollador Junior", estatus: "VENCIDA", procesoConcluidoAt: null,
        fecha_limite: new Date(`${fechaLimite}T00:00:00.000Z`),
        empresa: { usuarioId: 70, nombre_comercial: "Hotel Caribe", estatus_verificacion: "APROBADA" }, ...cambios,
    };
}

function postulacion(id: number, cambios: Record<string, unknown> = {}) {
    return {
        id, vacanteId: 3, estatus: "VISTA", version: 4, editableHasta: new Date("2026-10-01T00:00:00.000Z"),
        estudiante: { nombre: "Ana", apellidoPaterno: "Pérez", usuario: { id: 20 + id, correo: `ana${id}@utchetumal.edu.mx` } },
        ...cambios,
    };
}

/** Simula el índice único de `OutboxEvento.claveDeduplicacion`. */
let claves: Set<string>;

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    claves = new Set();
    mocks.transaccion.mockImplementation(async (operacion) => operacion(mocks.tx));
    mocks.tx.outboxEvento.createMany.mockImplementation(async ({ data }: { data: { claveDeduplicacion: string }[] }) => {
        const nuevos = data.filter((evento) => !claves.has(evento.claveDeduplicacion));
        nuevos.forEach((evento) => claves.add(evento.claveDeduplicacion));
        return { count: nuevos.length };
    });
    mocks.tx.user.findUnique.mockResolvedValue({ correo: "rh@hotelcaribe.mx" });
    mocks.tx.vacante.findUnique.mockResolvedValue({ empresa: { usuarioId: 70 } });
    mocks.tx.postulacion.count.mockResolvedValue(4);
    mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.solicitudContacto.updateMany.mockResolvedValue({ count: 0 });
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("marcaRecordatorio", () => {
    it.each([[14, null], [15, 15], [26, 15], [27, 27], [29, 27], [30, null]])("RN-VAC-07 día %i → %s", (dias, marca) => {
        expect(marcaRecordatorio(dias)).toBe(marca);
    });
});

describe("RN-VAC-07 recordatorios a la empresa por candidatos sin respuesta", () => {
    const correr = () => enviarRecordatoriosSinRespuesta({ hoy, presupuesto });

    function conVacante(datos: ReturnType<typeof vacante>) {
        mocks.vacantes.mockResolvedValue([{ id: datos.id }]);
        mocks.bloquearVacante.mockResolvedValue(datos);
    }

    it("RN-VAC-07 busca vacantes con pendientes entre 15 y 29 días después de su fecha límite", async () => {
        mocks.vacantes.mockResolvedValue([]);
        await correr();
        expect(mocks.vacantes).toHaveBeenCalledWith({
            where: {
                id: { gt: 0 },
                estatus: { in: ["ABIERTA", "PAUSADA", "VENCIDA"] },
                procesoConcluidoAt: null,
                fecha_limite: { gte: new Date("2026-10-05T00:00:00.000Z"), lt: new Date("2026-10-20T00:00:00.000Z") },
                postulaciones: { some: { estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION"] } } },
                // KAN-37: una empresa suspendida no puede ver a sus candidatos
                empresa: { estatus_verificacion: { not: "SUSPENDIDA" } },
            },
            select: { id: true }, orderBy: { id: "asc" }, take: 100,
        });
    });

    it("RN-VAC-07 RN-EMP-07 a una empresa suspendida no le llega el recordatorio: no puede ver a sus candidatos", async () => {
        conVacante(vacante("2026-10-19", { empresa: { usuarioId: 70, nombre_comercial: "Hotel Caribe", estatus_verificacion: "SUSPENDIDA" } }));
        expect(await correr()).toEqual({ procesados: 0, fallidos: 0, omitidos: 1, incompleto: false });
        expect(mocks.tx.outboxEvento.createMany).not.toHaveBeenCalled();
    });

    it("RN-VAC-07 a los 15 días la empresa recibe el correo, y si la tarea corre otra vez no llega otro", async () => {
        conVacante(vacante("2026-10-19"));

        expect(await correr()).toEqual({ procesados: 1, fallidos: 0, omitidos: 0, incompleto: false });
        expect(await correr()).toEqual({ procesados: 0, fallidos: 0, omitidos: 1, incompleto: false });

        expect(claves).toEqual(new Set(["sin-respuesta:3:d15:2026-10-19"]));
        const [{ data: [correo], skipDuplicates }] = mocks.tx.outboxEvento.createMany.mock.calls[0];
        expect(skipDuplicates).toBe(true);
        expect(correo).toMatchObject({
            tipo: "RECORDATORIO_SIN_RESPUESTA", postulacionId: null, destinatarioEmail: "rh@hotelcaribe.mx",
            asunto: "Tienes 4 candidatos sin respuesta en «Desarrollador Junior»",
            enlace: `/empresa/candidatos/${encodeId(3)}`, estado: "PENDIENTE",
        });
        expect(correo.mensaje).toContain("19 de octubre de 2026");
        expect(correo.mensaje).toContain("18 de noviembre de 2026");
        // DEC-053 (KAN-43): también en la campana de la empresa, una sola vez aunque la tarea corra otra vez
        expect(mocks.tx.notificacion.createMany).toHaveBeenCalledExactlyOnceWith({ data: [{
            usuarioId: 70, tipo: "GENERAL", titulo: "Candidatos sin respuesta", enlace: `/empresa/candidatos/${encodeId(3)}`,
            mensaje: 'Tienes 4 candidatos sin respuesta en «Desarrollador Junior». Si no les respondes, el 18 de noviembre de 2026 Joby cerrará esas postulaciones como «No seleccionada».',
        }] });
        expect(mocks.tx.postulacion.count).toHaveBeenCalledWith({
            where: { vacanteId: 3, estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION"] }, editableHasta: { lte: ahora } },
        });
        // Revisión de KAN-43: la cuenta de la empresa se bloquea antes que su Empresa y su Vacante, como en la desactivación
        expect(mocks.tx.$queryRaw.mock.calls[0][0].join("?")).toBe('SELECT id FROM "User" WHERE id = ? FOR SHARE');
        expect(mocks.tx.$queryRaw.mock.calls[0][1]).toBe(70);
        expect(mocks.tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(mocks.bloquearVacante.mock.invocationCallOrder[0]);
    });

    it("RN-VAC-07 a los 27 días (3 antes del cierre) envía el segundo recordatorio con su propia clave", async () => {
        claves.add("sin-respuesta:3:d15:2026-10-07");
        conVacante(vacante("2026-10-07"));
        mocks.tx.postulacion.count.mockResolvedValue(1);

        expect(await correr()).toMatchObject({ procesados: 1 });

        expect(claves.has("sin-respuesta:3:d27:2026-10-07")).toBe(true);
        expect(mocks.tx.outboxEvento.createMany.mock.calls[0][0].data[0].asunto)
            .toBe("Tienes 1 candidato sin respuesta en «Desarrollador Junior»");
    });

    it("RN-VAC-07 si la tarea no corrió el día 15, se envía el recordatorio en la primera corrida posterior", async () => {
        conVacante(vacante("2026-10-16")); // día 18
        expect(await correr()).toMatchObject({ procesados: 1 });
        expect(claves.has("sin-respuesta:3:d15:2026-10-16")).toBe(true);
    });

    it("RN-VAC-07 si la empresa extiende la vacante, los recordatorios usan la nueva fecha límite", async () => {
        claves.add(claveRecordatorio(3, 15, "2026-09-20")); // recordatorio de la fecha anterior
        conVacante(vacante("2026-10-19"));
        expect(await correr()).toMatchObject({ procesados: 1 });
        expect(claves.has("sin-respuesta:3:d15:2026-10-19")).toBe(true);
    });

    it("RN-VAC-07 no envía nada si al bloquear ya no hay pendientes, la vacante se extendió o se cerró", async () => {
        conVacante(vacante("2026-10-19"));
        mocks.tx.postulacion.count.mockResolvedValueOnce(0);
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });

        mocks.bloquearVacante.mockResolvedValueOnce(vacante("2026-11-20", { estatus: "ABIERTA" }));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });

        mocks.bloquearVacante.mockResolvedValueOnce(vacante("2026-10-19", { estatus: "CERRADA" }));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });

        expect(mocks.tx.outboxEvento.createMany).not.toHaveBeenCalled();
    });

    it("RN-VAC-07 el plazo no se detiene si la empresa está en revisión", async () => {
        conVacante(vacante("2026-10-19", {
            empresa: { usuarioId: 70, nombre_comercial: "Hotel Caribe", estatus_verificacion: "EN_REVISION" },
        }));
        expect(await correr()).toMatchObject({ procesados: 1 });
    });
});

describe("RN-VAC-07 cierre a los 30 días de las postulaciones sin respuesta", () => {
    const correr = () => cerrarPostulacionesSinRespuesta({ hoy, presupuesto });
    let posts: Map<number, ReturnType<typeof postulacion>>;

    function usar(datosVacante: ReturnType<typeof vacante>, ...lista: ReturnType<typeof postulacion>[]) {
        posts = new Map(lista.map((p) => [p.id, p]));
        mocks.postulaciones.mockResolvedValue(lista.map(({ id }) => ({ id })));
        mocks.bloquearPostulacion.mockResolvedValue(datosVacante);
        mocks.tx.postulacion.findUnique.mockImplementation(async ({ where }: { where: { id: number } }) => posts.get(where.id) ?? null);
    }

    it("RN-VAC-07 busca las pendientes de vacantes con 30 días o más desde su fecha límite", async () => {
        mocks.postulaciones.mockResolvedValue([]);
        await correr();
        expect(mocks.postulaciones).toHaveBeenCalledWith({
            where: {
                id: { gt: 0 },
                estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION"] },
                vacante: {
                    estatus: { in: ["ABIERTA", "PAUSADA", "VENCIDA"] }, procesoConcluidoAt: null,
                    fecha_limite: { lt: new Date("2026-10-05T00:00:00.000Z") },
                },
            },
            select: { id: true }, orderBy: { id: "asc" }, take: 100,
        });
    });

    it("RN-VAC-07 DEC-050 a los 30 días pasan a No seleccionada con el mensaje de Joby, el aviso y el correo, como «Sistema»", async () => {
        usar(vacante("2026-10-04"), postulacion(11), postulacion(12, { estatus: "EN_REVISION", version: 7 }));

        expect(await correr()).toEqual({ procesados: 2, fallidos: 0, omitidos: 0, incompleto: false });

        expect(MENSAJE_CIERRE_SIN_RESPUESTA).toBe(MENSAJE_EXACTO);
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledWith({
            where: { id: 11, vacanteId: 3, version: 4, estatus: "VISTA", editableHasta: { lte: ahora } },
            data: { estatus: "RECHAZADA", motivoResolucion: "SIN_RESPUESTA_EMPRESA", resueltaAt: ahora, version: { increment: 1 } },
        });
        expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: {
            postulacionId: 11, secuencia: 5, tipo: "RECHAZADA", actorRol: "SISTEMA", actorId: null,
            estatusAnterior: "VISTA", estatusNuevo: "RECHAZADA", mensajePublico: MENSAJE_EXACTO,
            // HZ-67: el estudiante lo ve como «Aviso de Joby»
            autorMensaje: "JOBY", createdAt: ahora,
        } });
        expect(mocks.tx.notificacion.create).toHaveBeenCalledWith({ data: {
            usuarioId: 31, tipo: "GENERAL", titulo: 'Convocatoria terminada: "Desarrollador Junior"',
            mensaje: MENSAJE_EXACTO, enlace: "/mis-postulaciones",
        } });
        expect(mocks.tx.$executeRaw).toHaveBeenCalledTimes(2);
        expect(mocks.tx.outboxEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({
            tipo: "CAMBIO_ESTATUS", postulacionId: 11, destinatarioEmail: "ana11@utchetumal.edu.mx",
            claveDeduplicacion: "sin-respuesta:3:d30:2026-10-04:11", estado: "PENDIENTE",
            mensaje: expect.stringContaining(MENSAJE_EXACTO),
        }) });
        expect(mocks.tx.solicitudContacto.updateMany).toHaveBeenCalledWith({
            where: { postulacionId: 11, estatus: "PENDIENTE" }, data: { estatus: "EXPIRADA", respondidaAt: ahora },
        });
        expect(mocks.bloquearPostulacion.mock.invocationCallOrder[0]).toBeLessThan(mocks.tx.postulacion.findUnique.mock.invocationCallOrder[0]);
    });

    it("RN-VAC-07 si la empresa extendió la vacante antes del día 30, el plazo se reinicia y no cierra", async () => {
        usar(vacante("2026-11-20", { estatus: "ABIERTA" }), postulacion(11));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });

        usar(vacante("2026-10-10"), postulacion(11)); // nueva fecha límite, día 24
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });

        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
    });

    it("RN-VAC-07 las ya cerradas siguen cerradas y una segunda corrida no duplica nada", async () => {
        usar(vacante("2026-10-04"), postulacion(11));
        expect(await correr()).toMatchObject({ procesados: 1 });
        posts.set(11, postulacion(11, { estatus: "RECHAZADA", version: 5 }));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledOnce();
        expect(mocks.tx.outboxEvento.create).toHaveBeenCalledOnce();
        expect(mocks.tx.notificacion.create).toHaveBeenCalledOnce();
    });

    it("RN-VAC-07 no cierra una vacante concluida por la empresa ni una postulación en su gracia", async () => {
        usar(vacante("2026-10-04", { procesoConcluidoAt: ahora, estatus: "CERRADA" }), postulacion(11));
        expect(await correr()).toMatchObject({ omitidos: 1 });

        usar(vacante("2026-10-04"), postulacion(11, { editableHasta: new Date(ahora.getTime() + 60_000) }));
        expect(await correr()).toMatchObject({ omitidos: 1 });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("RN-VAC-07 si una postulación falla, las demás se cierran igual", async () => {
        usar(vacante("2026-10-04"), postulacion(11), postulacion(12));
        mocks.tx.postulacion.updateMany.mockResolvedValueOnce({ count: 0 });

        expect(await correr()).toEqual({ procesados: 1, fallidos: 1, omitidos: 0, incompleto: false });
        expect(mocks.tx.outboxEvento.create).toHaveBeenCalledOnce();
        expect(mocks.tx.outboxEvento.create.mock.calls[0][0].data.postulacionId).toBe(12);
        expect(console.error).toHaveBeenCalledWith("[tarea-diaria] cierresSinRespuesta: falló el elemento 11", expect.any(Error));
    });
});
