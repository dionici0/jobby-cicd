import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks de las fronteras (Prisma, sesión, correo, bcrypt, revalidación) ---
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/uploadService", () => ({ guardarArchivo: vi.fn(), eliminarArchivo: vi.fn() }));
vi.mock("@/lib/syncPerfilEstudiante", () => ({
    marcarPerfilCompletoSiAplica: vi.fn().mockResolvedValue(false),
    revalidateDashboardEstudiante: vi.fn(),
}));
vi.mock("bcryptjs", () => ({ default: { compare: vi.fn(), hash: vi.fn() } }));
// RN-CTA-18 (HZ-98): el límite de intentos se prueba en contrasenaActual.test.ts; aquí solo compara con bcrypt
vi.mock("@/lib/auth/contrasenaActual", async () => {
    const bcrypt = (await import("bcryptjs")).default;
    return {
        claveContrasenaActual: (usuarioId: number) => `contrasena-actual:${usuarioId}`,
        revisarContrasenaConLimite: vi.fn(async (_clave: string, hash: string, password: string, aviso: string) =>
            ((await bcrypt.compare(password, hash)) ? null : aviso)),
    };
});
const boundary = vi.hoisted(() => {
    const tx = {
        $queryRaw: vi.fn().mockResolvedValue([]),
        outboxEvento: { updateMany: vi.fn() },
        user: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        estudiante: { update: vi.fn(), findFirst: vi.fn() },
        carrera: { findUnique: vi.fn() },
        postulacion: { findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn(), deleteMany: vi.fn() },
        asignacionPlaza: { findMany: vi.fn().mockResolvedValue([]), deleteMany: vi.fn() },
        proyecto: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
        experiencia: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
        educacionExtra: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    };
    return { ...tx, $transaction: vi.fn(async (callback: (cliente: typeof tx) => Promise<unknown>) => callback(tx)) };
});
vi.mock("@/lib/prisma", () => ({ prisma: boundary }));

import bcrypt from "bcryptjs";
import { revisarContrasenaConLimite } from "@/lib/auth/contrasenaActual";
import { getSession } from "@/lib/session";
import { sendEmail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import {
    actualizarConfiguracionEstudiante,
    actualizarPasswordEstudiante,
    suspenderCuentaEstudiante,
    agregarProyecto,
    agregarExperiencia,
    agregarEducacion,
} from "@/actions/perfil";

/** Usuario+estudiante base para las lecturas de Prisma (copia fresca por test). */
function usuarioMock() {
    return {
        id: 7,
        correo: "diego@uni.mx",
        password_hash: "hashViejo",
        rol: "ESTUDIANTE",
        estadoCuenta: "ACTIVA" as const,
        deletedAt: null,
        scheduledDeletionAt: null,
        verifiedAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
        estudiante: {
            id: 42,
            updatedAt: new Date("2026-01-01"),
            nombre: "Diego",
            apellidoPaterno: "Beltran",
            apellidoMaterno: "Can",
            carreraId: 1,
            cambio_carrera_usado: false,
            nombre_modificado_at: null,
            foto_perfil_url: null,
            carrera: { id: 1, nombre: "TI" },
        },
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    // Camino feliz por defecto; cada test sobrescribe lo que necesita.
    vi.mocked(getSession).mockResolvedValue({ userId: 7 });
    vi.mocked(prisma.user.findUnique).mockResolvedValue(usuarioMock() as never);
    vi.mocked(prisma.estudiante.findFirst).mockResolvedValue(null as never);
    vi.mocked(prisma.carrera.findUnique).mockResolvedValue({ id: 2, nombre: "Mecatrónica" } as never);
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    vi.mocked(bcrypt.hash).mockResolvedValue("hashNuevo" as never);
});

describe("actualizarConfiguracionEstudiante", () => {
    const base = {
        nombre: "Diego", apellidoPaterno: "Beltran", apellidoMaterno: "Can", carreraId: 1,
        estatus_academico: "ACTIVO" as const, periodo_academico: 5,
    };
    const datosGuardados = () => vi.mocked(prisma.estudiante.update).mock.calls[0][0].data;

    it("rechaza sin sesión", async () => {
        vi.mocked(getSession).mockResolvedValue(null);
        expect(await actualizarConfiguracionEstudiante(base)).toEqual({ error: "No autorizado" });
    });

    it("RN-CTA-20 HZ-21 la matrícula no se cambia desde Configuración, ni alterando la petición", async () => {
        const alterada = { ...base, matricula: "9999999999" } as Parameters<typeof actualizarConfiguracionEstudiante>[0];
        expect(await actualizarConfiguracionEstudiante(alterada)).toEqual({ success: true });
        expect(datosGuardados()).not.toHaveProperty("matricula");
        // Ya no se revisa: una matrícula guardada rara no impide guardar el nombre ni la carrera
        expect(prisma.estudiante.findFirst).not.toHaveBeenCalled();
    });

    it("RN-CTA-21 un estudiante activo pasa de 5.º a 6.º cuatrimestre", async () => {
        expect(await actualizarConfiguracionEstudiante({ ...base, periodo_academico: 6 })).toEqual({ success: true });
        expect(datosGuardados()).toMatchObject({ estatus_academico: "ACTIVO", periodo_academico: 6 });
    });

    it("RN-CTA-21 al cambiar a Egresado se guarda y deja de pedirse el cuatrimestre", async () => {
        expect(await actualizarConfiguracionEstudiante({ ...base, estatus_academico: "EGRESADO", periodo_academico: 6 })).toEqual({ success: true });
        expect(datosGuardados()).toMatchObject({ estatus_academico: "EGRESADO", periodo_academico: null });
    });

    it("RN-CTA-21 un egresado puede volver a Activo, con su cuatrimestre (PM, 2026-11-05)", async () => {
        const u = usuarioMock();
        Object.assign(u.estudiante, { estatus_academico: "EGRESADO", periodo_academico: null });
        vi.mocked(prisma.user.findUnique).mockResolvedValue(u as never);
        expect(await actualizarConfiguracionEstudiante({ ...base, periodo_academico: 7 })).toEqual({ success: true });
        expect(datosGuardados()).toMatchObject({ estatus_academico: "ACTIVO", periodo_academico: 7 });
    });

    it.each([
        ["Activo sin cuatrimestre", { periodo_academico: null }, "Selecciona en qué cuatrimestre estás"],
        ["un cuatrimestre fuera de 1 a 11", { periodo_academico: 12 }, "Selecciona en qué cuatrimestre estás"],
        ["el estatus Inactivo, que ya no existe", { estatus_academico: "INACTIVO" }, "Selecciona un estatus académico válido"],
    ])("RN-CTA-21 rechaza %s sin guardar", async (_caso, cambio, error) => {
        const datos = { ...base, ...cambio } as Parameters<typeof actualizarConfiguracionEstudiante>[0];
        expect(await actualizarConfiguracionEstudiante(datos)).toEqual({ error });
        expect(prisma.estudiante.update).not.toHaveBeenCalled();
    });

    it("bloquea el cambio de nombre dentro del cooldown de 30 días", async () => {
        const u = usuarioMock();
        u.estudiante.nombre_modificado_at = new Date() as never; // modificado hoy
        vi.mocked(prisma.user.findUnique).mockResolvedValue(u as never);

        const res = await actualizarConfiguracionEstudiante({ ...base, nombre: "Diego Alberto" });
        expect(res).toEqual({ error: "No puedes modificar tu nombre todavía. Cooldown de 30 días activo." });
        expect(prisma.estudiante.update).not.toHaveBeenCalled();
    });

    it("bloquea el cambio de carrera si ya se usó el único permitido", async () => {
        const u = usuarioMock();
        u.estudiante.cambio_carrera_usado = true;
        vi.mocked(prisma.user.findUnique).mockResolvedValue(u as never);

        const res = await actualizarConfiguracionEstudiante({ ...base, carreraId: 2 });
        expect(res).toEqual({ error: "Ya has utilizado tu único cambio de carrera permitido." });
        expect(prisma.estudiante.update).not.toHaveBeenCalled();
    });

    it("guarda y envía correo de seguridad cuando cambia el nombre", async () => {
        const res = await actualizarConfiguracionEstudiante({ ...base, nombre: "Diego Alberto" });
        expect(res).toEqual({ success: true });
        expect(prisma.estudiante.update).toHaveBeenCalledTimes(1);
        expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it("conecta la carrera por relacion en vez de escribir el FK directo", async () => {
        await actualizarConfiguracionEstudiante({ ...base, carreraId: 2 });
        expect(prisma.estudiante.update).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ carrera: { connect: { id: 2 } } }),
            }),
        );
    });
});

describe("actualizarPasswordEstudiante", () => {
    it("rechaza contraseña nueva de menos de 8 caracteres", async () => {
        const res = await actualizarPasswordEstudiante({ passwordActual: "vieja123", passwordNuevo: "corta" });
        expect(res).toEqual({ error: "La nueva contraseña debe tener al menos 8 caracteres" });
    });

    it("rechaza cuando la contraseña actual es incorrecta", async () => {
        vi.mocked(bcrypt.compare).mockResolvedValue(false as never);
        const res = await actualizarPasswordEstudiante({ passwordActual: "malísima", passwordNuevo: "nuevaSegura1" });
        expect(res).toEqual({ error: "La contraseña actual es incorrecta" });
        expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("hashea, guarda y notifica en el camino feliz", async () => {
        const res = await actualizarPasswordEstudiante({ passwordActual: "vieja123", passwordNuevo: "nuevaSegura1" });
        expect(res).toEqual({ success: true });
        expect(bcrypt.hash).toHaveBeenCalledWith("nuevaSegura1", 10);
        expect(prisma.user.update).toHaveBeenCalledTimes(1);
        expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it("HZ-98 revisa la contraseña con el límite de intentos de la cuenta y, bloqueada, no cambia nada", async () => {
        const espera = "Demasiados intentos con la contraseña. Intenta de nuevo en 15 minutos.";
        vi.mocked(revisarContrasenaConLimite).mockResolvedValueOnce(espera);

        expect(await actualizarPasswordEstudiante({ passwordActual: "vieja123", passwordNuevo: "nuevaSegura1" })).toEqual({ error: espera });
        expect(revisarContrasenaConLimite).toHaveBeenCalledWith(expect.stringMatching(/^contrasena-actual:\d+$/), expect.anything(), "vieja123", "La contraseña actual es incorrecta");
        expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("RN-CTA-17 cambiar la contraseña cierra la sesión en todos los dispositivos", async () => {
        await actualizarPasswordEstudiante({ passwordActual: "vieja123", passwordNuevo: "nuevaSegura1" });
        expect(vi.mocked(prisma.user.update).mock.calls[0][0].data).toMatchObject({ sesionVersion: { increment: 1 } });
    });
});

describe("suspenderCuentaEstudiante", () => {
    it("exige la contraseña", async () => {
        expect(await suspenderCuentaEstudiante({ passwordActual: "" })).toEqual({ error: "La contraseña es requerida para confirmar" });
    });

    it("rechaza contraseña incorrecta sin tocar nada", async () => {
        vi.mocked(bcrypt.compare).mockResolvedValue(false as never);
        const res = await suspenderCuentaEstudiante({ passwordActual: "mala" });
        expect(res).toEqual({ error: "La contraseña actual es incorrecta" });
        expect(prisma.postulacion.findMany).not.toHaveBeenCalled();
    });

    it("HZ-98 darse de baja usa el mismo límite de intentos que cambiar la contraseña", async () => {
        const espera = "Demasiados intentos con la contraseña. Intenta de nuevo en 15 minutos.";
        vi.mocked(revisarContrasenaConLimite).mockResolvedValueOnce(espera);

        expect(await suspenderCuentaEstudiante({ passwordActual: "mala" })).toEqual({ error: espera });
        expect(vi.mocked(revisarContrasenaConLimite).mock.calls[0][0]).toMatch(/^contrasena-actual:\d+$/);
        expect(prisma.postulacion.findMany).not.toHaveBeenCalled();
    });

    it("RN-CTA-12 no borra postulaciones y programa la eliminación en el camino feliz", async () => {
        const res = await suspenderCuentaEstudiante({ passwordActual: "vieja123" });
        expect(res).toEqual({ success: true });
        expect(prisma.postulacion.deleteMany).not.toHaveBeenCalled();
        expect(prisma.postulacion.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ estudianteId: 42 }) }));
        expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
        const updateArg = vi.mocked(prisma.user.updateMany).mock.calls[0][0];
        expect(updateArg.data).toHaveProperty("deletedAt");
        expect(updateArg.data).toHaveProperty("scheduledDeletionAt");
        // DEC-014: la baja queda en el estado de la cuenta
        expect(updateArg.data).toMatchObject({ estadoCuenta: "BAJA_SOLICITADA" as const });
        expect(sendEmail).toHaveBeenCalledTimes(1);
    });
});

// --- Smoke tests de los CRUD (guard de sesión + escritura ligada al estudiante) ---
describe("CRUD (smoke)", () => {
    const proyecto = { nombre: "Portafolio", puntos_clave: ["Next.js"], fechaInicio: "2026-01-01", fechaFin: null };
    const experiencia = { puesto: "Dev", empresa: "Acme", logros: ["x"], fechaInicio: "2026-01-01", fechaFin: null };
    const educacion = { titulo: "Curso", institucion: "UT", año: 2026 };

    it("agregarProyecto rechaza sin sesión", async () => {
        vi.mocked(getSession).mockResolvedValue(null);
        expect(await agregarProyecto(proyecto)).toEqual({ error: "No autorizado" });
        expect(prisma.proyecto.create).not.toHaveBeenCalled();
    });

    it("agregarProyecto liga la creación al estudiante de la sesión", async () => {
        expect(await agregarProyecto(proyecto)).toEqual({ success: true });
        expect(prisma.proyecto.create).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ estudianteId: 42, nombre: "Portafolio" }) }),
        );
    });

    it("agregarExperiencia liga la creación al estudiante de la sesión", async () => {
        expect(await agregarExperiencia(experiencia)).toEqual({ success: true });
        expect(prisma.experiencia.create).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ estudianteId: 42, puesto: "Dev", empresa: "Acme" }) }),
        );
    });

    it("agregarEducacion liga la creación al estudiante de la sesión", async () => {
        expect(await agregarEducacion(educacion)).toEqual({ success: true });
        expect(prisma.educacionExtra.create).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ estudianteId: 42, titulo: "Curso" }) }),
        );
    });
});
