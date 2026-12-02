import { beforeEach, describe, expect, it, vi } from "vitest";
import { RolUsuario, type Admin, type Reporte, type User } from "@prisma/client";

const { tx, transaction } = vi.hoisted(() => {
    const tx = {
        reporte: { update: vi.fn() },
        reporteEvento: { create: vi.fn() },
        publicacion: { update: vi.fn() },
        comentarioPublicacion: { update: vi.fn() },
        bitacoraAdmin: { create: vi.fn() },
        admin: { findUnique: vi.fn(async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" })) },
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
        reporte: { findMany: vi.fn(), findUnique: vi.fn() },
        $transaction: transaction,
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { obtenerReportesAdminAction, resolverReporteAction } from "./moderacion";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const fecha = new Date("2026-09-01");
const admin: Admin = {
    id: 11, usuarioId: 7, nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null,
    telefono: null, esSuperAdmin: false, createdAt: fecha, updatedAt: fecha,
};
const cuenta: User & { estudiante: null; empresa: null; admin: Admin | null } = {
    id: 7, correo: "admin@example.test", password_hash: "hash-de-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA" as const, estadoCuentaAt: new Date("2026-01-01T00:00:00Z"), estadoCuentaMotivo: null, estadoCuentaPorId: null, sesionVersion: 0,
    verifiedAt: null, deletedAt: null, scheduledDeletionAt: null,
    otpCode: null, otpExpiresAt: null, ultimo_reenvio_at: null, intentos_reenvio: 0, intentos_otp_fallidos: 0,
    aceptaTerminos: true, terminosAceptadosAt: fecha, aceptaNotificacionesEmpleo: false,
    createdAt: fecha, updatedAt: fecha, estudiante: null, empresa: null, admin,
};
const reporte: Reporte = {
    id: 13, tipoDestino: "PERFIL_EMPRESA", publicacionId: null, perfilReportadoId: 20,
    comentarioId: null, testimonioId: null, publicacionGrupoId: null,
    denunciantePerfilId: 21, denuncianteUsuarioId: 22, tipo: "OTRO",
    motivoExplicacion: null, claveDeduplicacion: "reporte-de-prueba", estatus: "PENDIENTE",
    createdAt: fecha, updatedAt: fecha,
};
const acciones = [
    { nombre: "obtenerReportesAdminAction", ejecutar: () => obtenerReportesAdminAction() },
    { nombre: "resolverReporteAction", ejecutar: () => resolverReporteAction({ reporteId: 13, accion: "DESCARTE", motivo: "Caso verificado" }) },
];

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSession).mockResolvedValue({ userId: cuenta.id });
    vi.mocked(prisma.user.findUnique).mockResolvedValue(cuenta);
    vi.mocked(prisma.reporte.findMany).mockResolvedValue([]);
    vi.mocked(prisma.reporte.findUnique).mockResolvedValue(reporte);
});

describe.each(acciones)("$nombre", ({ ejecutar }) => {
    it("permite ADMIN activo sin OTP", async () => {
        expect(await ejecutar()).toMatchObject({ success: true });
    });

    it.each([
        { caso: "inactiva", cambios: { estadoCuenta: "DESACTIVADA" as const } },
        { caso: "eliminada", cambios: { estadoCuenta: "BAJA_SOLICITADA" as const } },
        { caso: "rol ESTUDIANTE", cambios: { rol: RolUsuario.ESTUDIANTE } },
        { caso: "rol EMPRESA", cambios: { rol: RolUsuario.EMPRESA } },
    ])("rechaza cuenta $caso aunque tenga perfil admin", async ({ cambios }) => {
        const usuario = { ...cuenta, ...cambios };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);

        expect(await ejecutar()).toHaveProperty("error");
        expect(prisma.reporte.findMany).not.toHaveBeenCalled();
        expect(prisma.reporte.findUnique).not.toHaveBeenCalled();
        expect(transaction).not.toHaveBeenCalled();
    });

    it("rechaza ADMIN sin perfil administrativo", async () => {
        const sinPerfilAdmin = { ...cuenta, admin: null };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(sinPerfilAdmin);
        expect(await ejecutar()).toHaveProperty("error");
        expect(transaction).not.toHaveBeenCalled();
    });
});

describe("obtenerReportesAdminAction", () => {
    it("HZ-36 (KAN-47) de quien resolvió solo llega su nombre, no su teléfono ni su registro", async () => {
        await obtenerReportesAdminAction();
        const consulta = vi.mocked(prisma.reporte.findMany).mock.calls[0][0] as { include: { eventos: { include: unknown } } };
        expect(consulta.include.eventos.include).toEqual({ admin: { select: { nombre: true, apellidoPaterno: true } } });
    });
});

describe("resolverReporteAction", () => {
    it("registra el admin capturado en la bitacora transaccional", async () => {
        expect(await resolverReporteAction({ reporteId: 13, accion: "DESCARTE", motivo: "Caso verificado" })).toMatchObject({ success: true });
        expect(tx.reporteEvento.create).toHaveBeenCalledWith({
            data: {
                reporteId: 13, adminId: admin.id, accion: "DESCARTE",
                estadoAnterior: "PENDIENTE", estadoNuevo: "DESCARTADO", motivoResolucion: "Caso verificado",
            },
        });
    });

    it("RN-ADM-07 la resolución también queda en la bitácora de la escuela (DEC-050)", async () => {
        await resolverReporteAction({ reporteId: 13, accion: "DESCARTE", motivo: "Caso verificado" });
        expect(tx.bitacoraAdmin.create).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "ADMIN", adminId: admin.id, actorNombre: "Rosa Díaz", accion: "REPORTE_RESUELTO", objetivoTipo: "REPORTE",
            objetivoId: 13, motivo: "Caso verificado", antes: { estatus: "PENDIENTE" }, despues: { estatus: "DESCARTADO", medida: "DESCARTE" },
        } });
    });
});
