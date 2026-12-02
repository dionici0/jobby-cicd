import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusAcademico, Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => {
    const tx = {
        $queryRaw: vi.fn(),
        $executeRaw: vi.fn(),
        user: { findUnique: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
        postulacion: { findMany: vi.fn(), updateMany: vi.fn() },
        postulacionEvento: { create: vi.fn() },
        solicitudContacto: { updateMany: vi.fn() },
        estudiante: { findUnique: vi.fn() },
        passwordResetToken: { deleteMany: vi.fn() },
        permisoDocumento: { deleteMany: vi.fn() },
        mensaje: { updateMany: vi.fn() },
        comentarioPublicacion: { updateMany: vi.fn() },
        publicacion: { updateMany: vi.fn() },
        publicacionGrupoCarrera: { updateMany: vi.fn() },
        reporte: { updateMany: vi.fn() },
        bitacoraAdmin: { updateMany: vi.fn(), create: vi.fn() },
        outboxEvento: { updateMany: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
        asignacionPlaza: { findMany: vi.fn(), count: vi.fn(), deleteMany: vi.fn() },
        vacante: { updateMany: vi.fn() },
        trabajoCierre: { updateMany: vi.fn() },
        notificacion: { create: vi.fn() },
    };
    return {
        tx, read: vi.fn(), candidates: vi.fn(), create: vi.fn(), matricula: vi.fn(), rfc: vi.fn(),
        session: vi.fn(), email: vi.fn(), compare: vi.fn(), cookieDelete: vi.fn(),
        transaction: vi.fn(async (callback: (cliente: typeof tx) => Promise<unknown>) => callback(tx)),
    };
});
vi.mock("@/lib/prisma", () => ({ prisma: {
    user: { findUnique: mocks.read, findMany: mocks.candidates, create: mocks.create },
    estudiante: { findUnique: mocks.matricula }, empresa: { findUnique: mocks.rfc },
    $transaction: mocks.transaction,
} }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session, createSession: vi.fn() }));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.email }));
vi.mock("bcryptjs", () => ({ default: { compare: mocks.compare, genSalt: vi.fn(), hash: vi.fn() } }));
// RN-CTA-18 (HZ-98): el límite de intentos se prueba en contrasenaActual.test.ts; aquí solo compara con bcrypt
vi.mock("@/lib/auth/contrasenaActual", async () => {
    const bcrypt = (await import("bcryptjs")).default;
    return {
        claveContrasenaActual: (usuarioId: number) => `contrasena-actual:${usuarioId}`,
        revisarContrasenaConLimite: vi.fn(async (_clave: string, hash: string, password: string, aviso: string) =>
            ((await bcrypt.compare(password, hash)) ? null : aviso)),
    };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ delete: mocks.cookieDelete })) }));
vi.mock("@/lib/intentPostulacion", () => ({ leerIntencionPostular: vi.fn(), esRutaInternaPermitida: vi.fn() }));
vi.mock("./_shared", () => ({ sincronizarHitoPerfilEstudiante: vi.fn() }));

import { suspenderCuentaEstudiante } from "./cuenta";
import { borrarCuentasProgramadas } from "@/lib/tareaDiaria/cuentasProgramadas";
import { registrarEstudiante } from "@/actions/registro";
import { registrarEmpresa } from "@/actions/registroEmpresa";
import { eliminarCuentaNoVerificada } from "@/lib/postulaciones/cascadasCuenta";

const ahora = new Date("2026-10-04T12:00:00Z");
function cuenta() {
    return {
        id: 7, correo: "ana@utchetumal.edu.mx", password_hash: "hash", rol: "ESTUDIANTE",
        estadoCuenta: "ACTIVA" as const, deletedAt: null, scheduledDeletionAt: null, verifiedAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"), otpExpiresAt: new Date("2026-10-01"),
        estudiante: { id: 42, updatedAt: new Date("2026-01-01") }, empresa: null,
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    mocks.transaction.mockImplementation(async (callback) => callback(mocks.tx));
    mocks.session.mockResolvedValue({ userId: 7 });
    mocks.compare.mockResolvedValue(true);
    mocks.read.mockResolvedValue(cuenta());
    mocks.tx.user.findUnique.mockResolvedValue(cuenta());
    mocks.tx.user.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.user.deleteMany.mockResolvedValue({ count: 1 });
    mocks.tx.asignacionPlaza.findMany.mockResolvedValue([]);
    mocks.tx.postulacion.findMany.mockResolvedValue([]);
    mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.estudiante.findUnique.mockResolvedValue({ id: 42, perfilComunidad: { id: 55 } });
    mocks.tx.asignacionPlaza.count.mockResolvedValue(0);
    mocks.tx.vacante.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.trabajoCierre.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.$queryRaw.mockImplementation(async (sql: TemplateStringsArray | Prisma.Sql) => {
        const text = "text" in sql ? sql.text : sql.join("");
        return text.includes('SELECT p.id FROM "Postulacion" p') && !text.includes('SELECT a.id') ? [{ id: 30 }, { id: 31 }] : [];
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("suspension atomica de cuenta", () => {
    it("RN-CTA-12 bloquea en orden, omite solo outbox propio pendiente/error, cancela sin borrar y programa los 15 dias", async () => {
        mocks.transaction.mockImplementationOnce(async (callback) => {
            const result = await callback(mocks.tx);
            expect(mocks.email).not.toHaveBeenCalled();
            return result;
        });
        expect(await suspenderCuentaEstudiante({ passwordActual: "password" })).toEqual({ success: true });
        const locks = mocks.tx.$queryRaw.mock.calls.map(([sql]) => sql.join(""));
        expect(locks).toHaveLength(5);
        ["User", "Empresa", "Vacante", "Postulacion", "AsignacionPlaza"].forEach((table, index) => {
            expect(locks[index]).toContain(`FROM "${table}"`);
            expect(locks[index]).toContain("FOR UPDATE");
            if (index > 0) expect(locks[index]).toContain("ORDER BY");
        });
        expect(mocks.tx.outboxEvento.updateMany).toHaveBeenCalledWith({
            where: { postulacionId: { in: [30, 31] }, estado: { in: ["PENDIENTE", "ERROR"] } }, data: { estado: "OMITIDO" },
        });
        expect(mocks.tx.postulacion.findMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { estudianteId: 42, estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION", "ACEPTADA"] } },
        }));
        expect(mocks.tx.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: expect.objectContaining({ id: 7, password_hash: "hash", updatedAt: cuenta().updatedAt }),
            data: { deletedAt: ahora, scheduledDeletionAt: new Date("2026-10-19T12:00:00Z"), estadoCuenta: "BAJA_SOLICITADA" as const, estadoCuentaAt: ahora },
        }));
        expect(mocks.tx.outboxEvento.updateMany.mock.invocationCallOrder[0]).toBeLessThan(mocks.tx.postulacion.findMany.mock.invocationCallOrder[0]);
        expect(mocks.tx.user.updateMany.mock.invocationCallOrder[0]).toBeLessThan(mocks.email.mock.invocationCallOrder[0]);
        expect(mocks.email).toHaveBeenCalledOnce();
    });

    it.each([
        { password_hash: "otro" }, { rol: "EMPRESA" }, { estadoCuenta: "DESACTIVADA" as const }, { estadoCuenta: "BAJA_SOLICITADA" as const },
        { verifiedAt: null, estadoCuenta: "PENDIENTE" as const }, { estudiante: null }, { updatedAt: ahora },
        { estudiante: { id: 42, updatedAt: ahora } },
    ])("rechaza la cuenta fresca incompatible %j antes de efectos", async (cambio) => {
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuenta(), ...cambio });
        expect(await suspenderCuentaEstudiante({ passwordActual: "password" })).toHaveProperty("error");
        expect(mocks.tx.$queryRaw).toHaveBeenCalledOnce();
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.email).not.toHaveBeenCalled();
    });

    it("aborta cuando falla el update condicional y no envia correo", async () => {
        mocks.tx.user.updateMany.mockResolvedValue({ count: 0 });
        expect(await suspenderCuentaEstudiante({ passwordActual: "password" })).toHaveProperty("error");
        expect(mocks.email).not.toHaveBeenCalled();
    });

    it("un reintento de transaccion no duplica el envio de correo", async () => {
        mocks.transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("deadlock", { code: "P2034", clientVersion: "6" }));
        const result = suspenderCuentaEstudiante({ passwordActual: "password" });
        await vi.runAllTimersAsync();
        expect(await result).toEqual({ success: true });
        expect(mocks.transaction).toHaveBeenCalledTimes(2);
        expect(mocks.email).toHaveBeenCalledOnce();
    });
});

describe("RN-CTA-12 la baja cancela sin borrar (DEC-009)", () => {
    const vacante = { id: 5, titulo: "Dev Jr", empresa: { usuarioId: 70, usuario: { correo: "rh@acme.mx" } } };
    const post = (id: number, estatus: string) => ({ id, estatus, version: 2, vacante });

    it("RN-CTA-12 las postulaciones en proceso pasan a CANCELADA con el motivo de la baja, firmadas por el estudiante", async () => {
        mocks.tx.postulacion.findMany.mockResolvedValue([post(1, "ENVIADA"), post(2, "VISTA"), post(3, "EN_REVISION")]);
        expect(await suspenderCuentaEstudiante({ passwordActual: "password" })).toEqual({ success: true });
        for (const [id, estatus] of [[1, "ENVIADA"], [2, "VISTA"], [3, "EN_REVISION"]] as const) {
            expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledWith({
                where: { id, version: 2, estatus },
                data: { estatus: "CANCELADA", motivoResolucion: "BAJA_ESTUDIANTE", canceladaAt: ahora, resueltaAt: ahora, version: { increment: 1 } },
            });
            expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({
                postulacionId: id, tipo: "CANCELADA", actorRol: "ESTUDIANTE", actorId: 7, estatusNuevo: "CANCELADA",
            }) });
        }
        // Las invitaciones de chat pendientes de esas postulaciones ya no sirven
        expect(mocks.tx.solicitudContacto.updateMany).toHaveBeenCalledWith({
            where: { postulacionId: 1, estatus: "PENDIENTE" }, data: { estatus: "EXPIRADA", respondidaAt: ahora },
        });
    });

    it("RN-CTA-12 si estaba seleccionado, se conserva y la empresa recibe un aviso en su campana, sin correo (RN-NOT-03)", async () => {
        mocks.tx.postulacion.findMany.mockResolvedValue([post(4, "ACEPTADA")]);
        expect(await suspenderCuentaEstudiante({ passwordActual: "password" })).toEqual({ success: true });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.notificacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({
            usuarioId: 70, titulo: "Una persona seleccionada ya no está disponible",
            mensaje: "La persona que seleccionaste para «Dev Jr» ya no está disponible en Joby.",
        }) });
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
    });

    it("DEC-024 (KAN-41) la baja no lee ni borra asignaciones, no reabre vacantes y avisa una sola vez por la selección", async () => {
        mocks.tx.postulacion.findMany.mockResolvedValue([post(4, "ACEPTADA")]);
        expect(await suspenderCuentaEstudiante({ passwordActual: "password" })).toEqual({ success: true });
        expect(mocks.tx.asignacionPlaza.findMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.findMany.mock.calls.every(([args]) => !args?.include?.asignacionPlaza)).toBe(true);
        expect(mocks.tx.asignacionPlaza.deleteMany).not.toHaveBeenCalled();
        expect(mocks.tx.vacante.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.notificacion.create).toHaveBeenCalledOnce();
        expect(mocks.tx.notificacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ titulo: "Una persona seleccionada ya no está disponible" }) });
    });

    it("RN-CTA-12 el correo de la baja dice que las postulaciones se cancelan, hasta cuándo puede reactivar y qué se borra después", async () => {
        expect(await suspenderCuentaEstudiante({ passwordActual: "password" })).toEqual({ success: true });
        const { message } = mocks.email.mock.calls[0][0];
        expect(message).toContain("Tus postulaciones en proceso se cancelaron");
        expect(message).toContain("Tienes hasta el 19 de octubre de 2026");
        expect(message).toContain("se borran tu cuenta, tu perfil, tu CV, tus fotos y los documentos que compartiste");
        expect(message).toContain("Tus mensajes, publicaciones y comentarios se conservan sin tu nombre");
        expect(message).not.toMatch(/eliminad/);
    });
});

describe("RN-NOT-09 tarea diaria: cuentas dadas de baja con candidatos obsoletos", () => {
    // ahora = 2026-10-04 07:00 en Chetumal. HZ-89: el aviso dice "tienes hasta el día X", así que se borran
    // las bajas cuyo último día terminó: las programadas antes del inicio de hoy en Chetumal.
    const corte = new Date("2026-10-04T05:00:00.000Z");
    const correr = () => borrarCuentasProgramadas({ hoy: "2026-10-04", presupuesto: { agotado: () => false } });
    const vencida = () => ({ ...cuenta(), estadoCuenta: "BAJA_SOLICITADA" as const, scheduledDeletionAt: new Date("2026-10-01") });

    it("HZ-89 busca por lotes las bajas cuyo último día para reactivar ya terminó en Chetumal", async () => {
        mocks.candidates.mockResolvedValue([]);
        expect(await correr()).toEqual({ procesados: 0, fallidos: 0, omitidos: 0, incompleto: false });
        expect(mocks.candidates).toHaveBeenCalledWith({
            where: { id: { gt: 0 }, estadoCuenta: "BAJA_SOLICITADA" as const, scheduledDeletionAt: { lt: corte } },
            select: { id: true, scheduledDeletionAt: true, updatedAt: true },
            orderBy: { id: "asc" }, take: 100,
        });
    });
    it("no elimina una cuenta reactivada y cuenta solo las realmente borradas", async () => {
        mocks.candidates.mockResolvedValue([vencida(), { ...vencida(), id: 8 }]);
        mocks.tx.user.findUnique.mockResolvedValueOnce(cuenta()).mockResolvedValueOnce({ ...vencida(), id: 8 });
        expect(await correr()).toEqual({ procesados: 1, fallidos: 0, omitidos: 1, incompleto: false });
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledOnce();
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledWith({ where: {
            id: 8, estadoCuenta: "BAJA_SOLICITADA" as const, updatedAt: vencida().updatedAt, scheduledDeletionAt: { equals: vencida().scheduledDeletionAt, lt: corte },
        } });
    });
    it("no elimina una fecha reprogramada ni una version de cuenta distinta", async () => {
        mocks.candidates.mockResolvedValue([vencida(), { ...vencida(), id: 8 }]);
        mocks.tx.user.findUnique.mockResolvedValueOnce({ ...vencida(), scheduledDeletionAt: new Date("2026-10-02") })
            .mockResolvedValueOnce({ ...vencida(), id: 8, updatedAt: ahora });
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 2 });
        expect(mocks.tx.outboxEvento.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.user.deleteMany).not.toHaveBeenCalled();
    });
    it("HZ-89 no elimina una baja cuyo último día para reactivar es hoy en Chetumal", async () => {
        const hoy = { ...vencida(), scheduledDeletionAt: new Date("2026-10-04T17:00:00.000Z") };
        mocks.candidates.mockResolvedValue([hoy]);
        mocks.tx.user.findUnique.mockResolvedValue(hoy);
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });
        expect(mocks.tx.user.deleteMany).not.toHaveBeenCalled();
    });
    it("HZ-89 elimina en la corrida del día siguiente una baja cuyo último día fue ayer a las 23:59 de Chetumal", async () => {
        const ayer = { ...vencida(), scheduledDeletionAt: new Date("2026-10-04T04:59:00.000Z") };
        mocks.candidates.mockResolvedValue([ayer]);
        mocks.tx.user.findUnique.mockResolvedValue(ayer);
        expect(await correr()).toMatchObject({ procesados: 1 });
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledOnce();
    });
    it("RN-CTA-19 antes de borrar la cuenta deja sin autor, en instrucciones aparte, lo que se conserva y borra sus permisos de documentos", async () => {
        mocks.candidates.mockResolvedValue([vencida()]);
        mocks.tx.user.findUnique.mockResolvedValue(vencida());
        expect(await correr()).toMatchObject({ procesados: 1 });
        expect(mocks.tx.permisoDocumento.deleteMany).toHaveBeenCalledWith({ where: { OR: [{ otorgadoPorPerfilId: 55 }, { beneficiarioPerfilId: 55 }] } });
        expect(mocks.tx.mensaje.updateMany).toHaveBeenCalledWith({
            where: { OR: [{ emisorUsuarioId: 7 }, { emisorPerfilId: 55 }] }, data: { emisorUsuarioId: null, emisorPerfilId: null },
        });
        expect(mocks.tx.comentarioPublicacion.updateMany).toHaveBeenCalledWith({
            where: { OR: [{ autorUsuarioId: 7 }, { autorPerfilId: 55 }] }, data: { autorUsuarioId: null, autorPerfilId: null },
        });
        expect(mocks.tx.publicacion.updateMany).toHaveBeenCalledWith({
            where: { OR: [{ creadoPorUsuarioId: 7 }, { autorPerfilId: 55 }] }, data: { creadoPorUsuarioId: null, autorPerfilId: null },
        });
        expect(mocks.tx.reporte.updateMany).toHaveBeenCalledWith({ where: { perfilReportadoId: 55 }, data: { perfilReportadoId: null } });
        expect(mocks.tx.solicitudContacto.updateMany).toHaveBeenCalledWith({
            where: { receptorPerfilId: 55 }, data: { receptorPerfilId: null, mensaje: "Invitación de chat a un estudiante que se dio de baja." },
        });
        // Los reportes sobre su testimonio se conservan; el testimonio se borra con la cuenta
        expect(mocks.tx.reporte.updateMany).toHaveBeenCalledWith({ where: { testimonio: { estudianteId: 42 } }, data: { testimonioId: null } });
        // Sus correos en cola y su enlace de recuperación
        expect(mocks.tx.outboxEvento.deleteMany).toHaveBeenCalledWith({ where: { destinatarioEmail: "ana@utchetumal.edu.mx" } });
        expect(mocks.tx.passwordResetToken.deleteMany).toHaveBeenCalledWith({ where: { email: "ana@utchetumal.edu.mx" } });
        // Evidencia de moderación sin su nombre y contadores de reacciones y compartidos
        expect(mocks.tx.$executeRaw).toHaveBeenCalledTimes(4);
        // RN-ADM-07: la bitácora sobre el estudiante se conserva sin sus datos personales
        expect(mocks.tx.bitacoraAdmin.updateMany).toHaveBeenCalledWith({
            where: { objetivoTipo: "ESTUDIANTE", objetivoId: 42 }, data: { antes: Prisma.DbNull, despues: Prisma.DbNull },
        });
        for (const paso of [mocks.tx.permisoDocumento.deleteMany, mocks.tx.mensaje.updateMany, mocks.tx.reporte.updateMany, mocks.tx.outboxEvento.deleteMany, mocks.tx.bitacoraAdmin.updateMany]) {
            expect(paso.mock.invocationCallOrder[0]).toBeLessThan(mocks.tx.user.deleteMany.mock.invocationCallOrder[0]);
        }
        // RN-ADM-07 (DEC-050, KAN-47): el borrado automático queda como «Sistema», sin datos personales
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "SISTEMA", adminId: null, actorNombre: null, accion: "CUENTA_BORRADA", objetivoTipo: "ESTUDIANTE",
            objetivoId: 42, motivo: null, antes: { estadoCuenta: "BAJA_SOLICITADA" },
        } });
    });
    it("RN-CTA-19 sin perfil de comunidad solo deja sin autor lo que firmó con su cuenta", async () => {
        mocks.candidates.mockResolvedValue([vencida()]);
        mocks.tx.user.findUnique.mockResolvedValue(vencida());
        mocks.tx.estudiante.findUnique.mockResolvedValue({ id: 42, perfilComunidad: null });
        expect(await correr()).toMatchObject({ procesados: 1 });
        expect(mocks.tx.permisoDocumento.deleteMany).not.toHaveBeenCalled();
        expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
        expect(mocks.tx.mensaje.updateMany).toHaveBeenCalledWith({ where: { OR: [{ emisorUsuarioId: 7 }] }, data: { emisorUsuarioId: null, emisorPerfilId: null } });
    });
    it("RN-CTA-12 RN-CTA-19 antes de borrar la cuenta deja sus postulaciones sin copia del perfil ni CV", async () => {
        mocks.candidates.mockResolvedValue([vencida()]);
        mocks.tx.user.findUnique.mockResolvedValue(vencida());
        expect(await correr()).toMatchObject({ procesados: 1 });
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledWith({
            where: { estudiante: { usuarioId: 7 } },
            data: { cvArchivoId: null, perfil_snapshot: Prisma.DbNull },
        });
        expect(mocks.tx.postulacion.updateMany.mock.invocationCallOrder[0]).toBeLessThan(mocks.tx.user.deleteMany.mock.invocationCallOrder[0]);
    });
    it("una cuenta que falla se anota y no detiene a las demás", async () => {
        mocks.candidates.mockResolvedValue([vencida(), { ...vencida(), id: 8 }]);
        mocks.tx.user.findUnique.mockResolvedValueOnce(vencida()).mockResolvedValueOnce({ ...vencida(), id: 8 });
        mocks.tx.user.deleteMany.mockResolvedValueOnce({ count: 0 });
        expect(await correr()).toEqual({ procesados: 1, fallidos: 1, omitidos: 0, incompleto: false });
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledTimes(2);
        expect(console.error).toHaveBeenCalledWith("[tarea-diaria] cuentasProgramadas: falló el elemento 7", expect.any(Error));
    });
});

describe("borrado de registros pendientes", () => {
    it("conserva la expiracion OTP esperada y rechaza una renovacion concurrente", async () => {
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuenta(), verifiedAt: null, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: ahora });
        expect(await eliminarCuentaNoVerificada(7, cuenta().otpExpiresAt)).toBe(false);
        expect(mocks.tx.user.deleteMany).not.toHaveBeenCalled();
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuenta(), verifiedAt: null, estadoCuenta: "PENDIENTE" as const });
        expect(await eliminarCuentaNoVerificada(7, cuenta().otpExpiresAt)).toBe(true);
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledWith({ where: {
            id: 7, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: { equals: cuenta().otpExpiresAt, lt: ahora },
        } });
    });
    it("RN-CTA-06 un codigo borrado al vencer (null) libera el registro solo si sigue en null", async () => {
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuenta(), verifiedAt: null, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: null });
        expect(await eliminarCuentaNoVerificada(7, null)).toBe(true);
        expect(mocks.tx.$queryRaw).toHaveBeenCalledTimes(5);
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledWith({ where: { id: 7, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: null } });
    });
    it("RN-CTA-06 no borra un pendiente cuyo codigo se renovo despues de la lectura", async () => {
        const renovado = new Date("2026-10-04T12:10:00Z");
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuenta(), verifiedAt: null, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: renovado });
        expect(await eliminarCuentaNoVerificada(7, null)).toBe(false);
        expect(await eliminarCuentaNoVerificada(7, renovado)).toBe(false);
        expect(mocks.tx.user.deleteMany).not.toHaveBeenCalled();
    });
    it("borrado con count cero aborta con conflicto", async () => {
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuenta(), verifiedAt: null, estadoCuenta: "PENDIENTE" as const });
        mocks.tx.user.deleteMany.mockResolvedValue({ count: 0 });
        await expect(eliminarCuentaNoVerificada(7, cuenta().otpExpiresAt)).rejects.toThrow("El registro cambió. Vuelve a intentarlo.");
    });
    it.each(["estudiante", "empresa"])("registro %s conserva la cuenta de matricula/RFC verificada concurrentemente", async (tipo) => {
        mocks.read.mockResolvedValue(null);
        const pendiente = { ...cuenta(), verifiedAt: null, estadoCuenta: "PENDIENTE" as const };
        mocks.matricula.mockResolvedValue({ usuario: pendiente });
        mocks.rfc.mockResolvedValue({ usuario: pendiente });
        const datos = {
            correo: "nuevo@utchetumal.edu.mx", aceptaTerminos: true, matricula: "1234567890", matriculaConfirmacion: "1234567890",
            password: "password", nombre_comercial: "Empresa", rfc: "AAA010101AAA", nombre: "Ana", apellidoPaterno: "Perez", cargo_contacto: "RH",
            estatus_academico: EstatusAcademico.ACTIVO, periodo_academico: "3", carreraId: "1",
        };
        const result = tipo === "estudiante" ? await registrarEstudiante(datos) : await registrarEmpresa(datos);
        expect(result).toMatchObject({ success: false, error: expect.stringContaining("verificado") });
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.tx.user.deleteMany).not.toHaveBeenCalled();
    });
});
