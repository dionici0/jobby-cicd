import type { OutboxEvento } from "@prisma/client";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    query: vi.fn(), update: vi.fn(), transaction: vi.fn(), post: vi.fn(),
    bloquear: vi.fn(), marker: vi.fn(), create: vi.fn(), revision: vi.fn(), send: vi.fn(), consulta: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {
    $transaction: mocks.transaction, outboxEvento: { updateMany: mocks.update },
} }));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.send }));
vi.mock("@/lib/postulaciones/transaccion", () => ({ bloquearPostulacion: mocks.bloquear }));

import { procesarOutboxEventos } from "./outboxProcessor";
import { claveAntiduplicados } from "@/lib/correo/zeptomail";

const tx = {
    $queryRaw: mocks.query, outboxEvento: { updateMany: mocks.update },
    postulacion: { findUnique: mocks.post },
    notificacion: { findFirst: mocks.marker, create: mocks.create },
    bandejaEstado: { upsert: mocks.revision },
    consultaSoporte: { findUnique: mocks.consulta },
};
type Mutation = {
    where: { id: number | { in: number[] }; estado: string; destinatarioEmail?: string; bloqueadoHasta?: { equals: Date; gt: Date } };
    data: Partial<OutboxEvento>;
};
let rows: OutboxEvento[];
function evento(overrides: Partial<OutboxEvento> = {}): OutboxEvento {
    return {
        id: 1, tipo: "ESTATUS_EMPRESA", postulacionId: null, destinatarioEmail: "snapshot@example.test",
        destinatarioNombre: "Snapshot", asunto: "Asunto guardado", titulo: "Titulo guardado",
        mensaje: "Mensaje guardado", enlace: "/empresa/vacantes", enlaceTexto: "Abrir",
        tipoColor: "SUCCESS", claveDeduplicacion: "evento:1", notBefore: new Date(0),
        estado: "PENDIENTE", intentos: 0, ultimoError: null, bloqueadoHasta: null,
        proveedorId: null, procesadoAt: null, createdAt: new Date(0), ...overrides,
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-05T12:00:00Z"));
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://joby.example.test");
    vi.stubEnv("ZEPTOMAIL_TOKEN", "clave-de-prueba");
    rows = [evento()];
    mocks.transaction.mockImplementation(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx));
    // This mock models eligibility/CAS, not PostgreSQL locking. Real concurrency belongs in integration tests.
    mocks.query.mockImplementation(async (strings: TemplateStringsArray, ...values: unknown[]) => {
        if (!strings.join("").includes("SKIP LOCKED")) return [{ id: values[0] }];
        const now = values[0];
        const filtro = values[2] as { strings: string[] };
        const limit = values[3];
        if (!(now instanceof Date) || typeof limit !== "number") throw new Error("Invalid claim parameters");
        const soloNuevos = filtro.strings.join("").includes("intentos = 0");
        return rows.filter((row) => row.estado === "PENDIENTE" && row.notBefore <= now && (!soloNuevos || row.intentos === 0) &&
            (!row.bloqueadoHasta || row.bloqueadoHasta <= now))
            .sort((a, b) => a.notBefore.getTime() - b.notBefore.getTime() || a.id - b.id)
            .slice(0, limit).map((row) => ({ ...row }));
    });
    mocks.update.mockImplementation(async ({ where, data }: Mutation) => {
        let count = 0;
        for (const row of rows) {
            const match = typeof where.id === "number" ? row.id === where.id : where.id.in.includes(row.id);
            if (!match || row.estado !== where.estado) continue;
            if (where.destinatarioEmail !== undefined && row.destinatarioEmail !== where.destinatarioEmail) continue;
            if (where.bloqueadoHasta && (!row.bloqueadoHasta ||
                row.bloqueadoHasta.getTime() !== where.bloqueadoHasta.equals.getTime() ||
                row.bloqueadoHasta <= where.bloqueadoHasta.gt)) continue;
            Object.assign(row, data);
            count++;
        }
        return { count };
    });
    mocks.bloquear.mockResolvedValue({ empresa: { usuarioId: 90, estatus_verificacion: "APROBADA", primeraAprobacionAt: null }, titulo: "Volatile title" });
    mocks.post.mockResolvedValue({ estatus: "ENVIADA", editableHasta: new Date(0) });
    mocks.marker.mockResolvedValue(null);
    mocks.send.mockResolvedValue({ success: true, id: "provider-1" });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("procesarOutboxEventos", () => {
    it("claims ordered rows with parameterized SKIP LOCKED and checks the bulk count", async () => {
        await procesarOutboxEventos(1000);
        const [strings, now, expiryNow, filtro, limit] = mocks.query.mock.calls[0];
        expect(filtro.strings.join("")).toBe("");
        expect(strings.join("")).toMatch(/ORDER BY "notBefore", id\s+LIMIT .* FOR UPDATE SKIP LOCKED/);
        expect(strings.join("")).toContain("estado = 'PENDIENTE'");
        expect(strings.join("").match(/::timestamptz AT TIME ZONE 'UTC'/g)).toHaveLength(2);
        expect(now).toEqual(new Date());
        expect(expiryNow).toEqual(now);
        expect(limit).toBe(100);
        expect(mocks.update.mock.calls[0][0].where).toEqual({ id: { in: [1] }, estado: "PENDIENTE" });
        mocks.update.mockResolvedValueOnce({ count: 0 });
        rows = [evento()];
        await expect(procesarOutboxEventos()).rejects.toThrow("Reclamacion incompleta");
    });

    it("RN-NOT-01 al momento (soloNuevos) toma solo los que nunca se intentaron; los reintentos quedan para la tarea diaria", async () => {
        rows = [evento({ id: 1, intentos: 0 }), evento({ id: 2, intentos: 1, claveDeduplicacion: "evento:2" })];
        expect(await procesarOutboxEventos(10, { soloNuevos: true })).toEqual({ procesados: 1, omitidos: 0, errores: 0 });
        expect(mocks.query.mock.calls[0][3].strings.join("")).toContain("AND intentos = 0");
        expect(rows.find((row) => row.id === 2)).toMatchObject({ estado: "PENDIENTE", intentos: 1 });
    });

    it("sin ninguna clave de correo no toca la cola: los correos esperan sin gastar intentos", async () => {
        vi.stubEnv("ZEPTOMAIL_TOKEN", "");
        vi.stubEnv("RESEND_API_KEY", "");
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(await procesarOutboxEventos()).toEqual({ procesados: 0, omitidos: 0, errores: 0 });
        expect(mocks.transaction).not.toHaveBeenCalled();
        expect(mocks.send).not.toHaveBeenCalled();
        expect(rows[0]).toMatchObject({ estado: "PENDIENTE", intentos: 0 });
    });

    it("con solo RESEND_API_KEY (respaldo) sí procesa la cola", async () => {
        vi.stubEnv("ZEPTOMAIL_TOKEN", "");
        vi.stubEnv("RESEND_API_KEY", "re_clave");
        expect(await procesarOutboxEventos()).toEqual({ procesados: 1, omitidos: 0, errores: 0 });
        expect(mocks.send).toHaveBeenCalledTimes(1);
    });

    it("parallel claim callbacks use disjoint mocked SQL results", async () => {
        mocks.query.mockResolvedValueOnce([evento()]).mockResolvedValueOnce([]);
        const results = await Promise.all([procesarOutboxEventos(), procesarOutboxEventos()]);
        expect(results.map((r) => r.procesados).sort()).toEqual([0, 1]);
        expect(mocks.send).toHaveBeenCalledTimes(1);
        expect(mocks.query.mock.calls.slice(0, 2).every(([sql]) => sql.join("").includes("SKIP LOCKED"))).toBe(true);
    });

    it.each([undefined, NaN, Infinity, -5, 2.9])("clamps batch size %s safely", async (limit) => {
        await procesarOutboxEventos(limit);
        expect(mocks.query.mock.calls[0][4]).toBe(limit === -5 ? 1 : limit === 2.9 ? 2 : 25);
    });

    // KAN-29: la ruta guardada va tal cual; `sendEmail` la arma con `urlDeLaApp()` y quita un botón que no lleve a Joby
    it("renews distinct fencing tokens and sends only the stored payload", async () => {
        expect(await procesarOutboxEventos()).toEqual({ procesados: 1, omitidos: 0, errores: 0 });
        expect(mocks.send).toHaveBeenCalledWith({
            to: "snapshot@example.test", subject: "Asunto guardado", title: "Titulo guardado",
            message: "Mensaje guardado", buttonText: "Abrir", buttonUrl: "/empresa/vacantes",
            type: "SUCCESS", idempotencyKey: claveAntiduplicados("joby-outbox:evento:1:snapshot@example.test"),
        });
        const mutations: Mutation[] = mocks.update.mock.calls.map(([mutation]) => mutation);
        expect(mutations).toHaveLength(4);
        for (let i = 1; i < mutations.length; i++) {
            expect(mutations[i].where.bloqueadoHasta?.equals).toEqual(mutations[i - 1].data.bloqueadoHasta);
            expect(mutations[i].where.estado).toBe("PENDIENTE");
            expect(mutations[i].where.bloqueadoHasta?.gt).toBeInstanceOf(Date);
        }
        expect(rows[0].estado).toBe("ENVIADO");
    });

    it.each(["expired", "lost", "cancelled"])("does not prepare or send if the claimed lease is %s", async (mode) => {
        rows = [evento({ tipo: "POSTULACION_DISPONIBLE", postulacionId: 8 })];
        mocks.query.mockImplementationOnce(async () => [evento()]);
        mocks.query.mockImplementationOnce(async () => {
            if (mode === "expired") vi.advanceTimersByTime(LEASE_DURATION);
            if (mode === "lost") rows[0].bloqueadoHasta = new Date(Date.now() + LEASE_DURATION * 2);
            if (mode === "cancelled") rows[0].estado = "OMITIDO";
            return [{ id: 1 }];
        });
        expect((await procesarOutboxEventos()).omitidos).toBe(1);
        expect(mocks.send).not.toHaveBeenCalled();
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.marker).not.toHaveBeenCalled();
        expect(rows[0].estado).toBe(mode === "cancelled" ? "OMITIDO" : "PENDIENTE");
    });

    it.each(["expired", "lost", "cancelled"])("ack cannot mutate a %s lease after network I/O", async (mode) => {
        mocks.send.mockImplementationOnce(async () => {
            if (mode === "expired" && rows[0].bloqueadoHasta) vi.setSystemTime(rows[0].bloqueadoHasta);
            if (mode === "lost") rows[0].bloqueadoHasta = new Date(Date.now() + LEASE_DURATION * 2);
            if (mode === "cancelled") { rows[0].estado = "OMITIDO"; rows[0].bloqueadoHasta = null; }
            return { success: true, id: "sent" };
        });
        expect(await procesarOutboxEventos()).toMatchObject({ procesados: 0, omitidos: 1, errores: 0 });
        expect(rows[0].proveedorId).toBeNull();
        expect(rows[0].estado).toBe(mode === "cancelled" ? "OMITIDO" : "PENDIENTE");
        if (mode === "lost") expect(rows[0].bloqueadoHasta).toEqual(new Date(Date.now() + LEASE_DURATION * 2));
    });

    it.each(["expired", "lost", "cancelled"])("failure cannot clear a %s lease or record stale attempts", async (mode) => {
        mocks.send.mockImplementationOnce(async () => {
            if (mode === "expired" && rows[0].bloqueadoHasta) vi.setSystemTime(rows[0].bloqueadoHasta);
            if (mode === "lost") rows[0].bloqueadoHasta = new Date(Date.now() + LEASE_DURATION * 2);
            if (mode === "cancelled") { rows[0].estado = "OMITIDO"; rows[0].bloqueadoHasta = null; }
            return { success: false, error: "Provider failure" };
        });
        expect(await procesarOutboxEventos()).toMatchObject({ procesados: 0, omitidos: 1, errores: 0 });
        expect(rows[0].intentos).toBe(0);
        expect(rows[0].ultimoError).toBeNull();
        expect(rows[0].notBefore).toEqual(new Date(0));
        if (mode === "lost") expect(rows[0].bloqueadoHasta).toEqual(new Date(Date.now() + LEASE_DURATION * 2));
        if (mode === "cancelled") expect(rows[0].estado).toBe("OMITIDO");
    });

    it("commits preparation before calling the provider", async () => {
        rows = [evento({ tipo: "CAMBIO_ESTATUS", postulacionId: 8 })];
        let transactionActive = false;
        mocks.transaction.mockImplementation(async (callback: (client: typeof tx) => Promise<unknown>) => {
            transactionActive = true;
            try { return await callback(tx); }
            finally { transactionActive = false; }
        });
        mocks.send.mockImplementationOnce(async () => {
            expect(transactionActive).toBe(false);
            expect(mocks.bloquear).toHaveBeenCalledTimes(1);
            return { success: true, id: "provider" };
        });
        expect((await procesarOutboxEventos()).procesados).toBe(1);
        expect(mocks.send).toHaveBeenCalledTimes(1);
    });

    it("checks cancellation after claim and locks the domain before the outbox", async () => {
        rows = [evento({ tipo: "POSTULACION_DISPONIBLE", postulacionId: 8 })];
        mocks.post.mockResolvedValue({ estatus: "CANCELADA", editableHasta: new Date(0) });
        expect((await procesarOutboxEventos()).omitidos).toBe(1);
        expect(mocks.bloquear.mock.invocationCallOrder[0]).toBeLessThan(mocks.query.mock.invocationCallOrder[1]);
        expect(rows[0].estado).toBe("OMITIDO");
        expect(mocks.send).not.toHaveBeenCalled();
        expect(mocks.create).not.toHaveBeenCalled();
    });

    it.each([
        ["con la gracia terminada", { estatus: "ENVIADA", editableHasta: new Date(0) }],
        ["todavía en su gracia", { estatus: "ENVIADA", editableHasta: new Date("2026-10-05T12:01:00Z") }],
        ["que ya recibió «No seleccionada»", { estatus: "RECHAZADA", editableHasta: new Date(0) }],
    ])("RN-NOT-03 descarta el correo de una postulación nueva que quedó en la cola, %s, sin aviso (DEC-053, KAN-43)", async (_caso, post) => {
        rows = [evento({ tipo: "POSTULACION_DISPONIBLE", postulacionId: 8 })];
        mocks.post.mockResolvedValue(post);
        expect(await procesarOutboxEventos()).toEqual({ procesados: 0, omitidos: 1, errores: 0 });
        expect(rows[0]).toMatchObject({
            estado: "OMITIDO", intentos: 0, ultimoError: "Las postulaciones nuevas se avisan en la campana y en el resumen diario.",
        });
        expect(mocks.send).not.toHaveBeenCalled();
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.revision).not.toHaveBeenCalled();
    });

    it.each([
        ["RECORDATORIO_ACREDITACION", "recordatorio-acreditacion-50-1"],
        ["INSIGNIA_OTORGADA", "insignia-otorgada-50-1"],
        ["CAMBIO_ESTATUS", "postulacion-estatus:8:EN_REVISION:3"],
        ["CAMBIO_ESTATUS", "postulacion-estatus:8:VISTA:2"],
    ])("RN-NOT-03 descarta un correo %s (%s) que quedó en la cola y ya no se manda (revisión de KAN-43)", async (tipo, claveDeduplicacion) => {
        rows = [evento({ tipo, claveDeduplicacion, postulacionId: tipo === "CAMBIO_ESTATUS" ? 8 : null })];
        expect(await procesarOutboxEventos()).toEqual({ procesados: 0, omitidos: 1, errores: 0 });
        expect(rows[0]).toMatchObject({ estado: "OMITIDO", ultimoError: "Este aviso ya no se manda por correo (KAN-43)." });
        expect(mocks.send).not.toHaveBeenCalled();
    });

    it("RN-NOT-03 «No seleccionada» sí sale por correo", async () => {
        rows = [evento({ tipo: "CAMBIO_ESTATUS", claveDeduplicacion: "postulacion-estatus:8:RECHAZADA:3", postulacionId: 8 })];
        expect(await procesarOutboxEventos()).toEqual({ procesados: 1, omitidos: 0, errores: 0 });
        expect(mocks.send).toHaveBeenCalledOnce();
    });

    it.each(["POSTULACION_DISPONIBLE", "CAMBIO_ESTATUS"])("omits %s when the application has disappeared", async (tipo) => {
        rows = [evento({ tipo, postulacionId: 8 })];
        mocks.bloquear.mockResolvedValue(null);
        expect((await procesarOutboxEventos()).omitidos).toBe(1);
        expect(mocks.send).not.toHaveBeenCalled();
    });

    it("reuses the provider key after an email failure", async () => {
        rows = [evento({ tipo: "CAMBIO_ESTATUS", postulacionId: 8 })];
        mocks.send.mockResolvedValueOnce({ success: false, error: "Provider unavailable" });
        expect((await procesarOutboxEventos()).errores).toBe(1);
        vi.setSystemTime(rows[0].notBefore);
        expect((await procesarOutboxEventos()).procesados).toBe(1);
        expect(mocks.send.mock.calls[0][0].idempotencyKey).toBe(mocks.send.mock.calls[1][0].idempotencyKey);
    });

    it("a crash after preparation does not count an attempt on reclaim", async () => {
        rows = [evento({ tipo: "CAMBIO_ESTATUS", postulacionId: 8 })];
        mocks.send.mockImplementationOnce(async () => {
            if (rows[0].bloqueadoHasta) vi.setSystemTime(rows[0].bloqueadoHasta);
            throw new Error("worker interrupted");
        });
        expect((await procesarOutboxEventos()).omitidos).toBe(1);
        expect((await procesarOutboxEventos()).procesados).toBe(1);
        expect(rows[0].intentos).toBe(0);
    });

    it.each([0, 1, 2, 3])("preserves exponential backoff and terminal fourth failure from %s attempts", async (intentos) => {
        rows = [evento({ intentos })];
        mocks.send.mockResolvedValueOnce({ success: false, error: "retry" });
        const now = Date.now();
        expect((await procesarOutboxEventos()).errores).toBe(1);
        expect(rows[0]).toMatchObject({ intentos: intentos + 1, estado: intentos === 3 ? "ERROR" : "PENDIENTE", bloqueadoHasta: null });
        expect(rows[0].notBefore.getTime()).toBe(now + Math.min(60, 3 ** (intentos + 1)) * 60000);
    });

    it.each(["ERROR", "success", "", "<script>"])("falls back safely from malformed color %s", async (tipoColor) => {
        rows = [evento({ tipoColor })];
        await procesarOutboxEventos();
        expect(mocks.send.mock.calls[0][0].type).toBe("INFO");
    });

    it("RN-NOT-09 un correo que falló se reenvía en la siguiente corrida diaria, no en la misma", async () => {
        rows = [evento({ tipo: "RECORDATORIO_SIN_RESPUESTA", claveDeduplicacion: "sin-respuesta:3:d15:2026-10-19" })];
        mocks.send.mockResolvedValueOnce({ success: false, error: "Provider unavailable" });
        expect(await procesarOutboxEventos(100)).toEqual({ procesados: 0, omitidos: 0, errores: 1 });
        expect(rows[0]).toMatchObject({ estado: "PENDIENTE", intentos: 1, ultimoError: "Provider unavailable" });

        expect(await procesarOutboxEventos(100)).toEqual({ procesados: 0, omitidos: 0, errores: 0 });

        vi.setSystemTime(new Date("2026-10-06T06:00:00Z"));
        expect(await procesarOutboxEventos(100)).toEqual({ procesados: 1, omitidos: 0, errores: 0 });
        expect(rows[0]).toMatchObject({ estado: "ENVIADO", ultimoError: null });
        expect(mocks.send).toHaveBeenCalledTimes(2);
        expect(mocks.send.mock.calls[0][0].idempotencyKey).toBe(mocks.send.mock.calls[1][0].idempotencyKey);
    });

    it("RN-EMP-16 si la empresa cambió su correo antes del envío, no sale al correo anterior", async () => {
        const update = mocks.update.getMockImplementation();
        mocks.update.mockImplementation(async (mutation: Mutation) => {
            if (mocks.update.mock.calls.length === 3) rows[0].destinatarioEmail = "nuevo@example.test";
            return update?.(mutation);
        });
        expect((await procesarOutboxEventos()).omitidos).toBe(1);
        expect(mocks.send).not.toHaveBeenCalled();
        expect(rows[0]).toMatchObject({ estado: "PENDIENTE", destinatarioEmail: "nuevo@example.test", intentos: 0 });
    });

    it("skips sending when ownership is lost immediately before network I/O", async () => {
        const update = mocks.update.getMockImplementation();
        mocks.update.mockImplementation(async (mutation: Mutation) => {
            if (mocks.update.mock.calls.length === 3) rows[0].estado = "OMITIDO";
            return update?.(mutation);
        });
        expect((await procesarOutboxEventos()).omitidos).toBe(1);
        expect(mocks.send).not.toHaveBeenCalled();
        expect(rows[0].estado).toBe("OMITIDO");
    });
});

const LEASE_DURATION = 120000;

describe("RN-NOT-10 correos de consultas del Centro de ayuda (KAN-44)", () => {
    const correoConsulta = (cambios: Partial<OutboxEvento> = {}) => evento({
        tipo: "CONSULTA_SOPORTE", claveDeduplicacion: "consulta-soporte:41:7", enlace: "/admin/consultas/41", ...cambios,
    });

    it("RN-NOT-10 una consulta pendiente manda su correo", async () => {
        rows = [correoConsulta()];
        mocks.consulta.mockResolvedValue({ atendidaAt: null });
        await procesarOutboxEventos();
        expect(mocks.consulta).toHaveBeenCalledWith({ where: { id: 41 }, select: { atendidaAt: true } });
        expect(mocks.send).toHaveBeenCalledTimes(1);
        expect(rows[0].estado).toBe("ENVIADO");
    });

    it("propuesta (revisión de KAN-44) el correo de una consulta ya atendida no sale", async () => {
        rows = [correoConsulta()];
        mocks.consulta.mockResolvedValue({ atendidaAt: new Date("2026-10-05T11:00:00Z") });
        await procesarOutboxEventos();
        expect(mocks.send).not.toHaveBeenCalled();
        expect(rows[0]).toMatchObject({ estado: "OMITIDO", ultimoError: "La consulta ya se atendió antes de que saliera el correo (KAN-44)." });
    });

    it("los demás correos no buscan consultas", async () => {
        await procesarOutboxEventos();
        expect(mocks.consulta).not.toHaveBeenCalled();
        expect(mocks.send).toHaveBeenCalledTimes(1);
    });
});
