import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
    admin: vi.fn(), empresa: vi.fn(), actualizar: vi.fn(), bitacora: vi.fn(), correo: vi.fn(), campana: vi.fn(),
}));

const tx = {
    $queryRaw: () => Promise.resolve([]),
    empresa: { findUnique: mocks.empresa, updateMany: mocks.actualizar },
    bitacoraAdmin: { create: mocks.bitacora },
    admin: { findUnique: async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" }) },
    outboxEvento: { create: mocks.correo },
    notificacion: { createMany: mocks.campana },
    bandejaEstado: { upsert: async () => {} },
} as unknown as Prisma.TransactionClient;

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/notificaciones/envioAlMomento", () => ({ enviarCorreosAlMomento: vi.fn() }));
vi.mock("@/lib/postulaciones/transaccion", async (original) => ({
    ...(await original<typeof import("@/lib/postulaciones/transaccion")>()),
    ejecutarTransaccionSeleccion: (operacion: (t: Prisma.TransactionClient) => Promise<unknown>) => operacion(tx),
    bloquearCuentaActor: (...args: unknown[]) => mocks.admin(...args),
}));

import { corregirDatosEmpresa, mensajeEstadoNoCorregible } from "./correccionDatos";
import { ACCION_DATOS_EMPRESA_CORREGIDOS } from "./accionesBitacora";

const AHORA = new Date("2026-11-30T16:00:00Z");
const ACTUALIZADA = new Date("2026-11-01T12:00:00Z");
const actuales = {
    estado: "Quintana Roo", municipio: "Othón P. Blanco", nombre: "Ana", apellidoPaterno: "Paz", apellidoMaterno: null,
    cargo_contacto: "Reclutadora", telefono_contacto: "9831234567",
};
const formulario = (cambios: Record<string, unknown> = {}) => ({
    ...actuales, apellidoMaterno: "", motivo: "El municipio estaba mal", vistaAt: ACTUALIZADA.toISOString(), ...cambios,
});

beforeEach(() => {
    vi.clearAllMocks();
    mocks.admin.mockResolvedValue({ id: 2, rol: "ADMIN", admin: { id: 20, esSuperAdmin: false } });
    mocks.empresa.mockResolvedValue({
        id: 19, usuarioId: 41, updatedAt: ACTUALIZADA, estatus_verificacion: "APROBADA", ...actuales,
        usuario: { correo: "rh@empresa.test", estadoCuenta: "ACTIVA" },
    });
    mocks.actualizar.mockResolvedValue({ count: 1 });
    mocks.bitacora.mockResolvedValue({ id: 88 });
});

describe("corregirDatosEmpresa (DEC-092)", () => {
    it("DEC-092 corrige solo lo que cambió, deja el antes y el después en la bitácora y avisa a la empresa con el motivo", async () => {
        expect(await corregirDatosEmpresa(2, 19, formulario({ municipio: "Bacalar", cargo_contacto: "  Gerente   de RH " }), AHORA))
            .toEqual({ cambiados: ["municipio", "cargo_contacto"], avisada: true });

        // Lo que escribió el admin, sin espacios de más y sin cambiar mayúsculas («RH» no pasa a «Rh»)
        expect(mocks.actualizar).toHaveBeenCalledWith({
            where: { id: 19, updatedAt: ACTUALIZADA }, data: { municipio: "Bacalar", cargo_contacto: "Gerente de RH" },
        });
        expect(mocks.bitacora).toHaveBeenCalledWith({ data: expect.objectContaining({
            accion: ACCION_DATOS_EMPRESA_CORREGIDOS, objetivoTipo: "EMPRESA", objetivoId: 19, motivo: "El municipio estaba mal",
            antes: { municipio: "Othón P. Blanco", cargo_contacto: "Reclutadora" },
            despues: { municipio: "Bacalar", cargo_contacto: "Gerente de RH" },
        }) });
        const aviso = mocks.correo.mock.calls[0][0].data;
        expect(aviso).toMatchObject({ destinatarioEmail: "rh@empresa.test", claveDeduplicacion: "datos-corregidos:88" });
        expect(aviso.mensaje).toContain("• Municipio: «Bacalar»");
        expect(aviso.mensaje).toContain("Motivo: «El municipio estaba mal»");
        expect(mocks.campana).toHaveBeenCalled();
    });

    it("DEC-092 si cambia la persona de contacto, exige confirmar con la empresa y deja la autorización a su nombre", async () => {
        await expect(corregirDatosEmpresa(2, 19, formulario({ nombre: "Luis" }), AHORA))
            .rejects.toThrow("confirma que lo hablaste con la empresa por otro medio");
        expect(mocks.actualizar).not.toHaveBeenCalled();

        await corregirDatosEmpresa(2, 19, formulario({ nombre: "Luis", confirmado: true }), AHORA);
        expect(mocks.actualizar).toHaveBeenCalledWith({
            where: { id: 19, updatedAt: ACTUALIZADA }, data: { nombre: "Luis", contactoAutorizado: true, contactoAutorizadoAt: AHORA },
        });
        expect(mocks.bitacora.mock.calls[0][0].data.despues).toEqual({ nombre: "Luis", contactoConfirmadoPorAdmin: true });
    });

    it.each(["SIN_ENVIAR", "REQUIERE_CAMBIOS", "RECHAZADA"] as const)("DEC-092 en %s no la corrige el admin", async (estatus) => {
        mocks.empresa.mockResolvedValue({ id: 19, usuarioId: 41, updatedAt: ACTUALIZADA, estatus_verificacion: estatus, ...actuales, usuario: { correo: "x", estadoCuenta: "ACTIVA" } });
        await expect(corregirDatosEmpresa(2, 19, formulario({ municipio: "Bacalar" }), AHORA)).rejects.toThrow(mensajeEstadoNoCorregible(estatus));
        expect(mocks.actualizar).not.toHaveBeenCalled();
    });

    it("DEC-092 exige un municipio del estado elegido, el motivo y que algo cambie", async () => {
        await expect(corregirDatosEmpresa(2, 19, formulario({ municipio: "Guadalajara" }), AHORA)).rejects.toThrow("Elige un municipio de ese estado.");
        await expect(corregirDatosEmpresa(2, 19, formulario({ municipio: "Bacalar", motivo: " " }), AHORA)).rejects.toThrow("Escribe el motivo del cambio.");
        await expect(corregirDatosEmpresa(2, 19, formulario(), AHORA)).rejects.toThrow("No cambiaste ningún dato.");
    });

    it("no pisa con datos viejos lo que otro admin o la empresa cambiaron después de abrir la ficha", async () => {
        await expect(corregirDatosEmpresa(2, 19, formulario({ municipio: "Bacalar", vistaAt: "2026-10-01T00:00:00.000Z" }), AHORA))
            .rejects.toThrow("La empresa cambió desde que abriste la ficha");
        expect(mocks.actualizar).not.toHaveBeenCalled();
    });

    it("HZ-122 corrige un apellido que empieza con acento tal como lo escribe el admin", async () => {
        mocks.empresa.mockResolvedValue({
            id: 19, usuarioId: 41, updatedAt: ACTUALIZADA, estatus_verificacion: "APROBADA", ...actuales, apellidoPaterno: "ÁLvarez",
            usuario: { correo: "rh@empresa.test", estadoCuenta: "ACTIVA" },
        });
        await corregirDatosEmpresa(2, 19, formulario({ apellidoPaterno: "Álvarez", confirmado: true }), AHORA);
        expect(mocks.actualizar.mock.calls[0][0].data).toMatchObject({ apellidoPaterno: "Álvarez" });
    });

    it("solo un admin con el permiso corrige", async () => {
        mocks.admin.mockResolvedValue({ id: 2, rol: "ADMIN", admin: null });
        await expect(corregirDatosEmpresa(2, 19, formulario({ municipio: "Bacalar" }), AHORA)).rejects.toThrow("No tienes permisos");
    });

    it("RN-NOT-03 a una cuenta desactivada no le llegan avisos, pero la corrección queda", async () => {
        mocks.empresa.mockResolvedValue({ id: 19, usuarioId: 41, updatedAt: ACTUALIZADA, estatus_verificacion: "SUSPENDIDA", ...actuales, usuario: { correo: "x", estadoCuenta: "DESACTIVADA" } });
        expect(await corregirDatosEmpresa(2, 19, formulario({ municipio: "Bacalar" }), AHORA)).toMatchObject({ avisada: false });
        expect(mocks.bitacora).toHaveBeenCalled();
        expect(mocks.correo).not.toHaveBeenCalled();
        expect(mocks.campana).not.toHaveBeenCalled();
    });
});
