import { Prisma, RolUsuario, type Postulacion, type User } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Operacion = (tx: Prisma.TransactionClient) => Promise<unknown>;
type Opciones = { isolationLevel: Prisma.TransactionIsolationLevel; maxWait: number; timeout: number };

const mocks = await vi.hoisted(async () => {
    const { PrismaClient } = await import("@prisma/client");
    // El cliente proporciona los tipos completos; todas las operaciones usadas quedan interceptadas.
    const tx = new PrismaClient();
    return {
        tx,
        transaction: vi.fn<(operacion: Operacion, opciones: Opciones) => Promise<unknown>>(),
        session: vi.fn<typeof import("@/lib/session").getSession>(),
        query: vi.spyOn(tx, "$queryRaw"),
        user: vi.spyOn(tx.user, "findUnique"),
        vacante: vi.spyOn(tx.vacante, "findUnique"),
        postulacion: vi.spyOn(tx.postulacion, "findUnique"),
        write: vi.spyOn(tx.postulacion, "updateMany"),
    };
});

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));

import {
    bloquearCuentaActor, bloquearPostulacion, bloquearVacante, ejecutarTransaccionSeleccion, ErrorProcesoSeleccion,
    esAbortoRecuperable,
} from "./transaccion";

const ahora = new Date("2026-10-04T12:00:00Z");
const usuario: User & Awaited<ReturnType<typeof bloquearCuentaActor>> = {
    id: 7, correo: "actor@example.test", password_hash: "unused", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, estadoCuentaAt: new Date("2026-01-01T00:00:00Z"), estadoCuentaMotivo: null, estadoCuentaPorId: null, sesionVersion: 0,
    deletedAt: null, verifiedAt: ahora, otpCode: null, otpExpiresAt: null, ultimo_reenvio_at: null,
    intentos_reenvio: 0, intentos_otp_fallidos: 0, scheduledDeletionAt: null, aceptaTerminos: true,
    terminosAceptadosAt: ahora, aceptaNotificacionesEmpleo: false, createdAt: ahora, updatedAt: ahora,
    empresa: { id: 20 }, estudiante: null, admin: null,
};
const vacante: NonNullable<Awaited<ReturnType<typeof bloquearVacante>>> = {
    id: 10, empresaId: 20, titulo: "Practicas", descripcion: "Oferta", tipo_contrato: "ESTADIA",
    modalidad: "PRESENCIAL", estado: null, municipio: null, horario: null,
    habilidades_req: [], idiomas_req: [], sueldo_min: null, sueldo_max: null,
    estatus: "ABIERTA", fecha_limite: null, cerrada_en: null, numPosiciones: 2,
    procesoConcluidoAt: null, causaConclusion: null, createdAt: ahora, updatedAt: ahora,
    empresa: {
        id: 20, usuarioId: 7, nombre_comercial: "Empresa", descripcion: null, logo_url: null,
        banner_url: null, sitio_web: null, enlaces: null, razon_social: null, rfc: null,
        estado: null, municipio: null, nombre: "Reclutador", apellidoPaterno: "Perez",
        apellidoMaterno: null, cargo_contacto: "RRHH", telefono_contacto: null,
        contactoAutorizado: true, contactoAutorizadoAt: ahora, fotos_empresa: [],
        estatus_verificacion: "APROBADA", motivo_rechazo: null, primeraAprobacionAt: null, estatusAntesDeSuspension: null, suspendidaAt: null, solicitudEnviadaAt: null, resumenPostulacionesHasta: null, createdAt: ahora, updatedAt: ahora,
    },
};
const postulacion: Postulacion = {
    id: 30, vacanteId: 10, estudianteId: 40, estatus: "ACEPTADA", editableHasta: ahora,
    version: 1, primeraVistaAt: ahora, resueltaAt: ahora, canceladaAt: null,
    cvArchivoId: null, perfil_snapshot: null, vacante_snapshot: null,
    motivoResolucion: null, createdAt: ahora, updatedAt: ahora,
};

function errorPrisma(code: string, sqlCode?: string) {
    return new Prisma.PrismaClientKnownRequestError("Aborto de prueba", {
        code, clientVersion: "6.19.2", ...(sqlCode === undefined ? {} : { meta: { code: sqlCode } }),
    });
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    mocks.transaction.mockImplementation(async (operacion) => operacion(mocks.tx));
    mocks.query.mockResolvedValue([]);
    mocks.user.mockResolvedValue(usuario);
    mocks.vacante.mockResolvedValue(vacante);
    mocks.postulacion.mockResolvedValue(postulacion);
    mocks.write.mockResolvedValue({ count: 1 });
});
afterEach(() => vi.useRealTimers());

describe("ejecutarTransaccionSeleccion", () => {
    it("devuelve el resultado sin duplicar una escritura exitosa y conserva las opciones", async () => {
        const resultado = { success: true };
        const operacion = vi.fn(async (tx: Prisma.TransactionClient) => {
            await tx.postulacion.updateMany({ where: { id: 30 }, data: { version: { increment: 1 } } });
            return resultado;
        });

        expect(await ejecutarTransaccionSeleccion(operacion)).toBe(resultado);
        expect(operacion).toHaveBeenCalledOnce();
        expect(operacion.mock.calls[0][0]).toBe(mocks.tx);
        expect(mocks.write).toHaveBeenCalledOnce();
        expect(mocks.transaction).toHaveBeenCalledExactlyOnceWith(operacion, {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 10000, timeout: 20000,
        });
        expect(mocks.session).not.toHaveBeenCalled();
    });

    it.each([
        ["P2034", undefined], ["P2010", "40P01"], ["P2010", "40001"],
    ])("reutiliza el callback solo tras aborto elegible %s/%s sin duplicar el commit", async (code, sqlCode) => {
        const error = errorPrisma(code, sqlCode);
        const confirmadas: number[] = [];
        let intentos = 0;
        mocks.transaction.mockImplementation(async (operacion) => {
            const inicio = mocks.write.mock.calls.length;
            const resultado = await operacion(mocks.tx);
            const pendientes = mocks.write.mock.calls.slice(inicio).map(([args]) => args.where?.id);
            intentos++;
            // Los dos primeros intentos abortan: sus escrituras no se confirman.
            if (intentos < 3) throw error;
            for (const id of pendientes) {
                expect(id).toBe(30);
                if (typeof id === "number") confirmadas.push(id);
            }
            return resultado;
        });
        const operacion = vi.fn(async (tx: Prisma.TransactionClient) => {
            await tx.postulacion.updateMany({ where: { id: 30 }, data: { version: { increment: 1 } } });
            return "confirmado";
        });

        const promesa = ejecutarTransaccionSeleccion(operacion);
        const comprobacion = expect(promesa).resolves.toBe("confirmado");
        await vi.runAllTimersAsync();
        await comprobacion;

        expect(operacion).toHaveBeenCalledTimes(3);
        expect(mocks.transaction).toHaveBeenCalledTimes(3);
        expect(mocks.write).toHaveBeenCalledTimes(3);
        expect(confirmadas).toEqual([30]);
        for (const [callback, opciones] of mocks.transaction.mock.calls) {
            expect(callback).toBe(operacion);
            expect(opciones).toEqual({ isolationLevel: "ReadCommitted", maxWait: 10000, timeout: 20000 });
        }
    });

    it.each([
        ["P2034", undefined], ["P2010", "40P01"], ["P2010", "40001"],
    ])("propaga el ultimo aborto %s/%s tras exactamente tres callbacks", async (code, sqlCode) => {
        const errores = [errorPrisma(code, sqlCode), errorPrisma(code, sqlCode), errorPrisma(code, sqlCode)];
        let intento = 0;
        mocks.transaction.mockImplementation(async (operacion) => {
            await operacion(mocks.tx);
            throw errores[intento++];
        });
        const operacion = vi.fn(async () => "resultado abortado");
        const comprobacion = expect(ejecutarTransaccionSeleccion(operacion)).rejects.toBe(errores[2]);
        await vi.runAllTimersAsync();
        await comprobacion;
        expect(operacion).toHaveBeenCalledTimes(3);
        expect(mocks.transaction).toHaveBeenCalledTimes(3);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("HZ-104 reintenta el interbloqueo que Prisma entrega sin código (dentro de un create)", async () => {
        const interbloqueo = new Prisma.PrismaClientUnknownRequestError(
            'Invalid `prisma.notificacion.create()` invocation: Error occurred during query execution: ConnectorError(ConnectorError { kind: QueryError(PostgresError { code: "40P01", message: "deadlock detected" }) })',
            { clientVersion: "6.19.2" },
        );
        let intentos = 0;
        mocks.transaction.mockImplementation(async (operacion) => {
            const resultado = await operacion(mocks.tx);
            if (++intentos < 2) throw interbloqueo;
            return resultado;
        });
        const operacion = vi.fn(async () => "confirmado");

        const comprobacion = expect(ejecutarTransaccionSeleccion(operacion)).resolves.toBe("confirmado");
        await vi.runAllTimersAsync();
        await comprobacion;
        expect(operacion).toHaveBeenCalledTimes(2);
    });

    it("HZ-104 reconoce los abortos recuperables por su código, venga como venga", () => {
        expect(esAbortoRecuperable(errorPrisma("P2034"))).toBe(true);
        expect(esAbortoRecuperable(errorPrisma("P2010", "40001"))).toBe(true);
        expect(esAbortoRecuperable(new Prisma.PrismaClientUnknownRequestError('PostgresError { code: "40001", message: "could not serialize access" }', { clientVersion: "6" }))).toBe(true);
        expect(esAbortoRecuperable(new Prisma.PrismaClientUnknownRequestError('PostgresError { code: "23505", message: "duplicate key" }', { clientVersion: "6" }))).toBe(false);
        expect(esAbortoRecuperable(new Error("40P01"))).toBe(false);
        // Un dato del usuario que se parezca al código no cuenta: solo el `code` del error de PostgreSQL
        expect(esAbortoRecuperable(new Prisma.PrismaClientUnknownRequestError('PostgresError { code: "23505", detail: "Key (folio)=(40001) already exists." }', { clientVersion: "6" }))).toBe(false);
    });

    it.each([
        new ErrorProcesoSeleccion("Capacidad agotada"), errorPrisma("P2002"),
        errorPrisma("P2010", "23505"), errorPrisma("P2010"),
        new Error("P2034"), { code: "P2034" },
    ])("no reintenta errores de negocio, unicidad ni errores no elegibles: %s", async (error) => {
        const operacion = vi.fn(async () => { throw error; });
        await expect(ejecutarTransaccionSeleccion(operacion)).rejects.toBe(error);
        expect(operacion).toHaveBeenCalledOnce();
        expect(mocks.transaction).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe("bloqueos del protocolo", () => {
    it("bloquea actor y ruta de la postulación en orden antes de leer permisos y estado", async () => {
        const actor = await bloquearCuentaActor(mocks.tx, { usuarioId: 7, rol: "EMPRESA" });
        const resultado = await bloquearPostulacion(mocks.tx, 30);
        const leerEstado = vi.fn(async () => ({ estatus: "ACEPTADA" }));
        await leerEstado();

        expect(actor).toBe(usuario);
        expect(resultado).toBe(vacante);
        const locks = mocks.query.mock.calls.map(([sql, ...parametros]) => ({ sql: Array.isArray(sql) ? sql.join("?") : sql, parametros }));
        expect(locks).toEqual([
            { sql: 'SELECT id FROM "User" WHERE id = ? FOR SHARE', parametros: [7] },
            { sql: 'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE', parametros: [20] },
            { sql: 'SELECT id FROM "Vacante" WHERE id = ? FOR UPDATE', parametros: [10] },
            { sql: 'SELECT id FROM "Postulacion" WHERE id = ? FOR UPDATE', parametros: [30] },
        ]);
        expect(mocks.query.mock.invocationCallOrder[0]).toBeLessThan(mocks.user.mock.invocationCallOrder[0]);
        expect(mocks.user.mock.invocationCallOrder[0]).toBeLessThan(mocks.postulacion.mock.invocationCallOrder[0]);
        expect(mocks.postulacion).toHaveBeenCalledExactlyOnceWith({ where: { id: 30 }, select: { vacanteId: true } });
        expect(mocks.vacante).toHaveBeenNthCalledWith(1, { where: { id: 10 }, select: { empresaId: true } });
        expect(mocks.vacante).toHaveBeenNthCalledWith(2, { where: { id: 10, empresaId: 20 }, include: { empresa: true } });
        expect(mocks.vacante.mock.invocationCallOrder[0]).toBeLessThan(mocks.query.mock.invocationCallOrder[1]);
        expect(mocks.query.mock.invocationCallOrder[2]).toBeLessThan(mocks.vacante.mock.invocationCallOrder[1]);
        expect(mocks.vacante.mock.invocationCallOrder[1]).toBeLessThan(mocks.query.mock.invocationCallOrder[3]);
        expect(mocks.query.mock.invocationCallOrder.at(-1)).toBeLessThan(leerEstado.mock.invocationCallOrder[0]);
    });

    it("retorna null sin bloqueos cuando falta la postulación", async () => {
        mocks.postulacion.mockResolvedValue(null);
        expect(await bloquearPostulacion(mocks.tx, 30)).toBeNull();
        expect(mocks.vacante).not.toHaveBeenCalled();
        expect(mocks.query).not.toHaveBeenCalled();
    });

    it("no bloquea descendientes si falta la ruta de vacante", async () => {
        mocks.vacante.mockResolvedValue(null);
        expect(await bloquearPostulacion(mocks.tx, 30)).toBeNull();
        expect(mocks.vacante).toHaveBeenCalledOnce();
        expect(mocks.query).not.toHaveBeenCalled();
    });

    it("no bloquea descendientes si desaparece la vacante bloqueada", async () => {
        mocks.vacante.mockResolvedValueOnce(vacante).mockResolvedValueOnce(null);
        expect(await bloquearPostulacion(mocks.tx, 30)).toBeNull();
        expect(mocks.query).toHaveBeenCalledTimes(2);
    });
});

describe("bloquearCuentaActor", () => {
    it.each([
        ["ausente", null], ["inactiva", { ...usuario, estadoCuenta: "DESACTIVADA" as const }],
        ["eliminada", { ...usuario, estadoCuenta: "BAJA_SOLICITADA" as const }],
        ["rol cambiado", { ...usuario, rol: RolUsuario.ESTUDIANTE }],
        ["sin verificar", { ...usuario, verifiedAt: null, estadoCuenta: "PENDIENTE" as const }],
    ])("deniega la cuenta fresca %s antes de bloqueos de dominio o callback de estado", async (_caso, fresca) => {
        mocks.user.mockResolvedValue(fresca);
        const estado = vi.fn(async () => "estado");
        const operacion = vi.fn(async (tx: Prisma.TransactionClient) => {
            await bloquearCuentaActor(tx, { usuarioId: 7, rol: "EMPRESA" });
            await bloquearPostulacion(tx, 30);
            return estado();
        });

        await expect(ejecutarTransaccionSeleccion(operacion)).rejects.toBeInstanceOf(ErrorProcesoSeleccion);
        expect(operacion).toHaveBeenCalledOnce();
        expect(mocks.transaction).toHaveBeenCalledOnce();
        expect(mocks.query).toHaveBeenCalledOnce();
        expect(mocks.query.mock.invocationCallOrder[0]).toBeLessThan(mocks.user.mock.invocationCallOrder[0]);
        expect(mocks.postulacion).not.toHaveBeenCalled();
        expect(mocks.vacante).not.toHaveBeenCalled();
        expect(estado).not.toHaveBeenCalled();
        expect(mocks.write).not.toHaveBeenCalled();
    });

    it("lee permisos y relaciones frescas bajo el bloqueo de la cuenta correcta", async () => {
        expect(await bloquearCuentaActor(mocks.tx, { usuarioId: 7, rol: "EMPRESA" })).toBe(usuario);
        expect(mocks.user).toHaveBeenCalledExactlyOnceWith({
            where: { id: 7 },
            select: {
                id: true, rol: true, estadoCuenta: true, deletedAt: true, verifiedAt: true,
                empresa: { select: { id: true } }, estudiante: { select: { id: true } },
                admin: { select: { id: true, esSuperAdmin: true } },
            },
        });
        expect(mocks.session).not.toHaveBeenCalled();
    });

    it("permite omitir solo la verificacion de una cuenta activa con rol correcto", async () => {
        const fresca = { ...usuario, verifiedAt: null, estadoCuenta: "PENDIENTE" as const };
        mocks.user.mockResolvedValue(fresca);
        expect(await bloquearCuentaActor(mocks.tx, { usuarioId: 7, rol: "EMPRESA", exigirVerificado: false })).toBe(fresca);
    });

    it.each([
        { ...usuario, estadoCuenta: "DESACTIVADA" as const }, { ...usuario, estadoCuenta: "BAJA_SOLICITADA" as const },
        { ...usuario, rol: RolUsuario.ADMIN },
    ])("el optout de verificacion no omite actividad, borrado ni rol", async (fresca) => {
        mocks.user.mockResolvedValue({ ...fresca, verifiedAt: null });
        await expect(bloquearCuentaActor(mocks.tx, { usuarioId: 7, rol: "EMPRESA", exigirVerificado: false })).rejects.toBeInstanceOf(ErrorProcesoSeleccion);
    });
});
