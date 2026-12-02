import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Empresa, Prisma, Vacante } from "@prisma/client";
import type { bloquearCuentaActor } from "@/lib/postulaciones/transaccion";
import type { getSession } from "@/lib/session";
import type { sendEmail } from "@/lib/mail";
import type { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import type { revalidatePath } from "next/cache";

type EmpresaLeida = Pick<Empresa, "id" | "usuarioId" | "estatus_verificacion" | "updatedAt" | "rfc" | "razon_social" | "estado" | "municipio" |
    "contactoAutorizado" | "descripcion" | "logo_url" | "fotos_empresa" | "primeraAprobacionAt" | "estatusAntesDeSuspension">;
type TxPrueba = {
    $queryRaw: (sql: TemplateStringsArray, ...valores: unknown[]) => Promise<unknown>;
    user: { findUnique: (args: Prisma.UserFindUniqueArgs) => Promise<{ correo: string } | null> };
    empresa: {
        findUnique: (args: Prisma.EmpresaFindUniqueArgs) => Promise<EmpresaLeida | null>;
        findMany: (args: Prisma.EmpresaFindManyArgs) => Promise<{ id: number }[]>;
        updateMany: (args: Prisma.EmpresaUpdateManyArgs) => Promise<Prisma.BatchPayload>;
    };
    vacante: {
        findUnique: (args: Prisma.VacanteFindUniqueArgs) => Promise<Vacante | null>;
        findMany: (args: Prisma.VacanteFindManyArgs) => Promise<{ id: number }[]>;
        updateMany: (args: Prisma.VacanteUpdateManyArgs) => Promise<Prisma.BatchPayload>;
        deleteMany: (args: Prisma.VacanteDeleteManyArgs) => Promise<Prisma.BatchPayload>;
        create: (args: Prisma.VacanteCreateArgs) => Promise<void>;
    };
    postulacion: {
        updateMany: (args: Prisma.PostulacionUpdateManyArgs) => Promise<Prisma.BatchPayload>;
        count: (args: Prisma.PostulacionCountArgs) => Promise<number>;
        findMany: (args: Prisma.PostulacionFindManyArgs) => Promise<{ id: number }[]>;
    };
    asignacionPlaza: {
        count: (args: Prisma.AsignacionPlazaCountArgs) => Promise<number>;
        updateMany: (args: Prisma.AsignacionPlazaUpdateManyArgs) => Promise<Prisma.BatchPayload>;
    };
    trabajoCierre: {
        findFirst: (args: Prisma.TrabajoCierreFindFirstArgs) => Promise<{ id: number } | null>;
        count: (args: Prisma.TrabajoCierreCountArgs) => Promise<number>;
        create: (args: Prisma.TrabajoCierreCreateArgs) => Promise<void>;
    };
    publicacion: { count: (args: Prisma.PublicacionCountArgs) => Promise<number> };
    solicitudContacto: { count: (args: Prisma.SolicitudContactoCountArgs) => Promise<number> };
    conversacion: { count: (args: Prisma.ConversacionCountArgs) => Promise<number> };
    notificacion: {
        count: (args: Prisma.NotificacionCountArgs) => Promise<number>;
        createMany: (args: Prisma.NotificacionCreateManyArgs) => Promise<Prisma.BatchPayload>;
    };
    bandejaEstado: { upsert: (args: Prisma.BandejaEstadoUpsertArgs) => Promise<void> };
    outboxEvento: {
        count: (args: Prisma.OutboxEventoCountArgs) => Promise<number>;
        updateMany: (args: Prisma.OutboxEventoUpdateManyArgs) => Promise<Prisma.BatchPayload>;
        create: (args: Prisma.OutboxEventoCreateArgs) => Promise<void>;
    };
    documentoVerificacionEmpresa: {
        findUnique: (args: Prisma.DocumentoVerificacionEmpresaFindUniqueArgs) => Promise<{
            archivoBase64: string | null; archivoSubidoAt: Date | null; resultado: "PENDIENTE" | "VALIDADA";
        } | null>;
        updateMany: (args: Prisma.DocumentoVerificacionEmpresaUpdateManyArgs) => Promise<Prisma.BatchPayload>;
    };
    historialComunicacion: { create: (args: Prisma.HistorialComunicacionCreateArgs) => Promise<void> };
    bitacoraAdmin: { create: (args: Prisma.BitacoraAdminCreateArgs) => Promise<void> };
    perfilComunidad: { upsert: (args: Prisma.PerfilComunidadUpsertArgs) => Promise<void> };
    admin: { findUnique: (args: Prisma.AdminFindUniqueArgs) => Promise<{ nombre: string; apellidoPaterno: string } | null> };
};

const mocks = vi.hoisted(() => ({
    session: vi.fn<typeof getSession>(),
    actor: vi.fn<typeof bloquearCuentaActor>(),
    raw: vi.fn<TxPrueba["$queryRaw"]>(),
    correoUsuario: vi.fn<TxPrueba["user"]["findUnique"]>(),
    empresa: vi.fn<TxPrueba["empresa"]["findUnique"]>(),
    empresas: vi.fn<TxPrueba["empresa"]["findMany"]>(),
    actualizarEmpresa: vi.fn<TxPrueba["empresa"]["updateMany"]>(),
    vacante: vi.fn<TxPrueba["vacante"]["findUnique"]>(),
    vacantes: vi.fn<TxPrueba["vacante"]["findMany"]>(),
    actualizarVacante: vi.fn<TxPrueba["vacante"]["updateMany"]>(),
    eliminarVacante: vi.fn<TxPrueba["vacante"]["deleteMany"]>(),
    crearVacante: vi.fn<TxPrueba["vacante"]["create"]>(),
    postulaciones: vi.fn<TxPrueba["postulacion"]["count"]>(),
    actualizarPostulaciones: vi.fn<TxPrueba["postulacion"]["updateMany"]>(),
    actualizarAsignaciones: vi.fn<TxPrueba["asignacionPlaza"]["updateMany"]>(),
    idsPostulaciones: vi.fn<TxPrueba["postulacion"]["findMany"]>(),
    ocupacion: vi.fn<TxPrueba["asignacionPlaza"]["count"]>(),
    trabajos: vi.fn<TxPrueba["trabajoCierre"]["count"]>(),
    crearTrabajo: vi.fn<TxPrueba["trabajoCierre"]["create"]>(),
    trabajoActivo: vi.fn<TxPrueba["trabajoCierre"]["findFirst"]>(),
    commit: vi.fn<() => void>(),
    abort: vi.fn<() => void>(),
    publicaciones: vi.fn<TxPrueba["publicacion"]["count"]>(),
    solicitudes: vi.fn<TxPrueba["solicitudContacto"]["count"]>(),
    conversaciones: vi.fn<TxPrueba["conversacion"]["count"]>(),
    notificaciones: vi.fn<TxPrueba["notificacion"]["count"]>(),
    correos: vi.fn<TxPrueba["outboxEvento"]["count"]>(),
    outbox: vi.fn<TxPrueba["outboxEvento"]["updateMany"]>(),
    crearOutbox: vi.fn<TxPrueba["outboxEvento"]["create"]>(),
    documento: vi.fn<TxPrueba["documentoVerificacionEmpresa"]["findUnique"]>(),
    documentos: vi.fn<TxPrueba["documentoVerificacionEmpresa"]["updateMany"]>(),
    historial: vi.fn<TxPrueba["historialComunicacion"]["create"]>(),
    bitacora: vi.fn<TxPrueba["bitacoraAdmin"]["create"]>(),
    email: vi.fn<typeof sendEmail>(),
    revalidar: vi.fn<typeof revalidatePath>(),
    responder: vi.fn<(tx: unknown, vacante: unknown, ahora: Date) => Promise<number>>(),
    historialEliminar: vi.fn<(db: unknown, vacantes: { id: number; empresaId: number }[]) => Promise<Map<number, string>>>(),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn<typeof getUsuarioAutenticado>() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.email }));
// RN-VAC-06: la respuesta a los pendientes tiene sus propias pruebas (cierreVacante.test.ts y la integración)
vi.mock("@/lib/postulaciones/cierreVacante", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/postulaciones/cierreVacante")>(),
    responderPendientesAlCerrar: mocks.responder,
}));
// RN-VAC-08: la revisión de historial tiene sus propias pruebas (vacanteEliminacion.test.ts y la integración)
vi.mock("@/lib/vacanteEliminacion", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/vacanteEliminacion")>(),
    historialQueImpideEliminar: mocks.historialEliminar,
}));
vi.mock("@/lib/prisma", () => ({ prisma: { empresa: {
    findUnique: vi.fn<(args: Prisma.EmpresaFindUniqueArgs) => Promise<null>>().mockResolvedValue(null),
} } }));
vi.mock("@/lib/postulaciones/transaccion", async (importOriginal) => {
    const original = await importOriginal<typeof import("@/lib/postulaciones/transaccion")>();
    const tx: TxPrueba = {
        $queryRaw: mocks.raw,
        user: { findUnique: mocks.correoUsuario },
        empresa: { findUnique: mocks.empresa, findMany: mocks.empresas, updateMany: mocks.actualizarEmpresa },
        vacante: { findUnique: mocks.vacante, findMany: mocks.vacantes, updateMany: mocks.actualizarVacante,
            deleteMany: mocks.eliminarVacante, create: mocks.crearVacante },
        postulacion: { count: mocks.postulaciones, findMany: mocks.idsPostulaciones, updateMany: mocks.actualizarPostulaciones },
        asignacionPlaza: { count: mocks.ocupacion, updateMany: mocks.actualizarAsignaciones },
        trabajoCierre: { count: mocks.trabajos, create: mocks.crearTrabajo, findFirst: mocks.trabajoActivo },
        publicacion: { count: mocks.publicaciones },
        solicitudContacto: { count: mocks.solicitudes },
        conversacion: { count: mocks.conversaciones },
        // KAN-43: el aviso en la campana de la empresa
        notificacion: { count: mocks.notificaciones, createMany: async () => ({ count: 1 }) },
        bandejaEstado: { upsert: async () => {} },
        outboxEvento: { count: mocks.correos, updateMany: mocks.outbox, create: mocks.crearOutbox },
        documentoVerificacionEmpresa: { findUnique: mocks.documento, updateMany: mocks.documentos },
        historialComunicacion: { create: mocks.historial },
        // RN-EMP-12 (KAN-38): la revisión de la CSF queda en la bitácora
        bitacoraAdmin: { create: mocks.bitacora },
        perfilComunidad: { upsert: async () => {} },
        // KAN-47: el nombre del admin para la bitácora y el historial
        admin: { findUnique: async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" }) },
    };
    return { ...original, bloquearCuentaActor: mocks.actor,
        ejecutarTransaccionSeleccion: async <T>(callback: (tx: TxPrueba) => Promise<T>) => {
            try {
                const resultado = await callback(tx);
                mocks.commit();
                return resultado;
            } catch (error) {
                mocks.abort();
                throw error;
            }
        } };
});

import { cambiarEstatusVacanteAction, cerrarVacanteAction, crearVacanteAction, editarVacanteAction, eliminarVacanteAction, extenderVacanteAction } from "./vacantes";
import { aprobarEmpresa, enviarCambioDesdeAprobada, reactivarEmpresa, rechazarEmpresa, revisarConstanciaFiscal, solicitarCorreccion, suspenderEmpresa } from "./adminEmpresas";
import { sincronizarVacantesVencidas } from "@/lib/vacanteEstatus.server";
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { hoyEnChetumal, instanteDeFechaGuardada, sumarDias } from "@/lib/fechasChetumal";
import { MOTIVO_HISTORIAL_RELACIONADO, MOTIVO_NOTIFICACIONES } from "@/lib/vacanteEliminacion";
import { MENSAJE_CONDICIONES_FIJAS } from "@/lib/vacanteCondiciones";

const fecha = new Date(2026, 5, 15, 12);
/** Fecha de calendario a N días de hoy en Chetumal (RN-VAC-11: de mañana a 90 días). */
const enDias = (dias: number) => sumarDias(hoyEnChetumal(), dias);
const empresa: EmpresaLeida = { id: 19, usuarioId: 7, estatus_verificacion: "APROBADA", updatedAt: fecha,
    rfc: "AAA010101AAA", razon_social: "Empresa", estado: "Quintana Roo", municipio: "Chetumal",
    contactoAutorizado: true, descripcion: "Servicios", logo_url: "logo", fotos_empresa: ["foto"],
    primeraAprobacionAt: fecha, estatusAntesDeSuspension: null };
const vacante: Vacante = {
    id: 5, empresaId: 19, titulo: "Desarrollador", descripcion: "Una descripcion suficientemente detallada",
    tipo_contrato: "ESTADIA", modalidad: "PRESENCIAL", estado: "Quintana Roo", municipio: "Chetumal",
    horario: null, habilidades_req: ["React"], idiomas_req: [], sueldo_min: null, sueldo_max: null,
    estatus: "ABIERTA", fecha_limite: instanteDeFechaGuardada(enDias(30)), cerrada_en: null, numPosiciones: 4,
    procesoConcluidoAt: null, causaConclusion: null, createdAt: fecha, updatedAt: fecha,
};
const datos = { titulo: vacante.titulo, descripcion: vacante.descripcion, tipo_contrato: vacante.tipo_contrato,
    modalidad: vacante.modalidad, estado: vacante.estado, municipio: vacante.municipio,
    habilidades_req: vacante.habilidades_req, idiomas_req: [], horario: null, sueldo_min: null, sueldo_max: null,
    fecha_limite: enDias(30) };

beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ userId: 7 });
    mocks.correoUsuario.mockResolvedValue({ correo: "empresa@example.test" });
    mocks.actor.mockImplementation(async (_tx, actor) => ({ id: 7, rol: actor.rol, estadoCuenta: "ACTIVA" as const, deletedAt: null, verifiedAt: fecha,
        empresa: actor.rol === "EMPRESA" ? { id: 19 } : null, estudiante: null,
        admin: actor.rol === "ADMIN" ? { id: 3, esSuperAdmin: true } : null }));
    mocks.empresa.mockResolvedValue(empresa);
    mocks.empresas.mockResolvedValue([{ id: 19 }]);
    mocks.vacante.mockResolvedValue(vacante);
    mocks.vacantes.mockResolvedValue([{ id: 5 }]);
    mocks.actualizarEmpresa.mockResolvedValue({ count: 1 });
    mocks.actualizarVacante.mockResolvedValue({ count: 1 });
    mocks.eliminarVacante.mockResolvedValue({ count: 1 });
    mocks.documentos.mockResolvedValue({ count: 1 });
    mocks.outbox.mockResolvedValue({ count: 1 });
    mocks.postulaciones.mockResolvedValue(0);
    mocks.idsPostulaciones.mockResolvedValue([{ id: 8 }]);
    mocks.ocupacion.mockResolvedValue(2);
    mocks.trabajos.mockResolvedValue(0);
    mocks.trabajoActivo.mockResolvedValue(null);
    mocks.publicaciones.mockResolvedValue(0);
    mocks.solicitudes.mockResolvedValue(0);
    mocks.conversaciones.mockResolvedValue(0);
    mocks.notificaciones.mockResolvedValue(0);
    mocks.correos.mockResolvedValue(0);
    mocks.responder.mockResolvedValue(0);
    mocks.historialEliminar.mockResolvedValue(new Map());
});

describe("Phase2 vacantes", () => {
    it("DEC-025 editar bloquea en orden y no cuenta plazas ni escribe su número", async () => {
        expect((await editarVacanteAction(5, { ...datos, numPosiciones: 1 })).success).toBe(true);
        expect(mocks.actualizarVacante).toHaveBeenCalledWith({ where: {
            id: 5, empresaId: 19, updatedAt: fecha, estatus: "ABIERTA", procesoConcluidoAt: null,
        }, data: expect.not.objectContaining({ numPosiciones: expect.anything() }) });
        expect(mocks.ocupacion).not.toHaveBeenCalled();
        expect(mocks.raw.mock.calls.map(([sql]) => sql.join("?"))).toEqual([
            'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE',
            'SELECT id FROM "Vacante" WHERE id = ? AND "empresaId" = ? FOR UPDATE',
        ]);
    });
    it("rechaza cambiar el contrato con postulaciones", async () => {
        mocks.postulaciones.mockResolvedValue(1);
        expect((await editarVacanteAction(5, { ...datos, tipo_contrato: "MEDIO_TIEMPO" })).success).toBe(false);
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
    });
    it("rechaza sueldos negativos, decimales e incoherentes sin escribir", async () => {
        for (const sueldo of [
            { sueldo_min: -5 },
            { sueldo_min: 12.5 },
            { sueldo_min: 20000, sueldo_max: 10000 },
        ]) {
            expect((await crearVacanteAction({ ...datos, ...sueldo })).success).toBe(false);
        }
        expect(mocks.crearVacante).not.toHaveBeenCalled();
    });
    it("normaliza texto y rechaza requisitos vacíos", async () => {
        expect((await crearVacanteAction({ ...datos, titulo: "  Desarrollador Backend Junior  " })).success).toBe(true);
        expect(mocks.crearVacante).toHaveBeenCalledWith({
            data: expect.objectContaining({ titulo: "Desarrollador Backend Junior" }),
        });
        expect((await crearVacanteAction({ ...datos, titulo: "     " })).success).toBe(false);
        expect((await crearVacanteAction({ ...datos, habilidades_req: [""], idiomas_req: [] })).success).toBe(false);
        expect(mocks.crearVacante).toHaveBeenCalledTimes(1);
    });
    it("rechaza fechas de calendario inexistentes al crear", async () => {
        expect((await crearVacanteAction({ ...datos, fecha_limite: "2099-02-30" })).success).toBe(false);
        expect(mocks.crearVacante).not.toHaveBeenCalled();
    });
    it("RN-GEN-04 a las 20:00 de Chetumal acepta mañana y la guarda a las 00:00Z", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-04T01:00:00.000Z")); // 3 nov, 20:00 en Chetumal; 4 nov en UTC
        try {
            expect((await crearVacanteAction({ ...datos, fecha_limite: "2026-11-04" })).success).toBe(true);
            expect(mocks.crearVacante).toHaveBeenCalledWith({
                data: expect.objectContaining({ fecha_limite: new Date("2026-11-04T00:00:00.000Z") }),
            });
            expect((await crearVacanteAction({ ...datos, fecha_limite: "2026-11-03" })).success).toBe(false);
            expect(await extenderVacanteAction(5, "2026-11-04")).toMatchObject({ success: true });
            expect(mocks.actualizarVacante).toHaveBeenCalledWith(expect.objectContaining({
                data: expect.objectContaining({ fecha_limite: new Date("2026-11-04T00:00:00.000Z") }),
            }));
        } finally {
            vi.useRealTimers();
        }
    });
    it("RN-VAC-04 al editar guarda la fecha a las 00:00Z aunque la original estuviera a las 05:00Z", async () => {
        mocks.vacante.mockResolvedValue({ ...vacante, fecha_limite: new Date(`${enDias(30)}T05:00:00.000Z`) });
        expect((await editarVacanteAction(5, datos)).success).toBe(true);
        expect(mocks.actualizarVacante).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ fecha_limite: new Date(`${enDias(30)}T00:00:00.000Z`) }),
        }));
    });
    it("exige fecha nueva cuando la original ya venció", async () => {
        mocks.vacante.mockResolvedValue({ ...vacante, fecha_limite: new Date(2020, 0, 1) });
        expect((await editarVacanteAction(5, { ...datos, fecha_limite: "2020-01-01" })).success).toBe(false);
        expect((await editarVacanteAction(5, { ...datos, fecha_limite: enDias(40) })).success).toBe(true);
        expect(mocks.actualizarVacante).toHaveBeenCalledTimes(1);
    });
    it("extender distingue vacío de inválido y rechaza fechas irreales", async () => {
        expect(await extenderVacanteAction(5, "")).toEqual({
            success: false,
            error: expect.stringContaining("Selecciona la fecha"),
        });
        expect(await extenderVacanteAction(5, "2099-02-30")).toEqual({
            success: false,
            error: "La fecha de cierre debe estar entre mañana y 90 días",
        });
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
    });
    it("DEC-025 crear no pide plazas y exige aprobacion fresca", async () => {
        expect((await crearVacanteAction({ ...datos, numPosiciones: 7 })).success).toBe(true);
        expect(mocks.crearVacante.mock.calls[0][0].data).not.toHaveProperty("numPosiciones");
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "SUSPENDIDA" });
        expect((await crearVacanteAction(datos)).success).toBe(false);
        expect(mocks.crearVacante).toHaveBeenCalledTimes(1);
    });
    it("pausar no exige aprobación ni concluye reservas", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "REQUIERE_CAMBIOS" });
        expect((await cambiarEstatusVacanteAction(5, "PAUSADA")).success).toBe(true);
        expect(mocks.ocupacion).not.toHaveBeenCalled();
        expect(mocks.crearTrabajo).not.toHaveBeenCalled();
    });
    it("impide reapertura indirecta de procesos concluidos", async () => {
        mocks.vacante.mockResolvedValue({ ...vacante, estatus: "PAUSADA", procesoConcluidoAt: fecha });
        expect((await cambiarEstatusVacanteAction(5, "ABIERTA")).success).toBe(false);
        expect((await extenderVacanteAction(5, enDias(40))).success).toBe(false);
        expect((await editarVacanteAction(5, datos)).success).toBe(false);
        expect(mocks.postulaciones).not.toHaveBeenCalled();
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
    });
    it("CAS fallido retorna conflicto y errores de DB no se filtran", async () => {
        mocks.actualizarVacante.mockResolvedValue({ count: 0 });
        expect((await editarVacanteAction(5, datos)).error).toContain("cambió");
        mocks.actualizarVacante.mockRejectedValue(new Error("Prisma SECRET"));
        expect((await editarVacanteAction(5, datos)).error).not.toContain("SECRET");
    });
    it.each(["ABIERTA", "PAUSADA", "VENCIDA"] satisfies Vacante["estatus"][])("RN-VAC-08 borrado permite %s sin historial con la revisión compartida después de los bloqueos", async (estatus) => {
        mocks.vacante.mockResolvedValue({ ...vacante, estatus });
        expect((await eliminarVacanteAction(5)).success).toBe(true);
        expect(mocks.raw.mock.calls.map(([sql]) => sql.join("?"))).toEqual([
            'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE',
            'SELECT id FROM "Vacante" WHERE id = ? AND "empresaId" = ? FOR UPDATE',
            'SELECT id FROM "Postulacion" WHERE "vacanteId" = ? ORDER BY id FOR UPDATE',
            'SELECT id FROM "AsignacionPlaza" WHERE "vacanteId" = ? ORDER BY id FOR UPDATE',
        ]);
        // La misma revisión que usa la página para mostrar el botón, con la vacante ya bloqueada
        expect(mocks.historialEliminar).toHaveBeenCalledWith(expect.anything(), [expect.objectContaining({ id: 5, empresaId: 19 })]);
        expect(mocks.historialEliminar.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.raw.mock.invocationCallOrder[3]);
        expect(mocks.historialEliminar.mock.invocationCallOrder[0]).toBeLessThan(mocks.eliminarVacante.mock.invocationCallOrder[0]);
        expect(mocks.eliminarVacante).toHaveBeenCalledWith({ where: { id: 5, empresaId: 19,
            updatedAt: fecha, estatus, procesoConcluidoAt: null } });
        expect(mocks.outbox).not.toHaveBeenCalled();
    });
    it.each([
        { estatus: "CERRADA" }, { procesoConcluidoAt: fecha }, { causaConclusion: "CUPO_CUBIERTO" }, { cerrada_en: fecha },
    ] satisfies Partial<Vacante>[])("RN-VAC-08 borrado conserva historia de cierre %j", async (historia) => {
        mocks.vacante.mockResolvedValue({ ...vacante, ...historia });
        expect((await eliminarVacanteAction(5)).success).toBe(false);
        expect(mocks.historialEliminar).not.toHaveBeenCalled();
        expect(mocks.eliminarVacante).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });
    it.each([MOTIVO_HISTORIAL_RELACIONADO, MOTIVO_NOTIFICACIONES])("RN-VAC-08 con historial responde «%s» sin borrar", async (motivo) => {
        mocks.historialEliminar.mockResolvedValue(new Map([[5, motivo]]));
        expect(await eliminarVacanteAction(5)).toEqual({ success: false, error: motivo });
        expect(mocks.eliminarVacante).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });
    it("borrado CAS fallido no revalida ni omite correos", async () => {
        mocks.eliminarVacante.mockResolvedValue({ count: 0 });
        expect((await eliminarVacanteAction(5)).error).toContain("cambió");
        expect(mocks.outbox).not.toHaveBeenCalled();
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });
    it("cierre repetido conserva timestamp y conclusion sin mutaciones ni trabajos nuevos", async () => {
        mocks.vacante.mockResolvedValue({ ...vacante, estatus: "CERRADA", cerrada_en: fecha,
            procesoConcluidoAt: fecha, causaConclusion: "CUPO_CUBIERTO" });
        expect(await cerrarVacanteAction(5)).toEqual({ success: true, message: "La vacante ya estaba cerrada." });
        expect(await cerrarVacanteAction(5)).toEqual({ success: true, message: "La vacante ya estaba cerrada." });
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
        expect(mocks.trabajos).not.toHaveBeenCalled();
        expect(mocks.crearTrabajo).not.toHaveBeenCalled();
        expect(mocks.ocupacion).not.toHaveBeenCalled();
        expect(mocks.crearOutbox).not.toHaveBeenCalled();
        expect(mocks.responder).not.toHaveBeenCalled();
    });
    it.each(["PAUSADA", "ABIERTA"] as const)("cierre repetido de %s historica concluida no sobrescribe estado ni timestamps", async (estatus) => {
        mocks.vacante.mockResolvedValue({ ...vacante, estatus, cerrada_en: fecha,
            procesoConcluidoAt: fecha, causaConclusion: "CANCELADA_EMPRESA" });

        for (let intento = 0; intento < 2; intento++) {
            expect(await cerrarVacanteAction(5)).toEqual({ success: true, message: "La vacante ya estaba cerrada." });
        }
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
        expect(mocks.actualizarPostulaciones).not.toHaveBeenCalled();
        expect(mocks.actualizarAsignaciones).not.toHaveBeenCalled();
        expect(mocks.trabajoActivo).not.toHaveBeenCalled();
        expect(mocks.crearTrabajo).not.toHaveBeenCalled();
        expect(mocks.ocupacion).not.toHaveBeenCalled();
        expect(mocks.crearOutbox).not.toHaveBeenCalled();
        expect(mocks.commit).toHaveBeenCalledTimes(2);
    });
    it("actor revocado y propiedad fresca impiden escribir", async () => {
        mocks.actor.mockRejectedValueOnce(new ErrorProcesoSeleccion("Cuenta revocada"));
        expect((await cerrarVacanteAction(5)).error).toBe("Cuenta revocada");
        mocks.vacante.mockResolvedValue(null);
        expect((await cerrarVacanteAction(5)).success).toBe(false);
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
    });
});

describe("RN-VAC-01 solo una empresa aprobada gestiona vacantes (DEC-034, DEC-035)", () => {
    it.each(["SIN_ENVIAR", "PENDIENTE", "REQUIERE_CAMBIOS", "RECHAZADA", "SUSPENDIDA"] as const)("RN-VAC-01 una empresa %s no edita ni elimina, y no llega a bloquear la vacante", async (estatus) => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: estatus });

        expect(await editarVacanteAction(5, { ...datos, titulo: "Título nuevo" })).toEqual({
            success: false, error: "Solo las empresas verificadas pueden editar vacantes.",
        });
        expect(await eliminarVacanteAction(5)).toEqual({
            success: false, error: "Solo las empresas verificadas pueden eliminar vacantes.",
        });
        expect(mocks.vacante).not.toHaveBeenCalled();
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
        expect(mocks.eliminarVacante).not.toHaveBeenCalled();
        expect(mocks.historialEliminar).not.toHaveBeenCalled();
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });

    it("RN-VAC-01 publicar, reactivar y extender dicen lo mismo a una empresa no aprobada; pausar sí puede", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "SUSPENDIDA" });
        expect((await crearVacanteAction(datos)).error).toBe("Solo las empresas verificadas pueden publicar vacantes.");
        mocks.vacante.mockResolvedValue({ ...vacante, estatus: "PAUSADA" });
        expect((await cambiarEstatusVacanteAction(5, "ABIERTA")).error).toBe("Solo las empresas verificadas pueden reactivar vacantes.");
        expect((await extenderVacanteAction(5, enDias(10))).error).toBe("Solo las empresas verificadas pueden extender vacantes.");
        // RN-EMP-07 (KAN-37): cerrar lo decide `permisosEmpresa`, con el motivo según el estado
        expect((await cerrarVacanteAction(5)).error).toBe("Tu cuenta está suspendida: mientras tanto no puedes ver ni responder a tus candidatos.");
        mocks.vacante.mockResolvedValue(vacante);
        expect((await cambiarEstatusVacanteAction(5, "PAUSADA")).success).toBe(true);
    });
});

describe("RN-VAC-09 con postulantes, las condiciones de la vacante no cambian (DEC-034)", () => {
    const conPostulantes = () => mocks.postulaciones.mockResolvedValue(1);

    it("RN-VAC-09 cuenta como postulantes todas las postulaciones menos las canceladas, con la vacante bloqueada", async () => {
        expect((await editarVacanteAction(5, datos)).success).toBe(true);
        expect(mocks.postulaciones).toHaveBeenCalledWith({ where: { vacanteId: 5, estatus: { not: "CANCELADA" } } });
        expect(mocks.postulaciones.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.raw.mock.invocationCallOrder[1]);
    });

    it.each([
        ["sueldo_min", 8000], ["sueldo_max", 15000], ["modalidad", "REMOTO"], ["estado", "Yucatán"],
        ["municipio", "Bacalar"], ["horario", "08:00 - 14:00"], ["tipo_contrato", "TIEMPO_COMPLETO"],
    ] as const)("RN-VAC-09 rechaza cambiar %s sin escribir nada", async (campo, valor) => {
        conPostulantes();
        expect(await editarVacanteAction(5, { ...datos, titulo: "Título nuevo", [campo]: valor })).toEqual({
            success: false, error: MENSAJE_CONDICIONES_FIJAS,
        });
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });

    it("RN-VAC-09 RN-VAC-11 sí guarda título, descripción, requisitos y fecha, y solo eso", async () => {
        conPostulantes();
        const cambios = { titulo: "Desarrollador Backend", descripcion: "Una descripción nueva y suficientemente detallada",
            habilidades_req: ["Node.js"], idiomas_req: ["Inglés - B2"], fecha_limite: enDias(1) };

        expect((await editarVacanteAction(5, { ...datos, ...cambios })).success).toBe(true);
        const { data } = mocks.actualizarVacante.mock.calls[0][0];
        expect(data).toEqual({ ...cambios, fecha_limite: instanteDeFechaGuardada(enDias(1)) });
    });

    it("RN-VAC-09 un horario guardado en otro formato no impide editar el título", async () => {
        conPostulantes();
        const horario = "Lunes a Viernes de 9:00 AM a 6:00 PM";
        mocks.vacante.mockResolvedValue({ ...vacante, horario });
        expect((await editarVacanteAction(5, { ...datos, horario, titulo: "Título nuevo" })).success).toBe(true);
        expect(mocks.actualizarVacante.mock.calls[0][0].data).not.toHaveProperty("horario");
    });

    it("RN-VAC-09 si todas sus postulaciones están canceladas, se edita completa", async () => {
        mocks.postulaciones.mockResolvedValue(0);
        const condiciones = { sueldo_min: 8000, sueldo_max: 9000, modalidad: "REMOTO", estado: "Yucatán",
            municipio: "Mérida", horario: "08:00 - 14:00", tipo_contrato: "TIEMPO_COMPLETO" } as const;

        expect((await editarVacanteAction(5, { ...datos, ...condiciones })).success).toBe(true);
        expect(mocks.actualizarVacante.mock.calls[0][0].data).toMatchObject(condiciones);
    });
});

describe("RN-VAC-11 la fecha límite va de mañana a 90 días (DEC-032)", () => {
    it("RN-VAC-11 crear, editar y extender aceptan mañana y el día 90, y rechazan hoy y el día 91", async () => {
        for (const valida of [enDias(1), enDias(90)]) {
            expect((await crearVacanteAction({ ...datos, fecha_limite: valida })).success).toBe(true);
            expect((await editarVacanteAction(5, { ...datos, fecha_limite: valida })).success).toBe(true);
            expect((await extenderVacanteAction(5, valida)).success).toBe(true);
        }
        for (const invalida of [enDias(0), enDias(91)]) {
            expect((await crearVacanteAction({ ...datos, fecha_limite: invalida })).error).toContain("entre mañana y 90 días");
            expect((await editarVacanteAction(5, { ...datos, fecha_limite: invalida })).error).toContain("entre mañana y 90 días");
            expect((await extenderVacanteAction(5, invalida)).error).toBe("La fecha de cierre debe estar entre mañana y 90 días");
        }
        expect(mocks.crearVacante).toHaveBeenCalledTimes(2);
        expect(mocks.actualizarVacante).toHaveBeenCalledTimes(4);
    });

    it("RN-VAC-11 al editar se puede acortar la fecha límite (PM, 2026-11-09)", async () => {
        mocks.vacante.mockResolvedValue({ ...vacante, fecha_limite: instanteDeFechaGuardada(enDias(80)) });
        expect((await editarVacanteAction(5, { ...datos, fecha_limite: enDias(1) })).success).toBe(true);
        expect(mocks.actualizarVacante.mock.calls[0][0].data).toMatchObject({ fecha_limite: instanteDeFechaGuardada(enDias(1)) });
    });

    it("RN-VAC-11 una fecha guardada a más de 90 días no se acepta tal cual al editar", async () => {
        const lejana = sumarDias(hoyEnChetumal(), 400);
        mocks.vacante.mockResolvedValue({ ...vacante, fecha_limite: instanteDeFechaGuardada(lejana) });
        expect((await editarVacanteAction(5, { ...datos, fecha_limite: lejana })).success).toBe(false);
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
    });
});

describe("RN-VAC-06 cerrar vacante (DEC-033, DEC-067)", () => {
    it("RN-POS-06 una empresa en correcciones que ya fue aprobada cierra su vacante pausada y responde (DEC-019, DEC-033)", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "REQUIERE_CAMBIOS", primeraAprobacionAt: fecha });
        mocks.vacante.mockResolvedValue({ ...vacante, estatus: "PAUSADA" });
        mocks.responder.mockResolvedValue(2);
        expect(await cerrarVacanteAction(5)).toEqual({ success: true, message: "Vacante cerrada. 2 candidatos recibieron «No seleccionada»." });
        expect(mocks.responder).toHaveBeenCalledTimes(1);
    });

    it.each(["ABIERTA", "PAUSADA", "VENCIDA", "CERRADA"] satisfies Vacante["estatus"][])(
        "RN-VAC-06 desde %s cierra y concluye con CAS y responde a los pendientes en la misma transacción", async (estatus) => {
            mocks.vacante.mockResolvedValue({ ...vacante, estatus, cerrada_en: estatus === "CERRADA" ? fecha : null });
            mocks.responder.mockResolvedValue(3);
            expect(await cerrarVacanteAction(5)).toEqual({ success: true,
                message: "Vacante cerrada. 3 candidatos recibieron «No seleccionada»." });
            expect(mocks.actor).toHaveBeenCalledWith(expect.anything(), { usuarioId: 7, rol: "EMPRESA" });
            expect(mocks.raw.mock.calls.map(([sql]) => sql.join("?"))).toEqual([
                'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE',
                'SELECT id FROM "Vacante" WHERE id = ? AND "empresaId" = ? FOR UPDATE',
            ]);
            const ahora = mocks.actualizarVacante.mock.calls[0][0].data.procesoConcluidoAt;
            expect(ahora).toBeInstanceOf(Date);
            expect(mocks.actualizarVacante).toHaveBeenCalledWith({ where: {
                id: 5, empresaId: 19, updatedAt: fecha, estatus, procesoConcluidoAt: null,
            }, data: { procesoConcluidoAt: ahora, causaConclusion: "CANCELADA_EMPRESA", estatus: "CERRADA",
                cerrada_en: estatus === "CERRADA" ? fecha : ahora } });
            // Responde con la vacante ya marcada, con el mismo instante y antes de confirmar la transacción
            expect(mocks.responder).toHaveBeenCalledWith(expect.anything(),
                { id: 5, titulo: "Desarrollador", causaConclusion: "CANCELADA_EMPRESA", empresa }, ahora);
            expect(mocks.responder.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.actualizarVacante.mock.invocationCallOrder[0]);
            expect(mocks.responder.mock.invocationCallOrder[0]).toBeLessThan(mocks.commit.mock.invocationCallOrder[0]);
            // Ya no deja la respuesta a la tarea diaria
            expect(mocks.crearTrabajo).not.toHaveBeenCalled();
            expect(mocks.trabajoActivo).not.toHaveBeenCalled();
            expect(mocks.actualizarAsignaciones).not.toHaveBeenCalled();
            expect(mocks.ocupacion).not.toHaveBeenCalled();
            expect(mocks.revalidar.mock.calls).toEqual([
                ["/empresa/vacantes"],
                ["/inicio"],
                ["/empresa/inicio"],
                ["/empresa/candidatos/[vacanteHashId]", "page"],
                ["/perfil-estudiante-snapshot/[id]", "page"],
                ["/mis-postulaciones"],
            ]);
            for (const orden of mocks.revalidar.mock.invocationCallOrder) {
                expect(orden).toBeGreaterThan(mocks.commit.mock.invocationCallOrder[0]);
            }
        });

    it.each([
        [0, "Vacante cerrada."],
        [1, "Vacante cerrada. 1 candidato recibió «No seleccionada»."],
        [12, "Vacante cerrada. 12 candidatos recibieron «No seleccionada»."],
    ])("RN-VAC-06 con %s pendientes responde «%s»", async (respondidas, mensaje) => {
        mocks.responder.mockResolvedValue(respondidas);
        expect(await cerrarVacanteAction(5)).toEqual({ success: true, message: mensaje });
    });

    it.each([1, 4, 99])("RN-VAC-06 no depende de la capacidad %s ni modifica ofertas y confirmadas", async (numPosiciones) => {
        mocks.vacante.mockResolvedValue({ ...vacante, numPosiciones });
        expect((await cerrarVacanteAction(5)).success).toBe(true);
        expect(mocks.actualizarVacante.mock.calls[0][0].data).not.toHaveProperty("numPosiciones");
        expect(mocks.ocupacion).not.toHaveBeenCalled();
        expect(mocks.actualizarAsignaciones).not.toHaveBeenCalled();
    });

    it.each(["ABIERTA", "PAUSADA", "VENCIDA", "CERRADA"] satisfies Vacante["estatus"][])(
        "RN-VAC-06 cerrar otra vez una vacante ya concluida (%s) no cambia nada", async (estatus) => {
            mocks.vacante.mockResolvedValue({ ...vacante, estatus, procesoConcluidoAt: fecha,
                causaConclusion: "CUPO_CUBIERTO", cerrada_en: fecha });
            for (let intento = 0; intento < 2; intento++) {
                expect(await cerrarVacanteAction(5)).toEqual({ success: true, message: "La vacante ya estaba cerrada." });
            }
            expect(mocks.actualizarVacante).not.toHaveBeenCalled();
            expect(mocks.responder).not.toHaveBeenCalled();
            expect(mocks.crearTrabajo).not.toHaveBeenCalled();
        });

    it.each([
        { estatus_verificacion: "SIN_ENVIAR", primeraAprobacionAt: null, error: "verificadas" },
        { estatus_verificacion: "REQUIERE_CAMBIOS", primeraAprobacionAt: null, error: "verificadas" },
        { estatus_verificacion: "RECHAZADA", primeraAprobacionAt: null, error: "verificadas" },
        { estatus_verificacion: "PENDIENTE", primeraAprobacionAt: fecha, error: "solo puedes consultar" },
        { estatus_verificacion: "SUSPENDIDA", primeraAprobacionAt: fecha, error: "suspendida" },
    ] satisfies { estatus_verificacion: Empresa["estatus_verificacion"]; primeraAprobacionAt: Date | null; error: string }[])(
        "RN-POS-06 no cierra una empresa $estatus_verificacion (DEC-029, DEC-026): rechaza antes de escribir", async ({ error, ...estado }) => {
            mocks.empresa.mockResolvedValue({ ...empresa, ...estado });
            expect((await cerrarVacanteAction(5)).error).toContain(error);
            expect(mocks.vacante).not.toHaveBeenCalled();
            expect(mocks.actualizarVacante).not.toHaveBeenCalled();
            expect(mocks.responder).not.toHaveBeenCalled();
            expect(mocks.revalidar).not.toHaveBeenCalled();
        });

    it.each([0, -3, 1.5, Number.NaN])("un id de vacante no válido (%s) se rechaza sin abrir la transacción", async (id) => {
        expect(await cerrarVacanteAction(id)).toEqual({ success: false, error: "Vacante no válida." });
        expect(mocks.actor).not.toHaveBeenCalled();
        expect(mocks.responder).not.toHaveBeenCalled();
    });

    it("sesión ausente o actor revocado impiden cerrar", async () => {
        mocks.session.mockResolvedValueOnce(null);
        expect((await cerrarVacanteAction(5)).success).toBe(false);
        expect(mocks.actor).not.toHaveBeenCalled();
        mocks.actor.mockRejectedValueOnce(new ErrorProcesoSeleccion("Cuenta inactiva o revocada"));
        expect((await cerrarVacanteAction(5)).error).toBe("Cuenta inactiva o revocada");
        expect(mocks.empresa).not.toHaveBeenCalled();
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
        expect(mocks.responder).not.toHaveBeenCalled();
    });

    it.each([null, { ...vacante, empresaId: 99 }])("la vacante ajena o ausente no se cierra", async (fila) => {
        mocks.vacante.mockResolvedValue(fila);
        expect((await cerrarVacanteAction(5)).success).toBe(false);
        expect(mocks.vacante).toHaveBeenCalledWith({ where: { id: 5, empresaId: 19 } });
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
        expect(mocks.responder).not.toHaveBeenCalled();
    });

    it("CAS fallido de la vacante no responde a nadie ni revalida", async () => {
        mocks.actualizarVacante.mockResolvedValue({ count: 0 });
        expect((await cerrarVacanteAction(5)).error).toContain("cambió");
        expect(mocks.responder).not.toHaveBeenCalled();
        expect(mocks.commit).not.toHaveBeenCalled();
        expect(mocks.abort).toHaveBeenCalledOnce();
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });

    it("RN-VAC-06 si falla responder a un candidato, se deshace todo: la vacante tampoco queda cerrada", async () => {
        mocks.responder.mockRejectedValue(new Error("Prisma SECRET"));
        expect(await cerrarVacanteAction(5)).toEqual({ success: false,
            error: "No se pudo completar la operación. Intenta de nuevo." });
        expect(mocks.actualizarVacante).toHaveBeenCalledOnce();
        expect(mocks.abort).toHaveBeenCalledOnce();
        expect(mocks.commit).not.toHaveBeenCalled();
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });
});

describe("Phase2 admin", () => {
    it.each([
        { origen: "PENDIENTE", accion: () => rechazarEmpresa(19, "Motivo"), nuncaAprobada: true },
        { origen: "PENDIENTE", accion: () => solicitarCorreccion(19, "Asunto", "Mensaje") },
        { origen: "APROBADA", accion: () => enviarCambioDesdeAprobada(19, "Mensaje") },
        { origen: "APROBADA", accion: () => suspenderEmpresa(19, "Motivo") },
    ] satisfies { origen: Empresa["estatus_verificacion"]; accion: () => Promise<{ success: boolean } | { error: string }>; nuncaAprobada?: boolean }[])(
        "mutaciones verifican ADMIN fresco sin OTP y usan CAS", async ({ origen, accion, nuncaAprobada }) => {
        // DEC-084: solo se rechaza a una empresa que nunca fue aprobada
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: origen, ...(nuncaAprobada ? { primeraAprobacionAt: null } : {}) });
        expect(await accion()).toEqual({ success: true });
        expect(mocks.actor).toHaveBeenCalledWith(expect.anything(), { usuarioId: 7, rol: "ADMIN", exigirVerificado: false });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledWith({ where: { id: 19, updatedAt: fecha, estatus_verificacion: origen }, data: expect.anything() });
        expect(mocks.historial).toHaveBeenCalledTimes(1);
    });
    it("aprobacion y reactivacion releen restricciones existentes", async () => {
        expect(await aprobarEmpresa(19)).toEqual({ error: expect.stringContaining("revisión") });
        expect(await reactivarEmpresa(19, "Motivo")).toEqual({ error: expect.stringContaining("rechazadas") });
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });
        expect(await aprobarEmpresa(19)).toEqual({ success: true });
    });
    it("CSF usa estado y fecha de subida como CAS sin columna inventada", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        mocks.documento.mockResolvedValue({ archivoBase64: "pdf", archivoSubidoAt: fecha, resultado: "PENDIENTE" });
        expect(await revisarConstanciaFiscal(19, true)).toEqual({ success: true });
        // DEC-092: la que coincide pasa al espacio de la última validada
        expect(mocks.documentos).toHaveBeenCalledWith({ where: { empresaId: 19, archivoSubidoAt: fecha, resultado: "PENDIENTE" },
            data: expect.objectContaining({ archivoBase64: null, resultado: "VALIDADA", revisadaAt: expect.any(Date), revisadaPorId: 3, validadaBase64: "pdf" }) });
    });
    it("suspension conserva terminal sin revocar ni borrar conclusion", async () => {
        mocks.vacante.mockResolvedValue({ ...vacante, estatus: "CERRADA", procesoConcluidoAt: fecha });
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ success: true });
        expect(mocks.vacantes).toHaveBeenCalledWith({ where: { empresaId: 19, estatus: "ABIERTA" }, select: { id: true }, orderBy: { id: "asc" } });
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
        expect(mocks.ocupacion).not.toHaveBeenCalled();
    });
    it("conflicto empresa no escribe documentos/historial ni envia correo", async () => {
        mocks.actualizarEmpresa.mockResolvedValue({ count: 0 });
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ error: expect.stringContaining("cambió") });
        expect(mocks.documentos).not.toHaveBeenCalled();
        expect(mocks.historial).not.toHaveBeenCalled();
        expect(mocks.email).not.toHaveBeenCalled();
    });
    it("perfil admin ausente impide suspension antes de bloquear empresa", async () => {
        mocks.actor.mockResolvedValue({ id: 7, rol: "ADMIN", estadoCuenta: "ACTIVA" as const, deletedAt: null, verifiedAt: null,
            empresa: null, estudiante: null, admin: null });
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ error: expect.stringContaining("permisos") });
        expect(mocks.raw).not.toHaveBeenCalled();
        expect(mocks.actualizarEmpresa).not.toHaveBeenCalled();
    });
    it("CSF CAS fallido y DB desconocida retornan errores seguros", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        mocks.documento.mockResolvedValue({ archivoBase64: "pdf", archivoSubidoAt: fecha, resultado: "PENDIENTE" });
        mocks.documentos.mockResolvedValue({ count: 0 });
        expect(await revisarConstanciaFiscal(19, true)).toEqual({ error: expect.stringContaining("cambió") });
        mocks.documentos.mockRejectedValue(new Error("Prisma SECRET"));
        expect(await revisarConstanciaFiscal(19, true)).toEqual({ error: "No se pudo registrar la revisión de la constancia." });
    });
});

describe("Phase2 vencimiento lazy", () => {
    afterEach(() => {
        vi.useRealTimers();
    });
    it("RN-VAC-04 conserva la vacante hasta las 23:59 de su fecha límite y las terminales al releer", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-11T04:59:00.000Z")); // 10 nov, 23:59 en Chetumal
        for (const limite of ["2026-11-10T00:00:00.000Z", "2026-11-10T05:00:00.000Z"]) {
            mocks.vacante.mockResolvedValue({ ...vacante, fecha_limite: new Date(limite) });
            await sincronizarVacantesVencidas(19);
        }
        mocks.vacante.mockResolvedValue({ ...vacante, estatus: "CERRADA", fecha_limite: new Date(2000, 0, 1) });
        await sincronizarVacantesVencidas(19);
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
    });
    it("relee bajo lock y no vence fecha extendida", async () => {
        await sincronizarVacantesVencidas(19);
        expect(mocks.actualizarVacante).not.toHaveBeenCalled();
        expect(mocks.empresas).toHaveBeenCalledWith({ where: { id: 19 }, select: { id: true }, orderBy: { id: "asc" } });
    });
    it("RN-VAC-04 a las 00:00 de Chetumal vence con CAS y el corte de la tarea diaria", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-11T05:00:00.000Z")); // 11 nov, 00:00 en Chetumal
        mocks.vacante.mockResolvedValue({ ...vacante, fecha_limite: new Date("2026-11-10T05:00:00.000Z"), estatus: "PAUSADA" });
        await sincronizarVacantesVencidas();
        const cambio = mocks.actualizarVacante.mock.calls[0][0];
        expect(cambio.data).toEqual({ estatus: "VENCIDA" });
        expect(cambio.where).toEqual({ id: 5, empresaId: 19, updatedAt: fecha, estatus: "PAUSADA", procesoConcluidoAt: null,
            fecha_limite: { lt: new Date("2026-11-11T00:00:00.000Z") } });
        const filtro = mocks.vacantes.mock.calls[0][0].where?.fecha_limite;
        expect(filtro).toEqual({ lt: new Date("2026-11-11T00:00:00.000Z") });
        // RN-ADM-07 (DEC-050, KAN-47): también este vencimiento queda en la bitácora como «Sistema»
        expect(mocks.bitacora).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "SISTEMA", adminId: null, actorNombre: null, accion: "VACANTE_VENCIDA", objetivoTipo: "VACANTE",
            objetivoId: 5, motivo: null, antes: { estatus: "PAUSADA" }, despues: { estatus: "VENCIDA" },
        } });
        vi.useRealTimers();
    });
});
