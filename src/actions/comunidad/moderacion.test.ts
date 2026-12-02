import { beforeEach, describe, expect, it, vi } from "vitest";
import { RolUsuario, type Admin, type Reporte, type User } from "@prisma/client";

const { tx, transaction } = vi.hoisted(() => {
    const tx = {
        reporte: { updateMany: vi.fn(async () => ({ count: 1 })) },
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
vi.mock("@/actions/adminEmpresas", () => ({ suspenderEmpresa: vi.fn(async () => ({ success: true })) }));
vi.mock("@/actions/adminCuentas", () => ({ desactivarCuentaAction: vi.fn(async () => ({ success: true })) }));
vi.mock("@/lib/comunidad/avisosModeracion", () => ({ advertirAlAutor: vi.fn(), avisarReporteALosAdmins: vi.fn() }));

import { obtenerReportesAdminAction, resolverReporteAction } from "./moderacion";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { suspenderEmpresa } from "@/actions/adminEmpresas";
import { desactivarCuentaAction } from "@/actions/adminCuentas";
import { advertirAlAutor } from "@/lib/comunidad/avisosModeracion";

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
const empresaAutora = {
    id: 4, nombre_comercial: "Hotel Caribe", estatus_verificacion: "APROBADA",
    usuario: { id: 40, correo: "rh@hotel.test", estadoCuenta: "ACTIVA" },
};
const estudianteAutor = { id: 3, nombre: "Ana", apellidoPaterno: "Paz", usuario: { id: 30, correo: "al@utchetumal.edu.mx", estadoCuenta: "ACTIVA" } };
const reporte: Reporte & Record<string, unknown> = {
    id: 13, tipoDestino: "PERFIL_EMPRESA", publicacionId: null, perfilReportadoId: 20,
    comentarioId: null, testimonioId: null, publicacionGrupoId: null,
    denunciantePerfilId: 21, denuncianteUsuarioId: 22, tipo: "OTRO",
    motivoExplicacion: null, claveDeduplicacion: "reporte-de-prueba", estatus: "PENDIENTE",
    createdAt: fecha, updatedAt: fecha,
    publicacion: null, comentario: null, testimonio: null, publicacionGrupo: null,
    perfilReportado: { estudiante: null, empresa: empresaAutora },
};
/** Un reporte de una publicación del muro, con su autor. */
const deContenido = (destino: "PUBLICACION" | "COMENTARIO", autor: object | null) => ({
    ...reporte, tipoDestino: destino, perfilReportadoId: null, perfilReportado: null,
    publicacionId: destino === "PUBLICACION" ? 77 : null, comentarioId: destino === "COMENTARIO" ? 88 : null,
    publicacion: destino === "PUBLICACION" ? { autorPerfil: autor, empresa: null } : null,
    comentario: destino === "COMENTARIO" ? { autorPerfil: autor } : null,
});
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

describe("resolverReporteAction: medidas (DEC-096)", () => {
    const resolver = (accion: string, motivo = "Lenguaje ofensivo") =>
        resolverReporteAction({ reporteId: 13, accion: accion as never, motivo });

    it("DEC-096 un reporte ya resuelto no se vuelve a resolver", async () => {
        vi.mocked(prisma.reporte.findUnique).mockResolvedValue({ ...reporte, estatus: "DESCARTADO" } as never);

        expect(await resolver("DESCARTE")).toEqual({ error: expect.stringContaining("ya se resolvió") });
        expect(transaction).not.toHaveBeenCalled();
    });

    it("DEC-096 si otro admin lo resolvió al mismo tiempo, no se guarda una segunda decisión", async () => {
        tx.reporte.updateMany.mockResolvedValueOnce({ count: 0 });

        expect(await resolver("DESCARTE")).toEqual({ error: expect.stringContaining("ya se resolvió") });
        expect(tx.reporte.updateMany).toHaveBeenCalledWith({
            where: { id: 13, estatus: { in: ["PENDIENTE", "EN_REVISION"] } }, data: { estatus: "DESCARTADO" },
        });
        expect(tx.reporteEvento.create).not.toHaveBeenCalled();
    });

    it.each([
        { caso: "«Restringir publicaciones» ya no se ofrece", accion: "RESTRINGIR_PUBLICACIONES", motivo: "Motivo válido", error: "Esa medida ya no está disponible." },
        { caso: "un motivo de menos de 5 caracteres", accion: "DESCARTE", motivo: "  no ", error: "Se requiere un motivo explicativo de al menos 5 caracteres." },
        { caso: "ocultar un perfil (solo se ocultan publicaciones y comentarios)", accion: "OCULTAR_CONTENIDO", motivo: "Motivo válido", error: "Esa medida no aplica a este reporte." },
    ])("DEC-096 rechaza $caso sin tocar nada", async ({ accion, motivo, error }) => {
        expect(await resolver(accion, motivo)).toEqual({ error });
        expect(transaction).not.toHaveBeenCalled();
        expect(suspenderEmpresa).not.toHaveBeenCalled();
    });

    it("DEC-096 sin autor (su cuenta se borró) no hay a quién advertir", async () => {
        vi.mocked(prisma.reporte.findUnique).mockResolvedValue(deContenido("COMENTARIO", null) as never);

        expect(await resolver("ADVERTENCIA")).toEqual({ error: "Esa medida no aplica a este reporte." });
        expect(advertirAlAutor).not.toHaveBeenCalled();
    });

    it("DEC-096 ocultar una publicación la quita del muro", async () => {
        vi.mocked(prisma.reporte.findUnique).mockResolvedValue(deContenido("PUBLICACION", { estudiante: estudianteAutor, empresa: null }) as never);

        expect(await resolver("OCULTAR_CONTENIDO")).toEqual({ success: true, mensaje: "Listo: el contenido ya no se ve en la comunidad." });
        expect(tx.publicacion.update).toHaveBeenCalledWith({ where: { id: 77 }, data: { ocultaPorModeracion: true } });
    });

    it("DEC-096 ocultar un comentario lo quita de la conversación", async () => {
        vi.mocked(prisma.reporte.findUnique).mockResolvedValue(deContenido("COMENTARIO", { estudiante: estudianteAutor, empresa: null }) as never);

        await resolver("OCULTAR_CONTENIDO");
        expect(tx.comentarioPublicacion.update).toHaveBeenCalledWith({ where: { id: 88 }, data: { ocultoPorModeracion: true } });
    });

    it("DEC-096 la advertencia le llega al autor con el motivo, dentro de la misma transacción", async () => {
        expect(await resolver("ADVERTENCIA")).toEqual({ success: true, mensaje: "Listo: se le envió la advertencia al autor." });
        expect(advertirAlAutor).toHaveBeenCalledWith(
            tx, expect.objectContaining({ tipo: "EMPRESA", usuarioId: 40, correo: "rh@hotel.test" }),
            expect.objectContaining({ id: 13, tipoDestino: "PERFIL_EMPRESA" }), "Lenguaje ofensivo",
        );
        expect(tx.reporte.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { estatus: "RESUELTO_SANCIONADO" } }));
    });

    it("DEC-096 RN-ADM-03 suspender a una empresa usa la suspensión de su ficha y luego cierra el reporte", async () => {
        expect(await resolver("SUSPENDER_PERFIL")).toEqual({ success: true, mensaje: "Listo: se suspendió la cuenta del autor." });
        expect(suspenderEmpresa).toHaveBeenCalledExactlyOnceWith(4, "Lenguaje ofensivo");
        expect(desactivarCuentaAction).not.toHaveBeenCalled();
        expect(tx.reporteEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ accion: "SUSPENDER_PERFIL", estadoNuevo: "RESUELTO_SANCIONADO" }) });
    });

    it("DEC-096 RN-CTA-11 suspender a un estudiante desactiva su cuenta, como desde su ficha", async () => {
        vi.mocked(prisma.reporte.findUnique).mockResolvedValue(deContenido("PUBLICACION", { estudiante: estudianteAutor, empresa: null }) as never);

        await resolver("SUSPENDER_PERFIL");
        expect(desactivarCuentaAction).toHaveBeenCalledExactlyOnceWith(30, "Lenguaje ofensivo");
        expect(suspenderEmpresa).not.toHaveBeenCalled();
    });

    it("DEC-096 si la suspensión falla (por ejemplo, ya estaba suspendida), se avisa y el reporte sigue pendiente", async () => {
        vi.mocked(suspenderEmpresa).mockResolvedValueOnce({ error: "Solo se pueden suspender empresas aprobadas o en correcciones." });

        expect(await resolver("SUSPENDER_PERFIL")).toEqual({ error: "Solo se pueden suspender empresas aprobadas o en correcciones." });
        expect(transaction).not.toHaveBeenCalled();
    });
});

describe("resolverReporteAction: suspender una cuenta que ya está suspendida o a la vez que otro admin (DEC-096)", () => {
    const suspender = () => resolverReporteAction({ reporteId: 13, accion: "SUSPENDER_PERFIL", motivo: "Reincidencia" });
    const conEmpresa = (estatus_verificacion: string, estadoCuenta = "ACTIVA") => ({
        ...reporte, perfilReportado: { estudiante: null, empresa: { ...empresaAutora, estatus_verificacion, usuario: { ...empresaAutora.usuario, estadoCuenta } } },
    });

    it.each([
        { caso: "empresa ya suspendida", fixture: () => conEmpresa("SUSPENDIDA") },
        { caso: "cuenta ya desactivada", fixture: () => conEmpresa("APROBADA", "DESACTIVADA") },
    ])("DEC-096 con la $caso no se vuelve a suspender: se registra la medida en el reporte", async ({ fixture }) => {
        vi.mocked(prisma.reporte.findUnique).mockResolvedValue(fixture() as never);

        expect(await suspender()).toEqual({ success: true, mensaje: "Listo: la cuenta ya estaba suspendida; se registró la medida." });
        expect(suspenderEmpresa).not.toHaveBeenCalled();
        expect(desactivarCuentaAction).not.toHaveBeenCalled();
        expect(tx.reporteEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ accion: "SUSPENDER_PERFIL" }) });
    });

    it("DEC-096 si suspendió y otro admin cerró el reporte en ese momento, el aviso lo dice", async () => {
        tx.reporte.updateMany.mockResolvedValueOnce({ count: 0 });

        expect(await suspender()).toEqual({ error: expect.stringContaining("La cuenta se suspendió, pero otro admin ya había cerrado este reporte") });
        expect(suspenderEmpresa).toHaveBeenCalledOnce();
    });
});

