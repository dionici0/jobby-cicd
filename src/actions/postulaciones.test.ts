import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { Prisma, type Empresa, type Postulacion, type Vacante } from "@prisma/client";
import type { UsuarioAutenticadoDetallado } from "@/lib/auth/requireUser";
import { construirSnapshotVacante, type EstudianteParaSnapshot } from "@/lib/postulaciones/snapshot";
import { MENSAJE_CONDICIONES_CAMBIARON_AL_REACTIVAR } from "@/lib/vacanteCondiciones";

type VacanteCompleta = Vacante & { empresa: Empresa & { usuario: { id: number; correo: string } } };
type PostCompleta = Postulacion & { vacante: VacanteCompleta; estudiante: EstudianteParaSnapshot & { usuario: { id: number; correo: string } } };

const mocks = vi.hoisted(() => {
    const tx = {
        user: { findUnique: vi.fn<(args: Prisma.UserFindUniqueArgs) => Promise<UsuarioAutenticadoDetallado | null>>() },
        estudiante: { findUnique: vi.fn<(args: Prisma.EstudianteFindUniqueArgs) => Promise<EstudianteParaSnapshot | null>>() },
        vacante: { findUnique: vi.fn<(args: Prisma.VacanteFindUniqueArgs) => Promise<VacanteCompleta | null>>() },
        postulacion: {
            findUnique: vi.fn<(args: Prisma.PostulacionFindUniqueArgs) => Promise<PostCompleta | null>>(),
            create: vi.fn<(args: Prisma.PostulacionCreateArgs) => Promise<Postulacion>>(),
            updateMany: vi.fn<(args: Prisma.PostulacionUpdateManyArgs) => Promise<{ count: number }>>(),
        },
        postulacionEvento: {
            create: vi.fn<(args: Prisma.PostulacionEventoCreateArgs) => Promise<void>>(),
            count: vi.fn<(args: Prisma.PostulacionEventoCountArgs) => Promise<number>>(),
        },
        outboxEvento: {
            create: vi.fn<(args: Prisma.OutboxEventoCreateArgs) => Promise<void>>(),
            upsert: vi.fn<(args: Prisma.OutboxEventoUpsertArgs) => Promise<void>>(),
            updateMany: vi.fn<(args: Prisma.OutboxEventoUpdateManyArgs) => Promise<{ count: number }>>(),
        },
        notificacion: { create: vi.fn<(args: Prisma.NotificacionCreateArgs) => Promise<void>>() },
        archivoCV: { upsert: vi.fn<(args: Prisma.ArchivoCVUpsertArgs) => Promise<{ id: number }>>() },
        $queryRaw: vi.fn<(query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>>(),
        $executeRaw: vi.fn<(query: TemplateStringsArray, ...values: unknown[]) => Promise<number>>(),
    };
    return {
        tx,
        transaction: vi.fn(async <T>(callback: (cliente: typeof tx) => Promise<T>): Promise<T> => callback(tx)),
        auth: vi.fn<() => Promise<UsuarioAutenticadoDetallado | null>>(),
        vacante: vi.fn<(args: Prisma.VacanteFindUniqueArgs) => Promise<VacanteCompleta | null>>(),
        post: vi.fn<(args: Prisma.PostulacionFindUniqueArgs) => Promise<PostCompleta | null>>(),
        ruta: vi.fn<(args: Prisma.PostulacionFindFirstArgs) => Promise<{ vacanteId: number } | null>>(),
    };
});

vi.mock("@/lib/prisma", () => ({ prisma: {
    $transaction: mocks.transaction,
    vacante: { findUnique: mocks.vacante },
    postulacion: { findUnique: mocks.post, findFirst: mocks.ruta },
} }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/intentPostulacion", () => ({ limpiarIntencionPostular: vi.fn() }));
vi.mock("@/lib/postulaciones/seleccionarCandidato", () => ({ seleccionarCandidatoService: vi.fn() }));

import {
    postularVacanteAction, cancelarPostulacionAction, reactivarPostulacionAction,
    marcarPostulacionVistaAction, cambiarEstatusPostulacionAction, verificarPostulacionExistente,
} from "./postulaciones";
import * as accionesPostulacion from "./postulaciones";
import { MENSAJES_PREDETERMINADOS, confirmacionDecision } from "@/lib/postulaciones/textosDecision";
import { revalidatePath } from "next/cache";
import { AVISO_CANCELADA_CON_LA_CUENTA } from "@/lib/reglasPostulacion";
import { AVISO_CONFIRMAR_TRAMITES_ESTADIA } from "@/lib/avisoEstadia";
import { seleccionarCandidatoService } from "@/lib/postulaciones/seleccionarCandidato";

const fecha = new Date("2026-09-01T12:00:00Z");
const empresa: Empresa = {
    id: 1, usuarioId: 7, nombre_comercial: "Empresa de prueba", descripcion: null,
    logo_url: null, banner_url: null, sitio_web: null, enlaces: null,
    razon_social: "Empresa de prueba", rfc: "EPT010101AAA", estado: "Quintana Roo", municipio: "Chetumal",
    nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null, cargo_contacto: "Reclutadora",
    telefono_contacto: null, contactoAutorizado: true, contactoAutorizadoAt: fecha,
    fotos_empresa: [], estatus_verificacion: "APROBADA", motivo_rechazo: null, primeraAprobacionAt: null, estatusAntesDeSuspension: null, suspendidaAt: null, solicitudEnviadaAt: null, resumenPostulacionesHasta: null,
    createdAt: fecha, updatedAt: fecha,
};
const estudiante: EstudianteParaSnapshot = {
    id: 42, usuarioId: 9, universidadId: 1, carreraId: 1,
    nombre: "Diego", apellidoPaterno: "Perez", apellidoMaterno: null, matricula: "1234567890",
    foto_perfil_url: null, estado: "Quintana Roo", municipio: "Chetumal", telefono: null, tipos_contrato: [],
    reubicacion: "NO_DISPONIBLE", bio: "Estudiante de software", estatus_academico: "ACTIVO", periodo_academico: 6,
    habilidades: ["React"], idiomas: [], enlaces: null, cvArchivoId: 55, perfil_completado_at: fecha,
    perfil_publico: false, compartir_experiencia: true, compartir_proyectos: true,
    compartir_habilidades: true, compartir_idiomas: true, compartir_educacion: true, compartir_cv: false,
    cambio_carrera_usado: false, nombre_modificado_at: null, createdAt: fecha, updatedAt: fecha,
    universidad: { id: 1, nombre: "UT", siglas: "UT", tipo_periodo: "CUATRIMESTRE" },
    carrera: { id: 1, nombre: "Software" }, experiencias: [], experienciasAcreditadas: [], proyectos: [], educacion_extra: [],
};
const cuentaEmpresa: UsuarioAutenticadoDetallado = {
    id: 7, correo: "empresa@example.test", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const,
    verifiedAt: fecha, deletedAt: null, empresa, estudiante: null, admin: null,
};
const cuentaEstudiante: UsuarioAutenticadoDetallado = {
    ...cuentaEmpresa, id: 9, correo: "estudiante@example.test", rol: "ESTUDIANTE", empresa: null, estudiante,
};
const vacante: VacanteCompleta = {
    id: 3, empresaId: 1, titulo: "Practicas", descripcion: "Desarrollo", tipo_contrato: "ESTADIA",
    modalidad: "PRESENCIAL", estado: null, municipio: null, horario: null, habilidades_req: [], idiomas_req: [],
    sueldo_min: null, sueldo_max: null, estatus: "ABIERTA", fecha_limite: null, cerrada_en: null,
    numPosiciones: 1, procesoConcluidoAt: null, causaConclusion: null, createdAt: fecha, updatedAt: fecha,
    empresa: { ...empresa, usuario: { id: 7, correo: cuentaEmpresa.correo } },
};
function post(cambios: Partial<Postulacion> = {}): PostCompleta {
    return {
        id: 12, estudianteId: 42, vacanteId: 3, estatus: "ENVIADA", editableHasta: fecha, version: 1,
        primeraVistaAt: null, resueltaAt: null, canceladaAt: null, cvArchivoId: null,
        // La copia de la vacante con la que se postuló (las mismas condiciones que la vacante de prueba)
        perfil_snapshot: null, vacante_snapshot: construirSnapshotVacante(vacante), motivoResolucion: null, createdAt: fecha, updatedAt: fecha,
        ...cambios, vacante, estudiante: { ...estudiante, usuario: { id: 9, correo: cuentaEstudiante.correo } },
    };
}
function formulario({ aceptaTramitesEstadia = true }: { aceptaTramitesEstadia?: boolean } = {}): FormData {
    const data = new FormData();
    data.set("vacanteId", "3");
    data.set("opcionCV", "perfil");
    // La vacante de prueba es de estadía: el modal manda la casilla marcada (RN-POS-16)
    if (aceptaTramitesEstadia) data.set("aceptaTramitesEstadia", "true");
    return data;
}
function usarEstudiante() {
    mocks.auth.mockResolvedValue(cuentaEstudiante);
    mocks.tx.user.findUnique.mockImplementation(async ({ where }) => where.id === cuentaEstudiante.id ? cuentaEstudiante : cuentaEmpresa);
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.transaction.mockImplementation(async (callback) => callback(mocks.tx));
    mocks.auth.mockResolvedValue(cuentaEmpresa);
    mocks.tx.user.findUnique.mockResolvedValue(cuentaEmpresa);
    mocks.vacante.mockResolvedValue(vacante);
    mocks.tx.vacante.findUnique.mockResolvedValue(vacante);
    mocks.post.mockResolvedValue(post());
    mocks.tx.postulacion.findUnique.mockResolvedValue(post());
    mocks.tx.estudiante.findUnique.mockResolvedValue(estudiante);
    mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.postulacion.create.mockResolvedValue(post());
    mocks.tx.postulacionEvento.count.mockResolvedValue(0);
    mocks.tx.$queryRaw.mockResolvedValue([]);
});

describe("protocolo transaccional de postulaciones", () => {
    it("bloquea cuenta, empresa, vacante y post antes de escribir la primera vista y su evento", async () => {
        expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: true, estatusActual: "VISTA", versionActual: 2 });
        const consultas = mocks.tx.$queryRaw.mock.calls.map(([sql]) => sql.join("?"));
        expect(consultas).toEqual([
            'SELECT id FROM "User" WHERE id = ? FOR SHARE',
            'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE',
            'SELECT id FROM "Vacante" WHERE id = ? FOR UPDATE',
            'SELECT id FROM "Postulacion" WHERE id = ? FOR UPDATE',
        ]);
        expect(mocks.transaction).toHaveBeenCalledTimes(1);
        // HZ-67: «La empresa ha visualizado…» es de Joby, y la tarjeta no lo muestra como mensaje
        expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ secuencia: 2, tipo: "VISTA", autorMensaje: "JOBY" }) });
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledWith({
            where: expect.objectContaining({ id: 12, vacanteId: 3, version: 1, estatus: "ENVIADA", editableHasta: { lte: expect.any(Date) } }),
            data: expect.objectContaining({ estatus: "VISTA", version: { increment: 1 } }),
        });
    });

    it("repite su propia primera vista con version anterior sin duplicar evento", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "VISTA", version: 2, primeraVistaAt: fecha }));
        expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: true, estatusActual: "VISTA", versionActual: 2 });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
    });

    it("no permite abrir una candidatura cancelada aunque ya cambiara de version", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "CANCELADA", version: 2, primeraVistaAt: fecha }));
        expect(await marcarPostulacionVistaAction(12, 1)).toMatchObject({ success: false });
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
    });

    it.each(["EN_REVISION", "ACEPTADA", "RECHAZADA"] as const)("una apertura ya procesada a %s devuelve estado/version vigentes sin decidir de nuevo", async (estatus) => {
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus, version: 2, primeraVistaAt: fecha }));
        expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: true, estatusActual: estatus, versionActual: 2 });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
    });

    it("una post ya VISTA devuelve version actual aunque no coincida con la esperada", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "VISTA", version: 5, primeraVistaAt: fecha }));
        expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: true, estatusActual: "VISTA", versionActual: 5 });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
    });

    it("una post ENVIADA con version distinta devuelve conflicto", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ version: 2 }));
        expect(await marcarPostulacionVistaAction(12, 1)).toMatchObject({ success: false, error: expect.stringContaining("cambió") });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
    });

    it("aborta antes del evento cuando CAS de primera vista falla sin fallback", async () => {
        mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 0 });
        expect(await marcarPostulacionVistaAction(12, 1)).toMatchObject({ success: false, error: expect.stringContaining("cambió") });
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
        expect(mocks.transaction).toHaveBeenCalledTimes(1);
    });

    it("no declara exito si falla el evento dentro de la transaccion de vista", async () => {
        mocks.tx.postulacionEvento.create.mockRejectedValue(new Error("SQL secreto"));
        expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: false, error: "Error al marcar como vista." });
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("reintenta solamente el aborto recuperable de base de datos", async () => {
        mocks.transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("aborto", { code: "P2034", clientVersion: "6.19.2" }));
        expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: true, estatusActual: "VISTA", versionActual: 2 });
        expect(mocks.transaction).toHaveBeenCalledTimes(2);
        expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledTimes(1);
    });

    it("una version de revision obsoleta devuelve conflicto sin replay", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ version: 2, estatus: "VISTA" }));
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "EN_REVISION", versionEsperada: 1, mensajePublico: "Revisamos tu perfil." })).toMatchObject({ error: expect.stringContaining("actualizada") });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.transaction).toHaveBeenCalledTimes(1);
    });

    it("verifica gracia fresca tanto en vista como en revision", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ editableHasta: new Date(Date.now() + 60000) }));
        expect(await marcarPostulacionVistaAction(12, 1)).toMatchObject({ success: false });
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "EN_REVISION", mensajePublico: "Revisamos tu perfil." })).toHaveProperty("error");
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it.each(["SUSPENDIDA", "PENDIENTE"] as const)("rechaza empresa %s despues del lock aunque auth vio APROBADA", async (estatus_verificacion) => {
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, empresa: { ...vacante.empresa, estatus_verificacion } });
        expect(await marcarPostulacionVistaAction(12, 1)).toMatchObject({ success: false });
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "RECHAZADA", mensajePublico: "Gracias por participar." })).toHaveProperty("error");
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it.each([
        { estadoCuenta: "DESACTIVADA" as const }, { estadoCuenta: "BAJA_SOLICITADA" as const }, { rol: "ESTUDIANTE" as const }, { verifiedAt: null, estadoCuenta: "PENDIENTE" as const },
    ])("rechaza permisos revocados despues de auth: %j", async (cambios) => {
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuentaEmpresa, ...cambios });
        expect(await marcarPostulacionVistaAction(12, 1)).toMatchObject({ success: false });
        expect(mocks.tx.vacante.findUnique).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("usa perfil empresa fresco para ownership", async () => {
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuentaEmpresa, empresa: { ...empresa, id: 99 } });
        expect(await marcarPostulacionVistaAction(12)).toMatchObject({ success: false });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    describe.each(["PAUSADA", "VENCIDA", "CERRADA"] as const)("convocatoria %s sin conclusion", (estatus) => {
        it.each(["EN_REVISION", "RECHAZADA", "VISTA"] as const)("permite decidir %s con CAS de propietario y proceso abierto", async (nuevoEstatus) => {
            mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus, procesoConcluidoAt: null });

            expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus, versionEsperada: 1, mensajePublico: "Gracias por participar." })).toEqual({ success: true, message: confirmacionDecision(nuevoEstatus) });
            expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledWith({
                where: {
                    id: 12, vacanteId: 3, version: 1, estatus: "ENVIADA",
                    editableHasta: { lte: expect.any(Date) },
                    vacante: { empresaId: 1, procesoConcluidoAt: null },
                },
                data: expect.objectContaining({ estatus: nuevoEstatus, version: { increment: 1 } }),
            });
            expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ secuencia: 2, tipo: nuevoEstatus }) });
            // RN-NOT-04 (DEC-054): «Vista» solo cambia el estado; RN-NOT-03 (DEC-053, KAN-43): solo «No seleccionada»
            // va también por correo
            expect(mocks.tx.notificacion.create).toHaveBeenCalledTimes(nuevoEstatus === "VISTA" ? 0 : 1);
            expect(mocks.tx.outboxEvento.create).toHaveBeenCalledTimes(nuevoEstatus === "RECHAZADA" ? 1 : 0);
            expect(mocks.tx.$executeRaw).toHaveBeenCalledTimes(nuevoEstatus === "VISTA" ? 0 : 1);
            expect(revalidatePath).toHaveBeenCalled();
        });
    });

    describe.each(["ABIERTA", "PAUSADA", "VENCIDA", "CERRADA"] as const)("convocatoria %s concluida bajo lock", (estatus) => {
        it.each(["EN_REVISION", "RECHAZADA", "VISTA"] as const)("bloquea decision %s sin mutaciones ni efectos", async (nuevoEstatus) => {
            mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus, procesoConcluidoAt: fecha });

            expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus, versionEsperada: 1, mensajePublico: "Gracias por participar." })).toEqual({ error: "El proceso de selección ya concluyó. Solo puedes consultar el expediente." });
            expect(mocks.transaction).toHaveBeenCalledTimes(1);
            expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
            expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
            expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
            expect(mocks.tx.notificacion.create).not.toHaveBeenCalled();
            expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
            expect(mocks.tx.outboxEvento.upsert).not.toHaveBeenCalled();
            expect(mocks.tx.outboxEvento.updateMany).not.toHaveBeenCalled();
            expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
            expect(seleccionarCandidatoService).not.toHaveBeenCalled();
            expect(revalidatePath).not.toHaveBeenCalled();
        });

        it("permite registrar primera vista como metadata de lectura, no decision", async () => {
            mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus, procesoConcluidoAt: fecha });

            expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: true, estatusActual: "VISTA", versionActual: 2 });
            expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledWith({
                where: {
                    id: 12, vacanteId: 3, estatus: "ENVIADA", version: 1,
                    editableHasta: { lte: expect.any(Date) },
                },
                data: { estatus: "VISTA", primeraVistaAt: expect.any(Date), version: { increment: 1 } },
            });
            expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tipo: "VISTA", secuencia: 2 }) });
            expect(mocks.tx.notificacion.create).not.toHaveBeenCalled();
            expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
            expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
        });
    });

    it("no crea auditoria ni efectos dependientes si falla CAS de revision", async () => {
        mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 0 });
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "EN_REVISION", versionEsperada: 1, mensajePublico: "Estamos revisando tu perfil." })).toHaveProperty("error");
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledTimes(1);
        expect(mocks.tx.postulacion.updateMany.mock.calls[0][0].where).toMatchObject({
            vacante: { empresaId: 1, procesoConcluidoAt: null },
        });
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.notificacion.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("RN-NOT-04 marcar «Vista» solo cambia el estado, sin aviso ni correo, como abrir el expediente (DEC-054)", async () => {
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "VISTA", mensajePublico: "Hemos visto tu perfil." })).toMatchObject({ success: true });
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estatus: "VISTA" }) }));
        expect(mocks.tx.notificacion.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
    });

    it("RN-NOT-03 «En revisión» va solo a la campana; «No seleccionada», a la campana y por correo (DEC-053, KAN-43)", async () => {
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "EN_REVISION", versionEsperada: 1, mensajePublico: "Te revisamos." })).toMatchObject({ success: true });
        expect(mocks.tx.notificacion.create).toHaveBeenCalledTimes(1);
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();

        vi.clearAllMocks();
        mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 1 });
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "RECHAZADA", versionEsperada: 1, mensajePublico: "Gracias." })).toMatchObject({ success: true });
        expect(mocks.tx.notificacion.create).toHaveBeenCalledTimes(1);
        expect(mocks.tx.outboxEvento.create).toHaveBeenCalledExactlyOnceWith({ data: expect.objectContaining({
            tipo: "CAMBIO_ESTATUS", claveDeduplicacion: "postulacion-estatus:12:RECHAZADA:2",
        }) });
    });

    it("delega aceptacion validada fuera de la transaccion de revision", async () => {
        vi.mocked(seleccionarCandidatoService).mockResolvedValue({ success: true });
        mocks.ruta.mockResolvedValue({ vacanteId: 3 });
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "ACEPTADA", versionEsperada: 1, mensajePublico: "Te ofrecemos una plaza." })).toMatchObject({ success: true });
        expect(mocks.transaction).not.toHaveBeenCalled();
        expect(mocks.ruta).toHaveBeenCalledWith({ where: { id: 12, vacante: { empresaId: 1 } }, select: { vacanteId: true } });
    });

    it("no delega una version invalida", async () => {
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "ACEPTADA", versionEsperada: -1 })).toHaveProperty("error");
        expect(seleccionarCandidatoService).not.toHaveBeenCalled();
    });
});

describe("RN-POS-06 lo que decide una empresa según su estado (RN-EMP-07, KAN-37)", () => {
    /** La empresa en ese estado, tanto en la sesión como ya bloqueada dentro de la transacción. */
    function empresaEn(estatus_verificacion: Empresa["estatus_verificacion"], primeraAprobacionAt: Date | null = fecha) {
        const fila = { ...empresa, estatus_verificacion, primeraAprobacionAt };
        mocks.auth.mockResolvedValue({ ...cuentaEmpresa, empresa: fila });
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus: "PAUSADA", empresa: { ...vacante.empresa, ...fila } });
    }

    it("RN-POS-06 en correcciones, abrir el expediente lo marca «Vista» (PM, 2026-11-19)", async () => {
        empresaEn("REQUIERE_CAMBIOS");
        expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: true, estatusActual: "VISTA", versionActual: 2 });
    });

    it.each(["EN_REVISION", "RECHAZADA"] as const)("RN-POS-06 en correcciones puede pasar a %s (DEC-019)", async (nuevoEstatus) => {
        empresaEn("REQUIERE_CAMBIOS");
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus, versionEsperada: 1 })).toEqual({ success: true, message: confirmacionDecision(nuevoEstatus) });
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledTimes(1);
    });

    it("RN-POS-06 en correcciones no selecciona: «Seleccionada» es definitiva (DEC-019)", async () => {
        empresaEn("REQUIERE_CAMBIOS");
        const res = await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "ACEPTADA", mensajePublico: "Te seleccionamos." });
        expect(res).toEqual({ error: expect.stringContaining("pero no seleccionar") });
        expect(seleccionarCandidatoService).not.toHaveBeenCalled();
    });

    it("RN-POS-06 en revisión tras reenviar sus correcciones solo consulta: ni «Vista» ni decisiones (DEC-029)", async () => {
        empresaEn("PENDIENTE");
        expect(await marcarPostulacionVistaAction(12, 1)).toEqual({ success: false, error: "Mientras la escuela revisa tu solicitud solo puedes consultar a tus candidatos." });
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "RECHAZADA" })).toEqual({ error: "Mientras la escuela revisa tu solicitud solo puedes consultar a tus candidatos." });
        expect(mocks.transaction).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("RN-EMP-07 una empresa suspendida no decide (DEC-026)", async () => {
        empresaEn("SUSPENDIDA");
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "EN_REVISION" })).toEqual({ error: expect.stringContaining("suspendida") });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("RN-POS-06 si la escuela la suspende mientras decide, la transacción lo ve con la empresa bloqueada", async () => {
        empresaEn("REQUIERE_CAMBIOS");
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, empresa: { ...vacante.empresa, estatus_verificacion: "SUSPENDIDA", primeraAprobacionAt: fecha } });
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "RECHAZADA" })).toEqual({ error: expect.stringContaining("suspendida") });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });
});

describe("contratos publicos de acciones", () => {
    it("expone solo exito literal con mensaje o error", () => {
        type ResultadoPublico =
            | { success: true; message: string; error?: never }
            | { error: string; success?: false; message?: never };
        expectTypeOf<Awaited<ReturnType<typeof cancelarPostulacionAction>>>().toEqualTypeOf<ResultadoPublico>();
        expectTypeOf<Awaited<ReturnType<typeof reactivarPostulacionAction>>>().toEqualTypeOf<ResultadoPublico>();
        expectTypeOf<Awaited<ReturnType<typeof cambiarEstatusPostulacionAction>>>().toEqualTypeOf<ResultadoPublico>();
    });

    it("cancelar no devuelve el identificador interno de vacante", async () => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ editableHasta: new Date(Date.now() + 60000) }));
        expect(await cancelarPostulacionAction(12)).toEqual({ success: true, message: "Postulación cancelada correctamente." });
    });

    it("reactivar siempre devuelve el mensaje en caso de exito", async () => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "CANCELADA", editableHasta: new Date(Date.now() + 60000) }));
        expect(await reactivarPostulacionAction(12)).toEqual({ success: true, message: "Postulación reactivada con éxito." });
    });

    it("revision no devuelve el identificador interno de vacante", async () => {
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "EN_REVISION", mensajePublico: "Revisamos tu perfil." })).toEqual({ success: true, message: "Candidatura actualizada: En Revisión." });
    });

    it.each(["EN_REVISION", "RECHAZADA"] as const)("RN-POS-11 %s sin mensaje usa el texto predeterminado en el evento, la campana y, si hay, el correo", async (nuevoEstatus) => {
        const predeterminado = MENSAJES_PREDETERMINADOS[nuevoEstatus]!;
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus, versionEsperada: 1 })).toEqual({ success: true, message: confirmacionDecision(nuevoEstatus) });
        // HZ-67: el texto predeterminado lo escribe Joby; el estudiante lo ve como «Aviso de Joby»
        expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ mensajePublico: predeterminado, autorMensaje: "JOBY" }) });
        // B1: dice de qué vacante y empresa es, también con el texto predeterminado
        expect(mocks.tx.notificacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ mensaje: `«Practicas», Empresa de prueba: ${predeterminado}` }) });
        const titulo = mocks.tx.notificacion.create.mock.calls[0][0].data.titulo;
        // RN-NOT-03 (KAN-43): «En revisión» no lleva correo
        const correo = mocks.tx.outboxEvento.create.mock.calls[0]?.[0].data;
        if (nuevoEstatus === "EN_REVISION") expect(correo).toBeUndefined();
        else expect(correo.mensaje).toContain(predeterminado);
        // HZ-54: ningún nombre interno de estado
        expect(`${titulo} ${correo?.asunto ?? ""} ${correo?.titulo ?? ""} ${correo?.mensaje ?? ""}`).not.toMatch(/ENVIADA|VISTA|EN_REVISION|ACEPTADA|RECHAZADA/);
    });

    it("RN-POS-11 al seleccionar el mensaje es obligatorio: sin él no se llama a la selección", async () => {
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "ACEPTADA", versionEsperada: 1 })).toEqual({ error: "El mensaje no puede estar vacío." });
        expect(seleccionarCandidatoService).not.toHaveBeenCalled();
        expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("RN-POS-11 el mensaje escrito por la empresa tiene prioridad sobre el predeterminado", async () => {
        await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "RECHAZADA", versionEsperada: 1, mensajePublico: "  Buscamos otro perfil.  " });
        expect(mocks.tx.notificacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ mensaje: expect.stringMatching(/: Buscamos otro perfil\.$/) }) });
        // HZ-67: lo que escribió la empresa es «Mensaje de la empresa»
        expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ mensajePublico: "Buscamos otro perfil.", autorMensaje: "EMPRESA" }) });
    });

    it("un mensaje que no es texto se rechaza con «Mensaje inválido.», sin error interno", async () => {
        const datos = { postulacionId: 12, nuevoEstatus: "RECHAZADA" as const, versionEsperada: 1, mensajePublico: 42 as unknown as string };
        expect(await cambiarEstatusPostulacionAction(datos)).toEqual({ error: "Mensaje inválido." });
        expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("convierte los errores internos en respuestas publicas de solo error", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        expect(await cambiarEstatusPostulacionAction({ postulacionId: 12, nuevoEstatus: "EN_REVISION", mensajePublico: "Revisamos tu perfil." })).toEqual({ error: "Candidatura no encontrada o no pertenece a tu empresa." });
        usarEstudiante();
        expect(await cancelarPostulacionAction(12)).toEqual({ error: "Postulación no encontrada." });
        expect(await reactivarPostulacionAction(12)).toEqual({ error: "Postulación no encontrada." });
    });
});

describe("RN-VAC-02 una vacante recibe postulaciones solo si está abierta, vigente y su empresa aprobada", () => {
    const AVISO = { error: "Esta convocatoria ya no acepta postulaciones (cerrada, pausada o vencida)." };

    it.each([
        ["pausada", { estatus: "PAUSADA" }],
        ["vencida por estatus", { estatus: "VENCIDA" }],
        ["vencida por fecha, aún sin marcar", { fecha_limite: new Date("2020-01-01T00:00:00.000Z") }],
        ["cerrada", { estatus: "CERRADA", procesoConcluidoAt: fecha, causaConclusion: "CANCELADA_EMPRESA" }],
        ["de una empresa en correcciones", { empresa: { ...vacante.empresa, estatus_verificacion: "REQUIERE_CAMBIOS" } }],
        ["de una empresa suspendida", { empresa: { ...vacante.empresa, estatus_verificacion: "SUSPENDIDA" } }],
    ] satisfies [string, Partial<VacanteCompleta>][])("RN-VAC-02 rechaza postular a una vacante %s sin escribir nada", async (_caso, cambios) => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.vacante.mockResolvedValue({ ...vacante, ...cambios });

        expect(await postularVacanteAction(formulario())).toEqual(AVISO);
        expect(mocks.transaction).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
    });

    it("RN-VAC-02 si la vacante deja de recibir mientras tanto, la revisión con la vacante bloqueada la rechaza", async () => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus: "PAUSADA" });

        expect(await postularVacanteAction(formulario())).toEqual(AVISO);
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
    });
});

describe("mutaciones de estudiante", () => {
    it.each(["crear", "editar"] as const)("bloquea %s en ABIERTA concluida antes de leer CV o escribir", async (operacion) => {
        usarEstudiante();
        mocks.vacante.mockResolvedValue({ ...vacante, estatus: "ABIERTA", procesoConcluidoAt: fecha });
        mocks.post.mockResolvedValue(operacion === "editar" ? post({ editableHasta: new Date(Date.now() + 60000) }) : null);
        const data = formulario();
        data.set("opcionCV", "nuevo");
        data.set("nuevo_cv", new File(["%PDF-test"], "cv.pdf", { type: "application/pdf" }));
        const archivo = data.get("nuevo_cv");
        if (!archivo || typeof archivo === "string") throw new Error("Expected uploaded CV fixture");
        const leerBuffer = vi.spyOn(archivo, "arrayBuffer");

        try {
            expect(await postularVacanteAction(data)).toEqual({ error: "Esta convocatoria ya no acepta postulaciones (cerrada, pausada o vencida)." });
            expect(leerBuffer).not.toHaveBeenCalled();
            expect(mocks.post).not.toHaveBeenCalled();
            expect(mocks.transaction).not.toHaveBeenCalled();
            expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
            expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
            expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
            expect(mocks.tx.outboxEvento.upsert).not.toHaveBeenCalled();
            expect(revalidatePath).not.toHaveBeenCalled();
        } finally {
            leerBuffer.mockRestore();
        }
    });

    it.each(["crear", "editar"] as const)("bloquea %s si ABIERTA concluye despues de la lectura preliminar", async (operacion) => {
        usarEstudiante();
        const existente = operacion === "editar" ? post({ editableHasta: new Date(Date.now() + 60000) }) : null;
        mocks.post.mockResolvedValue(existente);
        mocks.tx.postulacion.findUnique.mockResolvedValue(existente);
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus: "ABIERTA", procesoConcluidoAt: fecha });

        expect(await postularVacanteAction(formulario())).toEqual({ error: "Esta convocatoria ya no acepta postulaciones (cerrada, pausada o vencida)." });
        expect(mocks.vacante).toHaveBeenCalledTimes(1);
        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.transaction).toHaveBeenCalledTimes(1);
        expect(mocks.tx.vacante.findUnique).toHaveBeenCalled();
        expect(mocks.tx.estudiante.findUnique).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.upsert).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("no reactiva CANCELADA en gracia cuando ABIERTA tiene conclusion fresca bajo lock", async () => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "CANCELADA", editableHasta: new Date(Date.now() + 60000) }));
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus: "ABIERTA", procesoConcluidoAt: fecha });

        expect(await reactivarPostulacionAction(12)).toEqual({ error: "La convocatoria ya no acepta postulaciones." });
        expect(mocks.transaction).toHaveBeenCalledTimes(1);
        expect(mocks.tx.vacante.findUnique).toHaveBeenCalled();
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.upsert).not.toHaveBeenCalled();
        expect(mocks.tx.notificacion.create).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("RN-POS-03 después de reactivar la cuenta, no se vuelve a enviar la postulación cancelada con la baja", async () => {
        usarEstudiante();
        const cancelada = post({ estatus: "CANCELADA", motivoResolucion: "BAJA_ESTUDIANTE", editableHasta: new Date(Date.now() + 60000) });
        mocks.post.mockResolvedValue(cancelada);
        expect(await postularVacanteAction(formulario())).toEqual({ error: AVISO_CANCELADA_CON_LA_CUENTA });
        expect(mocks.transaction).not.toHaveBeenCalled();

        // Aunque la lectura previa no la viera, la revisión bajo lock también la rechaza
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(cancelada);
        expect(await postularVacanteAction(formulario())).toEqual({ error: AVISO_CANCELADA_CON_LA_CUENTA });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
    });

    it.each(["BAJA_ESTUDIANTE", "CUENTA_DESACTIVADA"])("RN-POS-03 no se reactiva una postulación cancelada con la cuenta (%s), aunque siga en su gracia", async (motivoResolucion) => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "CANCELADA", motivoResolucion, editableHasta: new Date(Date.now() + 60000) }));
        expect(await reactivarPostulacionAction(12)).toEqual({ error: AVISO_CANCELADA_CON_LA_CUENTA });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("RN-POS-02 postula sin foto ni experiencia ni haber llegado al 100%, con lo básico", async () => {
        usarEstudiante();
        const sinExtras = { ...estudiante, foto_perfil_url: null, experiencias: [], experienciasAcreditadas: [], proyectos: [], perfil_completado_at: null };
        mocks.auth.mockResolvedValue({ ...cuentaEstudiante, estudiante: sinExtras });
        mocks.post.mockResolvedValue(null);
        mocks.tx.estudiante.findUnique.mockResolvedValue(sinExtras);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        expect(await postularVacanteAction(formulario())).toMatchObject({ success: true });
        expect(mocks.tx.postulacion.create).toHaveBeenCalled();
    });

    it("RN-POS-02 aunque ya llegó al 100% una vez, sin CV el aviso dice solo que le falta el CV", async () => {
        mocks.auth.mockResolvedValue({ ...cuentaEstudiante, estudiante: { ...estudiante, cvArchivoId: null, perfil_completado_at: fecha } });
        expect(await postularVacanteAction(formulario())).toEqual({ error: "Para postular te falta: CV." });
        expect(mocks.vacante).not.toHaveBeenCalled();
    });

    it("RN-POS-16 en una vacante de estadía, sin la casilla de los trámites no se guarda la postulación", async () => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        expect(await postularVacanteAction(formulario({ aceptaTramitesEstadia: false })))
            .toEqual({ error: AVISO_CONFIRMAR_TRAMITES_ESTADIA });
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("RN-POS-16 al editar una postulación de estadía también se pide la casilla", async () => {
        usarEstudiante();
        mocks.post.mockResolvedValue(post({ estatus: "ENVIADA" }));
        expect(await postularVacanteAction(formulario({ aceptaTramitesEstadia: false })))
            .toEqual({ error: AVISO_CONFIRMAR_TRAMITES_ESTADIA });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("RN-POS-01 un egresado con lo básico postula: el estatus académico no bloquea", async () => {
        usarEstudiante();
        const egresado = { ...estudiante, estatus_academico: "EGRESADO" as const, periodo_academico: null };
        mocks.auth.mockResolvedValue({ ...cuentaEstudiante, estudiante: egresado });
        mocks.tx.estudiante.findUnique.mockResolvedValue(egresado);
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        expect(await postularVacanteAction(formulario())).toMatchObject({ success: true });
    });

    it("RN-POS-16 si la vacante pasa a estadía mientras se envía, la revisión con la vacante bloqueada la detiene", async () => {
        usarEstudiante();
        mocks.vacante.mockResolvedValue({ ...vacante, tipo_contrato: "TIEMPO_COMPLETO" });
        mocks.tx.vacante.findUnique.mockResolvedValue(vacante); // ya es ESTADIA dentro de la transacción
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        expect(await postularVacanteAction(formulario({ aceptaTramitesEstadia: false }))).toEqual({ error: AVISO_CONFIRMAR_TRAMITES_ESTADIA });
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
    });

    it("RN-POS-16 una vacante que no es de estadía no pide la casilla", async () => {
        usarEstudiante();
        mocks.vacante.mockResolvedValue({ ...vacante, tipo_contrato: "TIEMPO_COMPLETO" });
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, tipo_contrato: "TIEMPO_COMPLETO" });
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        expect(await postularVacanteAction(formulario({ aceptaTramitesEstadia: false }))).toMatchObject({ success: true });
    });

    it("crea bajo lock de vacante y audita la existencia fresca", async () => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        expect(await postularVacanteAction(formulario())).toMatchObject({ success: true });
        expect(mocks.tx.postulacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ estudianteId: 42, vacanteId: 3, version: 1 }) });
        expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tipo: "CREADA", secuencia: 1 }) });
        expect(mocks.tx.$queryRaw.mock.calls.map(([sql]) => sql.join("?"))).toEqual([
            'SELECT id FROM "User" WHERE id = ? FOR SHARE',
            // RN-POS-05: el estudiante justo después de su cuenta; sus postulaciones y los cambios de su CV se esperan
            'SELECT id FROM "Estudiante" WHERE id = ? FOR UPDATE',
            'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE',
            'SELECT id FROM "Vacante" WHERE id = ? FOR UPDATE',
        ]);
    });

    describe("RN-VAC-04 postular con fecha límite del 10 de noviembre (hora de Chetumal)", () => {
        async function postularA(ahora: string, fechaLimite: Date) {
            vi.useFakeTimers({ toFake: ["Date"] });
            vi.setSystemTime(new Date(ahora));
            try {
                usarEstudiante();
                const conFecha = { ...vacante, fecha_limite: fechaLimite };
                mocks.vacante.mockResolvedValue(conFecha);
                mocks.tx.vacante.findUnique.mockResolvedValue(conFecha);
                mocks.post.mockResolvedValue(null);
                mocks.tx.postulacion.findUnique.mockResolvedValue(null);
                return await postularVacanteAction(formulario());
            } finally {
                vi.useRealTimers();
            }
        }

        it.each([
            ["00:00Z", new Date("2026-11-10T00:00:00.000Z")],
            ["05:00Z", new Date("2026-11-10T05:00:00.000Z")],
        ])("con la fecha guardada a las %s acepta a las 19:00 del día anterior y a las 23:59", async (_variante, limite) => {
            expect(await postularA("2026-11-10T00:00:00.000Z", limite)).toMatchObject({ success: true });
            expect(await postularA("2026-11-11T04:59:00.000Z", limite)).toMatchObject({ success: true });
        });

        it.each([
            ["00:00Z", new Date("2026-11-10T00:00:00.000Z")],
            ["05:00Z", new Date("2026-11-10T05:00:00.000Z")],
        ])("con la fecha guardada a las %s rechaza a las 00:00 del día siguiente", async (_variante, limite) => {
            expect(await postularA("2026-11-11T05:00:00.000Z", limite)).toEqual({
                error: "Esta convocatoria ya no acepta postulaciones (cerrada, pausada o vencida).",
            });
            expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
        });
    });

    describe("RN-POS-05 el CV con que se envía es una referencia, no una copia (DEC-042)", () => {
        function nueva() {
            usarEstudiante();
            mocks.post.mockResolvedValue(null);
            mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        }
        function conCVNuevo() {
            const datos = formulario();
            datos.set("opcionCV", "nuevo");
            datos.set("nuevo_cv", new File([new Uint8Array(Buffer.from("%PDF-1.4 solo para esta"))], "cv.pdf", { type: "application/pdf" }));
            return datos;
        }

        it("HZ-113 un CV de más de 4 MB se rechaza con un mensaje claro, sin escribir nada", async () => {
            nueva();
            const datos = formulario();
            datos.set("opcionCV", "nuevo");
            datos.set("nuevo_cv", new File([new Uint8Array(4 * 1024 * 1024 + 1)], "cv.pdf", { type: "application/pdf" }));
            expect(await postularVacanteAction(datos)).toEqual({ error: "El archivo no debe pesar más de 4 MB." });
            expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
            expect(mocks.tx.archivoCV.upsert).not.toHaveBeenCalled();
        });

        it("RN-POS-05 con el CV del perfil reutiliza su archivo, sin guardar otro", async () => {
            nueva();
            expect(await postularVacanteAction(formulario())).toMatchObject({ success: true });
            expect(mocks.tx.postulacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ cvArchivoId: 55 }) });
            expect(mocks.tx.archivoCV.upsert).not.toHaveBeenCalled();
        });

        it("RN-POS-05 un CV subido solo para esta vacante se guarda una vez, dentro de la transacción, y se referencia", async () => {
            nueva();
            mocks.tx.archivoCV.upsert.mockResolvedValue({ id: 90 });
            expect(await postularVacanteAction(conCVNuevo())).toMatchObject({ success: true });
            expect(mocks.tx.archivoCV.upsert).toHaveBeenCalledWith(expect.objectContaining({
                create: expect.objectContaining({ estudianteId: 42, tamano: Buffer.byteLength("%PDF-1.4 solo para esta") }),
            }));
            expect(mocks.tx.postulacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ cvArchivoId: 90 }) });
        });

        it("DEC-042 al editar con otro CV, el que deja sin uso se borra; con el mismo, no se toca", async () => {
            usarEstudiante();
            const anterior = post({ editableHasta: new Date(Date.now() + 60000), cvArchivoId: 60 });
            mocks.post.mockResolvedValue(anterior);
            mocks.tx.postulacion.findUnique.mockResolvedValue(anterior);
            expect(await postularVacanteAction(formulario())).toMatchObject({ success: true });
            const borrado = mocks.tx.$executeRaw.mock.calls.find(([sql]) => sql.join("?").includes('DELETE FROM "ArchivoCV"'));
            expect(borrado?.[1]).toBe(60);

            vi.clearAllMocks();
            const igual = post({ editableHasta: new Date(Date.now() + 60000), cvArchivoId: 55 });
            mocks.post.mockResolvedValue(igual);
            mocks.tx.postulacion.findUnique.mockResolvedValue(igual);
            expect(await postularVacanteAction(formulario())).toMatchObject({ success: true });
            expect(mocks.tx.$executeRaw.mock.calls.some(([sql]) => sql.join("?").includes('DELETE FROM "ArchivoCV"'))).toBe(false);
        });
    });

    it("HZ-67 el mensaje de la postulación que envía el estudiante queda como suyo", async () => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        await postularVacanteAction(formulario());
        expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tipo: "CREADA", autorMensaje: "ESTUDIANTE" }) });
    });

    it("editar conserva plazo original y usa snapshots frescos bajo lock", async () => {
        usarEstudiante();
        const editableHasta = new Date(Date.now() + 60000);
        mocks.post.mockResolvedValue(post({ editableHasta }));
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ editableHasta }));
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, titulo: "Titulo fresco" });
        mocks.tx.estudiante.findUnique.mockResolvedValue({ ...estudiante, nombre: "Nombre fresco", cvArchivoId: 77 });
        expect(await postularVacanteAction(formulario())).toMatchObject({ success: true });
        const llamada = mocks.tx.postulacion.updateMany.mock.calls[0];
        expect(llamada?.[0].data).not.toHaveProperty("editableHasta");
        expect(llamada?.[0].data).toMatchObject({ cvArchivoId: 77, vacante_snapshot: { titulo: "Titulo fresco" }, perfil_snapshot: { identidad: { nombre: "Nombre fresco" } } });
        // RN-NOT-02, RN-NOT-03 (KAN-43): ni aviso ni correo por cada postulación
        expect(mocks.tx.outboxEvento.upsert).not.toHaveBeenCalled();
    });

    it("RN-NOT-02 postular no prepara correo ni aviso para la empresa: la campana lo cuenta al terminar la gracia (DEC-068)", async () => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(null);
        expect(await postularVacanteAction(formulario())).toMatchObject({ success: true });
        expect(mocks.tx.postulacion.create).toHaveBeenCalledTimes(1);
        expect(mocks.tx.outboxEvento.upsert).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.notificacion.create).not.toHaveBeenCalled();
    });

    it("una nueva post concurrente devuelve conflicto en lugar de upsert ciego", async () => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ editableHasta: new Date(Date.now() + 60000) }));
        expect(await postularVacanteAction(formulario())).toHaveProperty("error");
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it.each(["ACEPTADA", "RECHAZADA", "VISTA"] as const)("no edita post resuelta concurrentemente a %s", async (estatus) => {
        usarEstudiante();
        const editableHasta = new Date(Date.now() + 60000);
        mocks.post.mockResolvedValue(post({ editableHasta }));
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus, version: 2, editableHasta }));
        expect(await postularVacanteAction(formulario())).toHaveProperty("error");
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
    });

    it("un CAS fallido al editar no produce auditoria ni outbox", async () => {
        usarEstudiante();
        const editableHasta = new Date(Date.now() + 60000);
        mocks.post.mockResolvedValue(post({ editableHasta }));
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ editableHasta }));
        mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 0 });
        expect(await postularVacanteAction(formulario())).toMatchObject({ error: expect.stringContaining("cambió") });
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.upsert).not.toHaveBeenCalled();
        expect(mocks.transaction).toHaveBeenCalledTimes(1);
    });

    it("rechaza vacante cerrada despues de validacion preliminar", async () => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus: "CERRADA" });
        expect(await postularVacanteAction(formulario())).toHaveProperty("error");
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
    });

    it.each([
        { nombre: "cancelar", accion: cancelarPostulacionAction, estatus: "ENVIADA" as const },
        { nombre: "reactivar", accion: reactivarPostulacionAction, estatus: "CANCELADA" as const },
    ])("verifica fin de gracia despues de lock al $nombre", async ({ accion, estatus }) => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus }));
        expect(await accion(12)).toHaveProperty("error");
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it.each([
        { cvArchivoId: null },
        { bio: null },
    ])("RN-POS-02 vuelve a verificar los requisitos despues del lock: %j", async (cambios) => {
        usarEstudiante();
        mocks.post.mockResolvedValue(null);
        mocks.tx.estudiante.findUnique.mockResolvedValue({ ...estudiante, ...cambios });
        expect(await postularVacanteAction(formulario())).toHaveProperty("error");
        expect(mocks.tx.postulacion.create).not.toHaveBeenCalled();
    });

    it.each([
        { nombre: "cancelar", accion: cancelarPostulacionAction },
        { nombre: "reactivar", accion: reactivarPostulacionAction },
    ])("usa perfil estudiante fresco para autorizar $nombre", async ({ accion }) => {
        usarEstudiante();
        mocks.tx.user.findUnique.mockResolvedValue({ ...cuentaEstudiante, estudiante: { ...estudiante, id: 99 } });
        expect(await accion(12)).toHaveProperty("error");
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it.each([
        { accion: cancelarPostulacionAction, estatus: "ENVIADA" as const },
        { accion: reactivarPostulacionAction, estatus: "CANCELADA" as const },
    ])("aborta $estatus sin evento ni outbox si CAS falla", async ({ accion, estatus }) => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus, editableHasta: new Date(Date.now() + 60000) }));
        mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 0 });
        expect(await accion(12)).toHaveProperty("error");
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.updateMany).not.toHaveBeenCalled();
    });

    it.each([
        ["el sueldo", { sueldo_min: 8000 }],
        ["el tipo de contrato", { tipo_contrato: "TIEMPO_COMPLETO" }],
        ["la modalidad", { modalidad: "REMOTO" }],
    ] satisfies [string, Partial<VacanteCompleta>][])("RN-VAC-09 si la empresa cambió %s mientras estaba cancelada, no reactiva: pide volver a postular", async (_campo, cambios) => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "CANCELADA", editableHasta: new Date(Date.now() + 60000) }));
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, ...cambios });

        expect(await reactivarPostulacionAction(12)).toEqual({ error: MENSAJE_CONDICIONES_CAMBIARON_AL_REACTIVAR });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.updateMany).not.toHaveBeenCalled();
    });

    it("RN-VAC-09 una postulación sin copia de la vacante tampoco se reactiva a ciegas", async () => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "CANCELADA", editableHasta: new Date(Date.now() + 60000), vacante_snapshot: null }));
        expect(await reactivarPostulacionAction(12)).toEqual({ error: MENSAJE_CONDICIONES_CAMBIARON_AL_REACTIVAR });
    });

    it("RN-VAC-09 un cambio de título o descripción no impide reactivar", async () => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "CANCELADA", editableHasta: new Date(Date.now() + 60000) }));
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, titulo: "Prácticas de desarrollo", descripcion: "Otra descripción" });
        expect(await reactivarPostulacionAction(12)).toMatchObject({ success: true });
    });

    it("reactivar no extiende gracia y no permite convocatoria suspendida", async () => {
        usarEstudiante();
        mocks.tx.postulacion.findUnique.mockResolvedValue(post({ estatus: "CANCELADA", editableHasta: new Date(Date.now() + 60000) }));
        expect(await reactivarPostulacionAction(12)).toMatchObject({ success: true });
        expect(mocks.tx.postulacion.updateMany.mock.calls[0]?.[0].data).not.toHaveProperty("editableHasta");
        mocks.tx.postulacion.updateMany.mockClear();
        mocks.tx.vacante.findUnique.mockResolvedValue({ ...vacante, estatus: "PAUSADA" });
        expect(await reactivarPostulacionAction(12)).toHaveProperty("error");
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("no revela errores internos de Prisma", async () => {
        usarEstudiante();
        mocks.post.mockRejectedValue(new Error("Prisma SQL secreto"));
        expect(await postularVacanteAction(formulario())).toEqual({ error: "Error al procesar la postulación." });
    });

    it("conserva optout de verificacion en el probe", async () => {
        usarEstudiante();
        expect(await verificarPostulacionExistente(3)).toBe(true);
        expect(mocks.auth).toHaveBeenCalledWith({ rolesPermitidos: ["ESTUDIANTE"], exigirVerificado: false });
        expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("DEC-024 ya no existen las acciones para confirmar o declinar una reserva de plaza", () => {
        expect(accionesPostulacion).not.toHaveProperty("confirmarOfertaPlazaAction");
        expect(accionesPostulacion).not.toHaveProperty("declinarOfertaPlazaAction");
    });
});
