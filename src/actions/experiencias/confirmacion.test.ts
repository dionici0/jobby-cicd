import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    EstatusEmpresa, RolUsuario, type Admin, type Empresa, type Estudiante,
    type ExperienciaEstudiante, type PerfilComunidad, type User,
} from "@prisma/client";

const { tx, transaction } = vi.hoisted(() => {
    const tx = {
        experienciaEstudiante: { update: vi.fn() },
        confirmacionExperiencia: { create: vi.fn() },
    };
    return {
        tx,
        transaction: vi.fn(async (callback: (cliente: typeof tx) => Promise<void>) => callback(tx)),
    };
});
vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        user: { findUnique: vi.fn() },
        postulacion: { findMany: vi.fn() },
        experienciaEstudiante: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
        perfilComunidad: { findUnique: vi.fn(), create: vi.fn() },
        $transaction: transaction,
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
    obtenerSolicitudesValidacionEmpresaAction, solicitarConfirmacionEmpresaAction, validarExperienciaInstitucionalAction,
} from "./confirmacion";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const fecha = new Date("2026-09-01");
const admin: Admin = {
    id: 11, usuarioId: 7, nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null,
    telefono: null, esSuperAdmin: false, createdAt: fecha, updatedAt: fecha,
};
const cuenta: User = {
    id: 7, correo: "admin@example.test", password_hash: "hash-de-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA" as const, estadoCuentaAt: new Date("2026-01-01T00:00:00Z"), estadoCuentaMotivo: null, estadoCuentaPorId: null, sesionVersion: 0,
    verifiedAt: null, deletedAt: null, scheduledDeletionAt: null,
    otpCode: null, otpExpiresAt: null, ultimo_reenvio_at: null, intentos_reenvio: 0, intentos_otp_fallidos: 0,
    aceptaTerminos: true, terminosAceptadosAt: fecha, aceptaNotificacionesEmpleo: false,
    createdAt: fecha, updatedAt: fecha,
};
const empresa: Empresa = {
    id: 1, usuarioId: 7, nombre_comercial: "Empresa de prueba", descripcion: null,
    logo_url: null, banner_url: null, sitio_web: null, enlaces: null,
    razon_social: "Empresa de prueba", rfc: "EPT010101AAA", estado: "Quintana Roo", municipio: "Chetumal",
    nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null, cargo_contacto: "Reclutadora",
    telefono_contacto: null, contactoAutorizado: true, contactoAutorizadoAt: fecha,
    fotos_empresa: [], estatus_verificacion: "APROBADA", motivo_rechazo: null, primeraAprobacionAt: null, estatusAntesDeSuspension: null, suspendidaAt: null, solicitudEnviadaAt: null, resumenPostulacionesHasta: null,
    createdAt: fecha, updatedAt: fecha,
};
const estudiante: Estudiante = {
    id: 42, usuarioId: 9, universidadId: 1, carreraId: 1,
    nombre: "Diego", apellidoPaterno: "Perez", apellidoMaterno: null, matricula: "1234567890",
    foto_perfil_url: null, estado: "Quintana Roo", municipio: "Chetumal", telefono: null, tipos_contrato: [],
    reubicacion: "NO_DISPONIBLE", bio: null, estatus_academico: "ACTIVO", periodo_academico: 6,
    habilidades: [], idiomas: [], enlaces: null, cvArchivoId: null, perfil_completado_at: null,
    perfil_publico: false, compartir_experiencia: true, compartir_proyectos: true,
    compartir_habilidades: true, compartir_idiomas: true, compartir_educacion: true, compartir_cv: false,
    cambio_carrera_usado: false, nombre_modificado_at: null, createdAt: fecha, updatedAt: fecha,
};
const experiencia: ExperienciaEstudiante = {
    id: 50, estudianteId: 42, perfilId: 60, empresaId: 1, empresaNombreExterno: null,
    tipo: "ESTADIA_PRACTICAS", puestoFuncion: "Practicas", fechaInicio: fecha, fechaFin: null,
    esActual: true, actividades: null, habilidades: [], aportacionLogro: null,
    version: 1, estatusConfirmacion: "DECLARADA", compartidaEnMuro: false,
    archivoEvidenciaUrl: null, evidenciaPrivada: true, postulacionId: 12,
    competenciasAcreditadas: [], ratingEmpresa: null, comentarioEmpresa: null,
    recordatorioEnviadoAt: null, contadorRecordatorios: 0, acreditadaAt: null,
    createdAt: fecha, updatedAt: fecha,
};
const perfil: PerfilComunidad = {
    id: 60, estudianteId: 42, empresaId: null, presenciaSocialActiva: false,
    permitirPropuestas: false, mostrarEnInternet: false, biografiaCorta: null,
    createdAt: fecha, updatedAt: fecha,
};

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSession).mockResolvedValue({ userId: cuenta.id });
    const usuario = { ...cuenta, estudiante: null, empresa: null, admin };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);
    vi.mocked(prisma.experienciaEstudiante.findUnique).mockResolvedValue(experiencia);
    vi.mocked(prisma.postulacion.findMany).mockResolvedValue([]);
    vi.mocked(prisma.experienciaEstudiante.findMany).mockResolvedValue([]);
    vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue(perfil);
});

describe("validarExperienciaInstitucionalAction", () => {
    it("permite ADMIN activo sin OTP y conserva la autoria de la validacion", async () => {
        expect(await validarExperienciaInstitucionalAction({ experienciaId: 50 })).toMatchObject({ success: true });
        expect(tx.confirmacionExperiencia.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ confirmadorUsuarioId: cuenta.id, tipoConfirmador: "INSTITUCION_ADMIN" }),
        });
    });

    it.each([
        { caso: "inactiva", cambios: { estadoCuenta: "DESACTIVADA" as const } },
        { caso: "eliminada", cambios: { estadoCuenta: "BAJA_SOLICITADA" as const } },
        { caso: "rol ESTUDIANTE", cambios: { rol: RolUsuario.ESTUDIANTE } },
        { caso: "rol EMPRESA", cambios: { rol: RolUsuario.EMPRESA } },
    ])("rechaza cuenta $caso aunque tenga perfil admin", async ({ cambios }) => {
        const usuario = { ...cuenta, ...cambios, estudiante: null, empresa: null, admin };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);

        expect(await validarExperienciaInstitucionalAction({ experienciaId: 50 })).toMatchObject({ success: false });
        expect(prisma.experienciaEstudiante.findUnique).not.toHaveBeenCalled();
        expect(transaction).not.toHaveBeenCalled();
    });
});

describe("obtenerSolicitudesValidacionEmpresaAction", () => {
    it.each([
        EstatusEmpresa.SIN_ENVIAR, EstatusEmpresa.PENDIENTE, EstatusEmpresa.REQUIERE_CAMBIOS,
        EstatusEmpresa.RECHAZADA, EstatusEmpresa.SUSPENDIDA,
    ])("no lee ni crea acreditaciones para empresa %s", async (estatus) => {
        const usuario = {
            ...cuenta, rol: RolUsuario.EMPRESA, verifiedAt: fecha,
            estudiante: null, admin: null, empresa: { ...empresa, estatus_verificacion: estatus },
        };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);

        expect(await obtenerSolicitudesValidacionEmpresaAction()).toEqual({ pendientes: [], confirmadas: [], historial: [] });
        expect(prisma.postulacion.findMany).not.toHaveBeenCalled();
        expect(prisma.experienciaEstudiante.findMany).not.toHaveBeenCalled();
        expect(prisma.experienciaEstudiante.create).not.toHaveBeenCalled();
        expect(prisma.perfilComunidad.findUnique).not.toHaveBeenCalled();
        expect(prisma.perfilComunidad.create).not.toHaveBeenCalled();
    });

    it("DEC-065 RN-POS-08 abrir Acreditaciones no crea experiencias por los candidatos seleccionados", async () => {
        const usuarioEmpresa = { ...cuenta, rol: RolUsuario.EMPRESA, verifiedAt: fecha, estudiante: null, admin: null, empresa };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuarioEmpresa);

        await obtenerSolicitudesValidacionEmpresaAction();

        expect(prisma.postulacion.findMany).not.toHaveBeenCalled();
        expect(prisma.perfilComunidad.findUnique).not.toHaveBeenCalled();
        expect(prisma.experienciaEstudiante.create).not.toHaveBeenCalled();
        expect(prisma.experienciaEstudiante.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { empresaId: empresa.id } }));
    });
});

describe("cuentas que ya no se muestran (RN-GEN-05)", () => {
    const usuarioEmpresa = { ...cuenta, rol: RolUsuario.EMPRESA, verifiedAt: fecha, estudiante: null, admin: null, empresa };
    function experienciaDe(estadoCuenta: "ACTIVA" | "DESACTIVADA" | "BAJA_SOLICITADA", id: number) {
        return {
            ...experiencia, id, estatusConfirmacion: "SOLICITADA_EMPRESA" as const,
            estudiante: {
                id: estudiante.id, nombre: "Diego", apellidoPaterno: "Perez", apellidoMaterno: "Lopez",
                matricula: "1234567890", foto_perfil_url: "/foto.png", carrera: { nombre: "TI" },
                usuario: { estadoCuenta },
            },
            postulacion: { vacante: null }, confirmaciones: [],
        };
    }

    it.each(["DESACTIVADA", "BAJA_SOLICITADA"] as const)("RN-GEN-05 la empresa ve al estudiante %s como Usuario no disponible, sin foto ni matrícula", async (estadoCuenta) => {
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuarioEmpresa);
        vi.mocked(prisma.experienciaEstudiante.findMany).mockImplementation((async (args: { select?: unknown }) =>
            args.select ? [] : [experienciaDe(estadoCuenta, 50), experienciaDe("ACTIVA", 51)]) as never);

        const { pendientes, historial } = await obtenerSolicitudesValidacionEmpresaAction();

        expect(historial.map((e) => e.estudiante)).toEqual([
            { id: 42, nombre: "Usuario no disponible", apellidoPaterno: "", apellidoMaterno: null, matricula: "", foto_perfil_url: null, carrera: null },
            { id: 42, nombre: "Diego", apellidoPaterno: "Perez", apellidoMaterno: "Lopez", matricula: "1234567890", foto_perfil_url: "/foto.png", carrera: { nombre: "TI" } },
        ]);
        expect(pendientes).toHaveLength(2);
        expect(JSON.stringify(historial)).not.toContain("estadoCuenta");
    });

    it("RN-GEN-05 la empresa ya no abre la evidencia de un estudiante que ya no se muestra", async () => {
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuarioEmpresa);
        const conEvidencia = (estadoCuenta: "ACTIVA" | "DESACTIVADA", id: number) =>
            ({ ...experienciaDe(estadoCuenta, id), archivoEvidenciaUrl: `/evidencia-${id}.pdf` });
        vi.mocked(prisma.experienciaEstudiante.findMany).mockImplementation((async (args: { select?: unknown }) =>
            args.select ? [] : [conEvidencia("DESACTIVADA", 50), conEvidencia("ACTIVA", 51)]) as never);

        const { historial } = await obtenerSolicitudesValidacionEmpresaAction();

        expect(historial.map((e) => e.archivoEvidenciaUrl)).toEqual([null, "/evidencia-51.pdf"]);
    });

    it("RN-GEN-05 la empresa lee el estado de la cuenta y no recibe la copia del perfil de la postulación", async () => {
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuarioEmpresa);
        await obtenerSolicitudesValidacionEmpresaAction();
        const consulta = vi.mocked(prisma.experienciaEstudiante.findMany).mock.calls
            .map(([args]) => args).find((args) => args?.include);
        expect(consulta?.include?.estudiante).toMatchObject({ select: { usuario: { select: { estadoCuenta: true } } } });
        expect(consulta?.include?.postulacion).toEqual({ select: { vacante: expect.anything() } });
    });

    it.each([
        { caso: "desactivada", cambios: { usuario: { estadoCuenta: "DESACTIVADA" as const } } },
        { caso: "con baja solicitada", cambios: { usuario: { estadoCuenta: "BAJA_SOLICITADA" as const } } },
    ])("RN-GEN-05 el estudiante no puede pedir confirmación a una empresa $caso", async ({ cambios }) => {
        const usuarioEstudiante = { ...cuenta, rol: RolUsuario.ESTUDIANTE, verifiedAt: fecha, estudiante, empresa: null, admin: null };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuarioEstudiante);
        vi.mocked(prisma.experienciaEstudiante.findUnique).mockResolvedValue({ ...experiencia, empresa: { ...empresa, ...cambios } } as never);

        expect(await solicitarConfirmacionEmpresaAction({ experienciaId: 50 })).toEqual({
            success: false, error: "Esta cuenta ya no está disponible.",
        });
        expect(prisma.experienciaEstudiante.update).not.toHaveBeenCalled();
    });
});
