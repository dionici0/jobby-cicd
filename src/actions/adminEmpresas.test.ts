import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma, EstatusEmpresa, type Empresa, type Vacante } from "@prisma/client";
import type { bloquearCuentaActor } from "@/lib/postulaciones/transaccion";
import type { getSession } from "@/lib/session";
import type { sendEmail } from "@/lib/mail";
import type { revalidatePath } from "next/cache";

type CuentaLeida = Awaited<ReturnType<typeof bloquearCuentaActor>> & { correo: string };
type EmpresaLeida = Pick<Empresa, "id" | "usuarioId" | "updatedAt" | "estatus_verificacion" |
    "rfc" | "razon_social" | "estado" | "municipio" | "contactoAutorizado" | "descripcion" | "logo_url" | "fotos_empresa" |
    "primeraAprobacionAt" | "estatusAntesDeSuspension">;
type VacanteLeida = Pick<Vacante, "id" | "empresaId" | "updatedAt" | "estatus" | "procesoConcluidoAt" | "cerrada_en" | "causaConclusion">;
type TxPrueba = {
    $queryRaw: (sql: TemplateStringsArray, ...valores: unknown[]) => Promise<unknown>;
    user: { findUnique: (args: Prisma.UserFindUniqueArgs) => Promise<CuentaLeida | null> };
    empresa: {
        findUnique: (args: Prisma.EmpresaFindUniqueArgs) => Promise<EmpresaLeida | null>;
        updateMany: (args: Prisma.EmpresaUpdateManyArgs) => Promise<Prisma.BatchPayload>;
    };
    documentoVerificacionEmpresa: {
        findUnique: (args: Prisma.DocumentoVerificacionEmpresaFindUniqueArgs) => Promise<{
            archivoBase64: string | null; archivoSubidoAt: Date | null; resultado: "PENDIENTE" | "VALIDADA";
        } | null>;
        updateMany: (args: Prisma.DocumentoVerificacionEmpresaUpdateManyArgs) => Promise<Prisma.BatchPayload>;
    };
    vacante: {
        findMany: (args: Prisma.VacanteFindManyArgs) => Promise<{ id: number }[]>;
        findUnique: (args: Prisma.VacanteFindUniqueArgs) => Promise<VacanteLeida | null>;
        updateMany: (args: Prisma.VacanteUpdateManyArgs) => Promise<Prisma.BatchPayload>;
    };
    historialComunicacion: { create: (args: Prisma.HistorialComunicacionCreateArgs) => Promise<void> };
    outboxEvento: { create: (args: Prisma.OutboxEventoCreateArgs) => Promise<void> };
    asignacionPlaza: { updateMany: (args: Prisma.AsignacionPlazaUpdateManyArgs) => Promise<Prisma.BatchPayload> };
    postulacion: { updateMany: (args: Prisma.PostulacionUpdateManyArgs) => Promise<Prisma.BatchPayload> };
    postulacionEvento: { create: (args: Prisma.PostulacionEventoCreateArgs) => Promise<void> };
    trabajoCierre: { create: (args: Prisma.TrabajoCierreCreateArgs) => Promise<void> };
    bitacoraAdmin: { create: (args: Prisma.BitacoraAdminCreateArgs) => Promise<void> };
    perfilComunidad: { upsert: (args: Prisma.PerfilComunidadUpsertArgs) => Promise<void> };
    admin: { findUnique: (args: Prisma.AdminFindUniqueArgs) => Promise<{ nombre: string; apellidoPaterno: string } | null> };
    notificacion: { createMany: (args: Prisma.NotificacionCreateManyArgs) => Promise<Prisma.BatchPayload> };
    bandejaEstado: { upsert: (args: Prisma.BandejaEstadoUpsertArgs) => Promise<void> };
};
type TransaccionPrueba = (callback: (tx: TxPrueba) => Promise<unknown>, opciones?: {
    isolationLevel?: Prisma.TransactionIsolationLevel; maxWait?: number; timeout?: number;
}) => Promise<unknown>;

const mocks = vi.hoisted(() => ({
    session: vi.fn<typeof getSession>(),
    transaccion: vi.fn<TransaccionPrueba>(),
    raw: vi.fn<TxPrueba["$queryRaw"]>(),
    usuario: vi.fn<TxPrueba["user"]["findUnique"]>(),
    empresa: vi.fn<TxPrueba["empresa"]["findUnique"]>(),
    estado: vi.fn<TxPrueba["empresa"]["updateMany"]>(),
    documento: vi.fn<TxPrueba["documentoVerificacionEmpresa"]["findUnique"]>(),
    documentos: vi.fn<TxPrueba["documentoVerificacionEmpresa"]["updateMany"]>(),
    vacantes: vi.fn<TxPrueba["vacante"]["findMany"]>(),
    vacante: vi.fn<TxPrueba["vacante"]["findUnique"]>(),
    estadoVacante: vi.fn<TxPrueba["vacante"]["updateMany"]>(),
    asignaciones: vi.fn<TxPrueba["asignacionPlaza"]["updateMany"]>(),
    postulaciones: vi.fn<TxPrueba["postulacion"]["updateMany"]>(),
    eventos: vi.fn<TxPrueba["postulacionEvento"]["create"]>(),
    trabajos: vi.fn<TxPrueba["trabajoCierre"]["create"]>(),
    historial: vi.fn<TxPrueba["historialComunicacion"]["create"]>(),
    outbox: vi.fn<TxPrueba["outboxEvento"]["create"]>(),
    bitacora: vi.fn<TxPrueba["bitacoraAdmin"]["create"]>(),
    perfilComunidad: vi.fn<TxPrueba["perfilComunidad"]["upsert"]>(),
    perfilAdmin: vi.fn<TxPrueba["admin"]["findUnique"]>(),
    campana: vi.fn<TxPrueba["notificacion"]["createMany"]>(),
    bandeja: vi.fn<TxPrueba["bandejaEstado"]["upsert"]>(),
    commit: vi.fn<(escrituras: string[]) => void>(),
    abort: vi.fn<(escrituras: string[]) => void>(),
    email: vi.fn<typeof sendEmail>(),
    revalidar: vi.fn<typeof revalidatePath>(),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaccion } }));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.email }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));

import * as permisos from "@/lib/permisosAdmin";
import { aprobarEmpresa, rechazarEmpresa, solicitarCorreccion, enviarCambioDesdeAprobada,
    suspenderEmpresa, reactivarEmpresa, revisarConstanciaFiscal } from "./adminEmpresas";
import { huellaConstancia } from "@/lib/empresas/constanciaValidada";

const fecha = new Date(2026, 5, 15, 12);
const cuenta: CuentaLeida = { id: 7, rol: "ADMIN", estadoCuenta: "ACTIVA" as const, deletedAt: null, verifiedAt: null,
    empresa: null, estudiante: null, admin: { id: 3, esSuperAdmin: false }, correo: "empresa@example.test" };
const empresa: EmpresaLeida = { id: 19, usuarioId: 41, updatedAt: fecha, estatus_verificacion: "APROBADA",
    rfc: "AAA010101AAA", razon_social: "Empresa", estado: "Quintana Roo", municipio: "Chetumal",
    contactoAutorizado: true, descripcion: "Servicios", logo_url: "logo", fotos_empresa: ["foto"],
    primeraAprobacionAt: fecha, estatusAntesDeSuspension: null };
const vacante: VacanteLeida = { id: 5, empresaId: 19, updatedAt: fecha, estatus: "ABIERTA", procesoConcluidoAt: null,
    cerrada_en: null, causaConclusion: null };
const enlaceLogin = `${process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000"))}/login`;
let escrituras: string[];

beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    escrituras = [];
    mocks.session.mockResolvedValue({ userId: 7 });
    mocks.usuario.mockResolvedValue(cuenta);
    mocks.empresa.mockResolvedValue(empresa);
    mocks.vacantes.mockResolvedValue([{ id: 5 }, { id: 9 }]);
    mocks.vacante.mockImplementation(async (args) => ({ ...vacante, id: args.where.id ?? 5 }));
    mocks.documento.mockResolvedValue({ archivoBase64: "pdf", archivoSubidoAt: fecha, resultado: "PENDIENTE" });
    mocks.estado.mockImplementation(async () => { escrituras.push("empresa"); return { count: 1 }; });
    mocks.documentos.mockImplementation(async () => { escrituras.push("documentos"); return { count: 1 }; });
    mocks.estadoVacante.mockImplementation(async () => { escrituras.push("vacante"); return { count: 1 }; });
    mocks.historial.mockImplementation(async () => { escrituras.push("historial"); });
    mocks.outbox.mockImplementation(async () => { escrituras.push("outbox"); });
    mocks.bitacora.mockImplementation(async () => { escrituras.push("bitacora"); });
    mocks.perfilAdmin.mockResolvedValue({ nombre: "Rosa", apellidoPaterno: "Díaz" });
    mocks.campana.mockImplementation(async () => { escrituras.push("campana"); return { count: 1 }; });
    const tx: TxPrueba = {
        $queryRaw: mocks.raw,
        user: { findUnique: mocks.usuario },
        empresa: { findUnique: mocks.empresa, updateMany: mocks.estado },
        documentoVerificacionEmpresa: { findUnique: mocks.documento, updateMany: mocks.documentos },
        vacante: { findMany: mocks.vacantes, findUnique: mocks.vacante, updateMany: mocks.estadoVacante },
        historialComunicacion: { create: mocks.historial },
        outboxEvento: { create: mocks.outbox },
        asignacionPlaza: { updateMany: mocks.asignaciones },
        postulacion: { updateMany: mocks.postulaciones },
        postulacionEvento: { create: mocks.eventos },
        trabajoCierre: { create: mocks.trabajos },
        bitacoraAdmin: { create: mocks.bitacora },
        perfilComunidad: { upsert: mocks.perfilComunidad },
        admin: { findUnique: mocks.perfilAdmin },
        notificacion: { createMany: mocks.campana },
        bandejaEstado: { upsert: mocks.bandeja },
    };
    mocks.transaccion.mockImplementation(async (callback) => {
        escrituras = [];
        try {
            const resultado = await callback(tx);
            mocks.commit([...escrituras]);
            return resultado;
        } catch (error) {
            mocks.abort([...escrituras]);
            throw error;
        }
    });
});

const decisiones = [
    { nombre: "aprobar", estado: "PENDIENTE", accion: () => aprobarEmpresa(19), asunto: "¡Felicidades! Cuenta Aprobada en Joby",
        titulo: "¡Tu empresa ha sido verificada!", tipoColor: "SUCCESS",
        mensaje: "Nos complace informarte que tu perfil ha sido aprobado por la administración. Ya puedes comenzar a publicar vacantes y conectar con el talento de la UT Chetumal.", historial: false },
    { nombre: "rechazar", estado: "PENDIENTE", accion: () => rechazarEmpresa(19, "Motivo"), asunto: "Actualización sobre tu cuenta - Joby",
        titulo: "Tu solicitud no fue aprobada", tipoColor: "DANGER",
        mensaje: 'La escuela no aprobó tu solicitud por el siguiente motivo:\n\n"Motivo"\n\nSi la escuela decide reabrirla, te avisaremos para que corrijas tus datos. Si tienes dudas, comunícate con Vinculación de la UT Chetumal.', historial: true },
    { nombre: "corregir", estado: "PENDIENTE", accion: () => solicitarCorreccion(19, "Asunto", "Mensaje"), asunto: "Acción Requerida: Asunto",
        titulo: "Se requieren correcciones en tu perfil", tipoColor: "WARNING",
        mensaje: 'El administrador ha revisado tu perfil y solicita realizar los siguientes cambios para poder aprobar tu cuenta:\n\n"Mensaje"\n\nPor favor, ingresa a tu panel para realizar las correcciones solicitadas.', historial: true },
    { nombre: "corregir aprobada", estado: "APROBADA", accion: () => enviarCambioDesdeAprobada(19, "Mensaje"), asunto: "Acción Requerida: Cambios en tu cuenta",
        titulo: "Necesitamos que actualices tu información", tipoColor: "WARNING",
        mensaje: 'Tu cuenta verificada debe pasar nuevamente por revisión.\n\n"Mensaje"\n\nRealiza los ajustes solicitados y vuelve a enviar tu solicitud. Tu constancia fiscal sigue validada, salvo que cambies tu RFC o tu razón social: en ese caso tendrás que adjuntar una nueva.\n\nMientras tanto tus vacantes abiertas quedan pausadas. Puedes marcar candidatos «En revisión», rechazarlos o cerrar una vacante, pero no seleccionar. Cuando la escuela apruebe tu cuenta, reabre tus vacantes desde «Mis Vacantes».', historial: true },
    { nombre: "suspender", estado: "APROBADA", accion: () => suspenderEmpresa(19, "Motivo"), asunto: "AVISO IMPORTANTE: Cuenta suspendida",
        titulo: "Tu cuenta fue suspendida", tipoColor: "DANGER",
        mensaje: 'La escuela suspendió tu cuenta por el siguiente motivo:\n\n"Motivo"\n\nTus vacantes abiertas se pausaron y no reciben postulaciones, y mientras tanto no puedes ver a tus candidatos. Si la suspensión no se levanta en 30 días, tus vacantes se cerrarán y Joby avisará a cada candidato en proceso. Si tienes dudas, comunícate con Vinculación de la UT Chetumal.', historial: true },
    { nombre: "reactivar", estado: "SUSPENDIDA", accion: () => reactivarEmpresa(19, "Motivo"), asunto: "Se levantó la suspensión de tu cuenta - Joby",
        titulo: "Tu cuenta vuelve a estar activa", tipoColor: "SUCCESS",
        mensaje: 'Motivo\n\nTu empresa vuelve a estar verificada. Tus vacantes siguen pausadas: reábrelas desde «Mis Vacantes» cuando quieras.', historial: true },
] satisfies { nombre: string; estado: EstatusEmpresa; accion: () => Promise<{ success: boolean } | { error: string }>;
    asunto: string; titulo: string; tipoColor: string; mensaje: string; historial: boolean }[];

/** DEC-084: solo se rechaza a una empresa que nunca fue aprobada. */
const nuncaAprobadaSi = (nombre: string) => (nombre === "rechazar" ? { primeraAprobacionAt: null } : {});

describe("notificaciones administrativas durables", () => {
    it.each(decisiones)("$nombre confirma estado/historial/outbox juntos sin enviar correo", async (decision) => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: decision.estado, ...nuncaAprobadaSi(decision.nombre) });
        if (decision.nombre === "aprobar") mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });
        expect(await decision.accion()).toEqual({ success: true });
        expect(mocks.transaccion).toHaveBeenCalledTimes(1);
        expect(mocks.outbox).toHaveBeenCalledTimes(1);
        expect(mocks.outbox).toHaveBeenCalledWith({ data: {
            tipo: "ESTATUS_EMPRESA", postulacionId: null, destinatarioEmail: cuenta.correo,
            asunto: decision.asunto, titulo: decision.titulo, mensaje: decision.mensaje, tipoColor: decision.tipoColor,
            enlaceTexto: "Ir a mi Panel", enlace: enlaceLogin,
            claveDeduplicacion: expect.stringMatching(/^estatus-empresa:19:[0-9a-f-]{36}$/),
            estado: "PENDIENTE", notBefore: expect.any(Date),
        } });
        expect(mocks.usuario).toHaveBeenLastCalledWith({ where: { id: 41 }, select: { correo: true } });
        expect(mocks.historial).toHaveBeenCalledTimes(decision.historial ? 1 : 0);
        expect(mocks.commit.mock.calls[0][0].slice(-2)).toEqual(["outbox", "campana"]);
        expect(mocks.revalidar.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.commit.mock.invocationCallOrder[0]);
        expect(mocks.email).not.toHaveBeenCalled();
    });

    it.each(decisiones)("RN-EMP-06 $nombre deja el aviso en la campana de la empresa, en la misma operación del correo (DEC-053)", async (decision) => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: decision.estado, ...nuncaAprobadaSi(decision.nombre),
            ...(decision.nombre === "reactivar" ? { estatusAntesDeSuspension: "APROBADA" } : {}) });
        if (decision.nombre === "aprobar") mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });
        expect(await decision.accion()).toEqual({ success: true });
        expect(mocks.campana).toHaveBeenCalledExactlyOnceWith({ data: [{
            usuarioId: empresa.usuarioId, tipo: "GENERAL", titulo: decision.titulo, mensaje: decision.mensaje, enlace: "/empresa/inicio",
        }] });
        expect(mocks.bandeja).toHaveBeenCalledWith({
            where: { usuarioId: empresa.usuarioId }, create: { usuarioId: empresa.usuarioId, revision: BigInt(1) },
            update: { revision: { increment: BigInt(1) } },
        });
        expect(mocks.commit).toHaveBeenCalledTimes(1);
    });

    const EN_BITACORA: Record<string, { accion: string; destino: EstatusEmpresa; motivo: string | null }> = {
        aprobar: { accion: "EMPRESA_APROBADA", destino: "APROBADA", motivo: null },
        rechazar: { accion: "EMPRESA_RECHAZADA", destino: "RECHAZADA", motivo: "Motivo" },
        corregir: { accion: "EMPRESA_CORRECCIONES_PEDIDAS", destino: "REQUIERE_CAMBIOS", motivo: "Mensaje" },
        "corregir aprobada": { accion: "EMPRESA_CORRECCIONES_PEDIDAS", destino: "REQUIERE_CAMBIOS", motivo: "Mensaje" },
        suspender: { accion: "EMPRESA_SUSPENDIDA", destino: "SUSPENDIDA", motivo: "Motivo" },
        reactivar: { accion: "EMPRESA_REACTIVADA", destino: "APROBADA", motivo: "Motivo" },
    };

    it.each(decisiones)("RN-ADM-07 $nombre deja en la bitácora quién, el motivo y el estado antes y después (DEC-050)", async (decision) => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: decision.estado, ...nuncaAprobadaSi(decision.nombre),
            ...(decision.nombre === "reactivar" ? { estatusAntesDeSuspension: "APROBADA" } : {}) });
        if (decision.nombre === "aprobar") mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });
        expect(await decision.accion()).toEqual({ success: true });
        const esperado = EN_BITACORA[decision.nombre];
        expect(mocks.bitacora).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "ADMIN", adminId: 3, actorNombre: "Rosa Díaz", accion: esperado.accion, objetivoTipo: "EMPRESA", objetivoId: 19,
            motivo: esperado.motivo, antes: { estatus: decision.estado },
            despues: decision.nombre === "corregir aprobada" ? { estatus: esperado.destino, csfNueva: false } : { estatus: esperado.destino },
        } });
        // HZ-57: refresca las rutas reales del panel, no `/admin/dashboard`
        expect(mocks.revalidar).toHaveBeenCalledWith("/admin");
        expect(mocks.revalidar).toHaveBeenCalledWith("/admin/empresas");
        expect(mocks.revalidar).toHaveBeenCalledWith("/admin/empresas/19");
        expect(mocks.revalidar).not.toHaveBeenCalledWith("/admin/dashboard");
        // HZ-36: el historial de mensajes guarda el nombre del admin en la fecha
        if (decision.historial) expect(mocks.historial.mock.calls[0][0].data).toMatchObject({ adminId: 3, adminNombre: "Rosa Díaz" });
    });

    it("suspension bloquea actor/empresa/vacantes ordenadas y conserva CAS/conclusion", async () => {
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ success: true });
        expect(mocks.raw.mock.calls.map(([sql, ...valores]) => ({ sql: sql.join("?"), valores }))).toEqual([
            { sql: 'SELECT id FROM "User" WHERE id = ? FOR SHARE', valores: [7] },
            // Revisión de KAN-43: la cuenta de la empresa antes que su Empresa, como en la desactivación y la baja
            { sql: 'SELECT id FROM "User" WHERE id = ? FOR SHARE', valores: [empresa.usuarioId] },
            { sql: 'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE', valores: [19] },
            { sql: 'SELECT id FROM "Vacante" WHERE id = ? AND "empresaId" = ? FOR UPDATE', valores: [5, 19] },
            { sql: 'SELECT id FROM "Vacante" WHERE id = ? AND "empresaId" = ? FOR UPDATE', valores: [9, 19] },
        ]);
        expect(mocks.vacantes).toHaveBeenCalledWith({ where: { empresaId: 19, estatus: "ABIERTA" }, select: { id: true }, orderBy: { id: "asc" } });
        // RN-EMP-09 (DEC-026): se guarda desde cuándo está suspendida
        expect(mocks.estado).toHaveBeenCalledWith({ where: { id: 19, updatedAt: fecha, estatus_verificacion: "APROBADA" },
            data: { estatus_verificacion: "SUSPENDIDA", motivo_rechazo: "Motivo", estatusAntesDeSuspension: "APROBADA", suspendidaAt: expect.any(Date) } });
        expect(mocks.estadoVacante).toHaveBeenNthCalledWith(1, { where: { id: 5, empresaId: 19, updatedAt: fecha,
            estatus: "ABIERTA", procesoConcluidoAt: null }, data: { estatus: "PAUSADA" } });
        expect(mocks.commit).toHaveBeenCalledWith(["empresa", "documentos", "vacante", "vacante", "bitacora", "historial", "outbox", "campana"]);
    });

    it.each(decisiones)("$nombre aborta si falla outbox y no responde success", async (decision) => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: decision.estado, ...nuncaAprobadaSi(decision.nombre) });
        if (decision.nombre === "aprobar") mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });
        mocks.outbox.mockRejectedValue(new Error("Prisma SECRET"));
        expect(await decision.accion()).toEqual({ error: expect.not.stringContaining("SECRET") });
        expect(mocks.abort).toHaveBeenCalledTimes(1);
        expect(mocks.commit).not.toHaveBeenCalled();
        expect(mocks.revalidar).not.toHaveBeenCalled();
        expect(mocks.email).not.toHaveBeenCalled();
        if (decision.nombre === "suspender") {
            expect(mocks.abort).toHaveBeenCalledWith(["empresa", "documentos", "vacante", "vacante", "bitacora", "historial"]);
        }
    });

    it("reintento de aborto recuperable descarta la clave anterior y confirma una sola cola", async () => {
        mocks.outbox.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("abort", { code: "P2034", clientVersion: "6" }));
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ success: true });
        expect(mocks.abort).toHaveBeenCalledTimes(1);
        expect(mocks.commit).toHaveBeenCalledTimes(1);
        const claves = mocks.outbox.mock.calls.map(([args]) => args.data.claveDeduplicacion);
        expect(claves).toHaveLength(2);
        expect(claves[0]).not.toBe(claves[1]);
        expect(mocks.commit.mock.calls[0][0].filter((escritura) => escritura === "outbox")).toHaveLength(1);
    });

    it("destinatario ausente aborta en lugar de confirmar sin cola", async () => {
        mocks.usuario.mockImplementation(async (args) => args.where.id === 7 ? cuenta : null);
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ error: expect.stringContaining("correo") });
        expect(mocks.abort).toHaveBeenCalledTimes(1);
        expect(mocks.commit).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });
});

describe("autorizacion y politicas existentes", () => {
    it.each([
        { destino: "RECHAZADA", origenes: ["PENDIENTE"], accion: () => rechazarEmpresa(19, "Motivo") },
        { destino: "REQUIERE_CAMBIOS", origenes: ["PENDIENTE"], accion: () => solicitarCorreccion(19, "Asunto", "Mensaje") },
        { destino: "REQUIERE_CAMBIOS (cambios a aprobada)", origenes: ["APROBADA"], accion: () => enviarCambioDesdeAprobada(19, "Mensaje") },
        { destino: "SUSPENDIDA", origenes: ["APROBADA", "REQUIERE_CAMBIOS"], accion: () => suspenderEmpresa(19, "Motivo") },
        { destino: "su estado de origen", origenes: ["RECHAZADA", "SUSPENDIDA"], accion: () => reactivarEmpresa(19, "Motivo") },
        { destino: "APROBADA", origenes: ["PENDIENTE"], accion: () => aprobarEmpresa(19) },
    ].flatMap((decision) => Object.values(EstatusEmpresa)
        .filter((origen) => !decision.origenes.includes(origen))
        .map((origen) => ({ ...decision, origen }))))(
        "RN-ADM-03 la matriz rechaza $origen -> $destino sin efectos incluso destino duplicado", async (decision) => {
            mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: decision.origen });
            expect(await decision.accion()).toEqual({ error: expect.any(String) });
            expect(mocks.abort).toHaveBeenCalledWith([]);
            expect(mocks.estado).not.toHaveBeenCalled();
            expect(mocks.documentos).not.toHaveBeenCalled();
            expect(mocks.estadoVacante).not.toHaveBeenCalled();
            expect(mocks.vacantes).not.toHaveBeenCalled();
            expect(mocks.historial).not.toHaveBeenCalled();
            expect(mocks.outbox).not.toHaveBeenCalled();
            expect(mocks.email).not.toHaveBeenCalled();
            expect(mocks.commit).not.toHaveBeenCalled();
            expect(mocks.revalidar).not.toHaveBeenCalled();
        });

    it.each([aprobarEmpresa, (id: number) => enviarCambioDesdeAprobada(id, "Mensaje")])(
        "decision ya aplicada no duplica efectos administrativos", async (accion) => {
            mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion:
                accion === aprobarEmpresa ? "APROBADA" : "REQUIERE_CAMBIOS" });
            expect(await accion(19)).toEqual({ error: expect.any(String) });
            expect(mocks.abort).toHaveBeenCalledWith([]);
            expect(mocks.estado).not.toHaveBeenCalled();
            expect(mocks.documentos).not.toHaveBeenCalled();
            expect(mocks.historial).not.toHaveBeenCalled();
            expect(mocks.outbox).not.toHaveBeenCalled();
            expect(mocks.revalidar).not.toHaveBeenCalled();
        });

    it("RN-EMP-04 pedir cambios a una aprobada conserva la CSF validada si el admin no pide otra (PM, 2026-11-19)", async () => {
        expect(await enviarCambioDesdeAprobada(19, "Mensaje")).toEqual({ success: true });
        expect(mocks.documentos).not.toHaveBeenCalled();
        expect(mocks.commit).toHaveBeenCalledWith(["empresa", "vacante", "vacante", "bitacora", "historial", "outbox", "campana"]);
    });

    it("RN-EMP-08 pedir cambios a una aprobada pausa sus vacantes abiertas en la misma operación (DEC-019)", async () => {
        mocks.vacante.mockImplementation(async (args) => ({ ...vacante, id: args.where.id ?? 5,
            estatus: args.where.id === 9 ? "VENCIDA" : "ABIERTA" }));
        expect(await enviarCambioDesdeAprobada(19, "Mensaje")).toEqual({ success: true });
        expect(mocks.vacantes).toHaveBeenCalledWith({ where: { empresaId: 19, estatus: "ABIERTA" }, select: { id: true }, orderBy: { id: "asc" } });
        expect(mocks.estadoVacante).toHaveBeenCalledTimes(1);
        expect(mocks.estadoVacante).toHaveBeenCalledWith({ where: { id: 5, empresaId: 19, updatedAt: fecha,
            estatus: "ABIERTA", procesoConcluidoAt: null }, data: { estatus: "PAUSADA" } });
        expect(mocks.postulaciones).not.toHaveBeenCalled();
        // La empresa se bloquea antes que sus vacantes
        expect(mocks.raw.mock.calls.map(([sql]) => sql.join("?"))).toEqual([
            'SELECT id FROM "User" WHERE id = ? FOR SHARE',
            'SELECT id FROM "User" WHERE id = ? FOR SHARE',
            'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE',
            'SELECT id FROM "Vacante" WHERE id = ? AND "empresaId" = ? FOR UPDATE',
            'SELECT id FROM "Vacante" WHERE id = ? AND "empresaId" = ? FOR UPDATE',
        ]);
        expect(mocks.revalidar).toHaveBeenCalledWith("/mis-postulaciones");
        expect(mocks.revalidar).toHaveBeenCalledWith("/empresa/vacantes");
    });

    it("RN-EMP-08 si una vacante cambió mientras se pausaba, no cambia nada", async () => {
        mocks.estadoVacante.mockResolvedValue({ count: 0 });
        expect(await enviarCambioDesdeAprobada(19, "Mensaje")).toEqual({ error: expect.stringContaining("cambió") });
        expect(mocks.commit).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("RN-EMP-19 DEC-084 a una empresa que ya fue aprobada no se le rechaza: dice qué hacer y no cambia nada", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE", primeraAprobacionAt: fecha });
        expect(await rechazarEmpresa(19, "Motivo")).toEqual({
            error: "Esta empresa ya fue aprobada antes: no se rechaza. Regrésala a correcciones y suspéndela, o desactiva su cuenta.",
        });
        expect(mocks.estado).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();

        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE", primeraAprobacionAt: null });
        expect(await rechazarEmpresa(19, "Motivo")).toEqual({ success: true });
    });

    it("RN-EMP-04 si el admin pide una CSF nueva, se reinicia y el correo lo dice (DEC-021)", async () => {
        expect(await enviarCambioDesdeAprobada(19, "Mensaje", true)).toEqual({ success: true });
        expect(mocks.documentos).toHaveBeenCalledWith({ where: { empresaId: 19 }, data: {
            archivoBase64: null, archivoSubidoAt: null, resultado: "PENDIENTE", revisadaAt: null, revisadaPorId: null,
        } });
        expect(mocks.outbox.mock.calls[0][0].data.mensaje).toContain("adjunta una Constancia de Situación Fiscal nueva");
        expect(mocks.commit).toHaveBeenCalledWith(["empresa", "documentos", "vacante", "vacante", "bitacora", "historial", "outbox", "campana"]);
        expect(mocks.bitacora.mock.calls[0][0].data).toMatchObject({ despues: { estatus: "REQUIERE_CAMBIOS", csfNueva: true } });
    });

    it("correccion desde PENDIENTE conserva dictamen VALIDADA y solo limpia documentos pendientes", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        mocks.documento.mockResolvedValue({ archivoBase64: "pdf", archivoSubidoAt: fecha, resultado: "VALIDADA" });
        expect(await solicitarCorreccion(19, "Asunto", "Mensaje")).toEqual({ success: true });
        expect(mocks.documentos).toHaveBeenCalledWith({ where: { empresaId: 19, resultado: "PENDIENTE" }, data: {
            archivoBase64: null, archivoSubidoAt: null, revisadaAt: null, revisadaPorId: null,
        } });
    });

    it.each(["ABIERTA", "PAUSADA", "VENCIDA", "CERRADA"] satisfies Vacante["estatus"][])(
        "suspension de %s solo pausa intake sin tocar reservas confirmadas ni historial", async (estatus) => {
            mocks.vacante.mockImplementation(async (args) => ({ ...vacante, id: args.where.id ?? 5, estatus,
                cerrada_en: estatus === "CERRADA" ? fecha : null }));
            expect(await suspenderEmpresa(19, "Motivo")).toEqual({ success: true });
            expect(mocks.estadoVacante).toHaveBeenCalledTimes(estatus === "ABIERTA" ? 2 : 0);
            for (const [args] of mocks.estadoVacante.mock.calls) expect(args.data).toEqual({ estatus: "PAUSADA" });
            expect(mocks.asignaciones).not.toHaveBeenCalled();
            expect(mocks.postulaciones).not.toHaveBeenCalled();
            expect(mocks.eventos).not.toHaveBeenCalled();
            expect(mocks.trabajos).not.toHaveBeenCalled();
        });

    it.each(["ABIERTA", "PAUSADA", "VENCIDA", "CERRADA"] satisfies Vacante["estatus"][])(
        "suspension preserva proceso formal concluido incluso %s historica", async (estatus) => {
            mocks.vacante.mockResolvedValue({ ...vacante, estatus, procesoConcluidoAt: fecha,
                causaConclusion: "CUPO_CUBIERTO", cerrada_en: fecha });
            expect(await suspenderEmpresa(19, "Motivo")).toEqual({ success: true });
            expect(mocks.estadoVacante).not.toHaveBeenCalled();
            expect(mocks.asignaciones).not.toHaveBeenCalled();
            expect(mocks.postulaciones).not.toHaveBeenCalled();
            expect(mocks.eventos).not.toHaveBeenCalled();
            expect(mocks.trabajos).not.toHaveBeenCalled();
        });

    it("RN-EMP-10 reactivacion no reabre vacantes", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "SUSPENDIDA" });
        expect(await reactivarEmpresa(19, "Motivo")).toEqual({ success: true });
        expect(mocks.vacantes).not.toHaveBeenCalled();
        expect(mocks.estadoVacante).not.toHaveBeenCalled();
    });

    it.each(["APROBADA", "REQUIERE_CAMBIOS"] as const)(
        "RN-EMP-10 levantar la suspensión regresa a %s sin tocar la CSF (DEC-022, DEC-063)", async (origen) => {
            mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "SUSPENDIDA", estatusAntesDeSuspension: origen });
            expect(await reactivarEmpresa(19, "Ya se aclaró")).toEqual({ success: true });
            expect(mocks.estado).toHaveBeenCalledWith({ where: { id: 19, updatedAt: fecha, estatus_verificacion: "SUSPENDIDA" }, data: {
                estatus_verificacion: origen, motivo_rechazo: origen === "REQUIERE_CAMBIOS" ? "Ya se aclaró" : null, estatusAntesDeSuspension: null,
                // RN-EMP-09: la siguiente suspensión contará su propio plazo
                suspendidaAt: null,
            } });
            expect(mocks.documentos).not.toHaveBeenCalled();
            expect(mocks.historial).toHaveBeenCalledWith({ data: expect.objectContaining({ mensaje: "Ya se aclaró", tipo: "AVISO_GENERAL" }) });
        },
    );

    it("RN-EMP-10 reabrir un rechazo lo manda a correcciones con CSF nueva y el motivo visible", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "RECHAZADA", primeraAprobacionAt: null });
        expect(await reactivarEmpresa(19, "Reabrimos tu caso")).toEqual({ success: true });
        expect(mocks.estado).toHaveBeenCalledWith(expect.objectContaining({ data: {
            estatus_verificacion: "REQUIERE_CAMBIOS", motivo_rechazo: "Reabrimos tu caso", estatusAntesDeSuspension: null, suspendidaAt: null,
        } }));
        expect(mocks.documentos).toHaveBeenCalledWith({ where: { empresaId: 19 }, data: {
            archivoBase64: null, archivoSubidoAt: null, resultado: "PENDIENTE", revisadaAt: null, revisadaPorId: null,
        } });
        expect(mocks.outbox.mock.calls[0][0].data.mensaje).toContain("adjunta una Constancia de Situación Fiscal nueva");
    });

    it("RN-ADM-03 en correcciones se suspende solo si ya había sido aprobada, y guarda de dónde viene (DEC-047, DEC-063)", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "REQUIERE_CAMBIOS", primeraAprobacionAt: null });
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ error: "Solo se puede suspender una empresa en correcciones si ya había sido aprobada." });
        expect(mocks.estado).not.toHaveBeenCalled();

        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "REQUIERE_CAMBIOS", primeraAprobacionAt: fecha });
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ success: true });
        expect(mocks.estado).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estatusAntesDeSuspension: "REQUIERE_CAMBIOS" }) }));
        // PM, 2026-11-19: una CSF subida sin revisar se borra; una validada no se toca
        expect(mocks.documentos).toHaveBeenCalledWith({ where: { empresaId: 19, resultado: "PENDIENTE" }, data: {
            archivoBase64: null, archivoSubidoAt: null, revisadaAt: null, revisadaPorId: null,
        } });
    });

    it.each([
        { nombre: "rechazar", accion: () => rechazarEmpresa(19, "   ") },
        { nombre: "suspender", accion: () => suspenderEmpresa(19, "") },
        { nombre: "reactivar", accion: () => reactivarEmpresa(19, " ") },
        { nombre: "cambios a aprobada", accion: () => enviarCambioDesdeAprobada(19, "") },
        { nombre: "corrección sin asunto", accion: () => solicitarCorreccion(19, " ", "Mensaje") },
        { nombre: "motivo de más de 1000", accion: () => rechazarEmpresa(19, "x".repeat(1001)) },
    ])("RN-EMP-05 el servidor exige el motivo y el asunto ($nombre)", async ({ accion }) => {
        expect(await accion()).toEqual({ error: expect.any(String) });
        expect(mocks.transaccion).not.toHaveBeenCalled();
    });

    it("RN-EMP-03 no aprueba un perfil incompleto y dice qué falta (DEC-028)", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE", logo_url: null, fotos_empresa: [] });
        mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });
        expect(await aprobarEmpresa(19)).toEqual({ error: "No se puede aprobar todavía. Falta: Logo de la empresa, Fotos de instalaciones." });
        expect(mocks.estado).not.toHaveBeenCalled();
    });

    it("RN-EMP-04 aprobar guarda que la empresa ya fue aprobada, sin cambiar la primera fecha", async () => {
        mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE", primeraAprobacionAt: null });
        expect(await aprobarEmpresa(19)).toEqual({ success: true });
        expect(mocks.estado.mock.calls[0][0].data.primeraAprobacionAt).toBeInstanceOf(Date);

        mocks.estado.mockClear();
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE", primeraAprobacionAt: fecha });
        expect(await aprobarEmpresa(19)).toEqual({ success: true });
        expect(mocks.estado.mock.calls[0][0].data.primeraAprobacionAt).toBe(fecha);
    });

    it("RN-EMP-14 (HZ-48) aprobar crea el perfil de comunidad de la empresa, en la misma operación, si no lo tiene", async () => {
        mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE", primeraAprobacionAt: null });

        expect(await aprobarEmpresa(19)).toEqual({ success: true });

        expect(mocks.perfilComunidad).toHaveBeenCalledWith({
            where: { empresaId: 19 },
            create: { empresaId: 19, presenciaSocialActiva: true, permitirPropuestas: true, mostrarEnInternet: true },
            update: {},
        });
        expect(mocks.transaccion).toHaveBeenCalledTimes(1);
    });

    it("RN-EMP-14 si no se puede aprobar, no se crea el perfil de comunidad", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE", logo_url: null });
        mocks.documento.mockResolvedValue({ archivoBase64: null, archivoSubidoAt: fecha, resultado: "VALIDADA" });

        expect(await aprobarEmpresa(19)).toEqual({ error: expect.any(String) });
        expect(mocks.perfilComunidad).not.toHaveBeenCalled();
    });

    it("CAS de vacante abierta fallido aborta suspension antes de historial y outbox", async () => {
        mocks.estadoVacante.mockResolvedValue({ count: 0 });
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ error: expect.stringContaining("cambió") });
        expect(mocks.commit).not.toHaveBeenCalled();
        expect(mocks.historial).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("admin regular fresco sin OTP conserva permiso", async () => {
        expect(cuenta.verifiedAt).toBeNull();
        expect(cuenta.admin?.esSuperAdmin).toBe(false);
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ success: true });
        expect(mocks.usuario).toHaveBeenNthCalledWith(1, { where: { id: 7 }, select: {
            id: true, rol: true, estadoCuenta: true, deletedAt: true, verifiedAt: true,
            empresa: { select: { id: true } }, estudiante: { select: { id: true } },
            admin: { select: { id: true, esSuperAdmin: true } },
        } });
    });

    it.each([
        { ...cuenta, rol: "EMPRESA" }, { ...cuenta, estadoCuenta: "DESACTIVADA" as const }, { ...cuenta, estadoCuenta: "BAJA_SOLICITADA" as const },
        { ...cuenta, admin: null },
    ] satisfies CuentaLeida[])("rechaza cuenta fresca sin autoridad", async (usuario) => {
        mocks.usuario.mockResolvedValue(usuario);
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ error: expect.any(String) });
        expect(mocks.empresa).not.toHaveBeenCalled();
        expect(mocks.estado).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
        expect(mocks.commit).not.toHaveBeenCalled();
    });

    it("permiso administrativo se evalua dentro del callback antes de bloquear empresa", async () => {
        const permiso = vi.spyOn(permisos, "puedeAcceder").mockReturnValue(false);
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ error: expect.stringContaining("permisos") });
        expect(permiso).toHaveBeenCalledWith({ rol: "ADMIN", esSuperAdmin: false }, "admin.empresas.suspender");
        expect(mocks.raw).toHaveBeenCalledTimes(1);
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("restricciones de origen siguen vigentes para aprobar/cambiar aprobada/reactivar", async () => {
        expect(await aprobarEmpresa(19)).toEqual({ error: expect.stringContaining("revisión") });
        expect(await reactivarEmpresa(19, "Motivo")).toEqual({ error: expect.stringContaining("rechazadas") });
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        expect(await enviarCambioDesdeAprobada(19, "Mensaje")).toEqual({ error: expect.stringContaining("aprobada") });
        expect(mocks.estado).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("aprobacion exige CSF validada fresca", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        expect(await aprobarEmpresa(19)).toEqual({ error: expect.stringContaining("Constancia") });
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("CAS fallido aborta antes de historial/outbox", async () => {
        mocks.estado.mockResolvedValue({ count: 0 });
        expect(await suspenderEmpresa(19, "Motivo")).toEqual({ error: expect.stringContaining("cambió") });
        expect(mocks.historial).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
        expect(mocks.commit).not.toHaveBeenCalled();
    });

    it("DEC-092 la CSF que coincide se conserva como la última validada, con su huella, y no inventa una notificación", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        expect(await revisarConstanciaFiscal(19, true)).toEqual({ success: true });
        expect(mocks.documentos).toHaveBeenCalledWith({ where: { empresaId: 19, archivoSubidoAt: fecha, resultado: "PENDIENTE" },
            data: {
                archivoBase64: null, resultado: "VALIDADA", revisadaAt: expect.any(Date), revisadaPorId: 3,
                validadaBase64: "pdf", validadaSubidaAt: fecha, validadaRevisadaAt: expect.any(Date), validadaSha256: huellaConstancia("pdf"),
            } });
        expect(mocks.outbox).not.toHaveBeenCalled();
        expect(mocks.commit).toHaveBeenCalledWith(["documentos", "bitacora"]);
    });

    it.each([[true, "VALIDADA", null], [false, "CORRECCION_REQUERIDA", "El RFC no coincide"]] as const)(
        "RN-EMP-12 cada revisión de la CSF (coincide=%s) queda en la bitácora con su resultado (DEC-021)", async (coincide, resultado, motivo) => {
            mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
            expect(await revisarConstanciaFiscal(19, coincide, motivo ?? undefined)).toEqual({ success: true });
            // KAN-47: con el nombre del admin en la fecha; si no coincide, también el cambio a correcciones
            expect(mocks.bitacora).toHaveBeenCalledExactlyOnceWith({
                data: {
                    actorTipo: "ADMIN", adminId: 3, actorNombre: "Rosa Díaz", accion: "CSF_REVISADA", objetivoTipo: "EMPRESA",
                    objetivoId: 19, motivo,
                    // DEC-092: con la huella del PDF revisado
                    ...(coincide
                        ? { despues: { resultado, sha256: huellaConstancia("pdf") } }
                        : { antes: { estatus: "PENDIENTE" }, despues: { resultado, estatus: "REQUIERE_CAMBIOS", sha256: huellaConstancia("pdf") } }),
                },
            });
        },
    );

    it("DEC-092 la CSF que no coincide se borra y la última validada no se toca", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        expect(await revisarConstanciaFiscal(19, false, "El RFC no coincide")).toEqual({ success: true });
        const { data } = mocks.documentos.mock.calls[0][0] as { data: Record<string, unknown> };
        expect(data).toMatchObject({ archivoBase64: null, resultado: "CORRECCION_REQUERIDA" });
        expect(Object.keys(data).filter((campo) => campo.startsWith("validada"))).toEqual([]);
    });

    it("RN-EMP-18 la discrepancia exige escribir qué no coincide", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        expect(await revisarConstanciaFiscal(19, false)).toEqual({ error: "Escribe qué no coincide en la constancia." });
        expect(mocks.transaccion).not.toHaveBeenCalled();
    });

    it("RN-EMP-18 la discrepancia regresa a correcciones con el motivo, historial y correo en una sola operación (DEC-020)", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        expect(await revisarConstanciaFiscal(19, false, "  El RFC no coincide con la razón social  ")).toEqual({ success: true });
        expect(mocks.estado).toHaveBeenCalledWith({ where: { id: 19, updatedAt: fecha, estatus_verificacion: "PENDIENTE" },
            data: { estatus_verificacion: "REQUIERE_CAMBIOS", motivo_rechazo: "El RFC no coincide con la razón social" } });
        expect(mocks.historial).toHaveBeenCalledWith({ data: {
            empresaId: 19, adminId: 3, adminNombre: "Rosa Díaz", asunto: "La constancia fiscal no coincide",
            mensaje: "El RFC no coincide con la razón social", tipo: "CORRECCION_DATOS",
        } });
        expect(mocks.outbox.mock.calls[0][0].data).toMatchObject({ titulo: "Tu constancia fiscal no coincide", tipoColor: "WARNING" });
        expect(mocks.commit).toHaveBeenCalledWith(["documentos", "bitacora", "empresa", "historial", "outbox", "campana"]);
    });

    it("RN-EMP-12 si la revisión no se guarda, tampoco queda en la bitácora", async () => {
        mocks.empresa.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        mocks.documentos.mockResolvedValue({ count: 0 });
        expect(await revisarConstanciaFiscal(19, true)).toEqual({ error: "La constancia cambió. Recarga la página." });
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });
});
