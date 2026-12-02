import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
    orden: [] as string[], admin: vi.fn(), empresa: vi.fn(), actualizar: vi.fn(), bitacora: vi.fn(), correo: vi.fn(), campana: vi.fn(),
}));

const tx = {
    $queryRaw: (sql: TemplateStringsArray, ...valores: unknown[]) => { mocks.orden.push(`raw:${sql.join("?").trim()}:${valores.join(",")}`); return Promise.resolve([]); },
    empresa: { findUnique: mocks.empresa, updateMany: mocks.actualizar },
    bitacoraAdmin: { create: mocks.bitacora },
    admin: { findUnique: async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" }) },
    outboxEvento: { create: mocks.correo },
    notificacion: { createMany: mocks.campana },
    bandejaEstado: { upsert: async () => {} },
} as unknown as Prisma.TransactionClient;

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/postulaciones/transaccion", async (original) => ({
    ...(await original<typeof import("@/lib/postulaciones/transaccion")>()),
    ejecutarTransaccionSeleccion: (operacion: (t: Prisma.TransactionClient) => Promise<unknown>) => operacion(tx),
    bloquearCuentaActor: (...args: unknown[]) => { mocks.orden.push("admin"); return mocks.admin(...args); },
}));

import { ACCION_NOMBRE_COMERCIAL_CAMBIADO, cambiarNombreComercial } from "./nombreComercial";

const AHORA = new Date("2026-11-18T16:00:00Z");
const ACTUALIZADA = new Date("2026-11-01T12:00:00Z");

beforeEach(() => {
    vi.clearAllMocks();
    mocks.orden.length = 0;
    mocks.admin.mockResolvedValue({ id: 2, rol: "ADMIN", admin: { id: 20, esSuperAdmin: false } });
    mocks.empresa.mockResolvedValue({ id: 19, usuarioId: 41, nombre_comercial: "Empresa Uno", updatedAt: ACTUALIZADA, usuario: { correo: "rh@empresa.test", estadoCuenta: "ACTIVA" } });
    mocks.actualizar.mockResolvedValue({ count: 1 });
    mocks.bitacora.mockResolvedValue({ id: 77 });
});

describe("cambiarNombreComercial (RN-EMP-16, DEC-045)", () => {
    it("RN-EMP-16 exige el nombre y el motivo antes de abrir la transacción", async () => {
        await expect(cambiarNombreComercial(2, 19, { nombreComercial: " ", motivo: "x" }, AHORA)).rejects.toThrow("Escribe el nombre comercial.");
        await expect(cambiarNombreComercial(2, 19, { nombreComercial: "Empresa Dos", motivo: "" }, AHORA)).rejects.toThrow("Escribe el motivo del cambio.");
        await expect(cambiarNombreComercial(2, 19, { nombreComercial: "x".repeat(121), motivo: "m" }, AHORA)).rejects.toThrow("120 caracteres");
        expect(mocks.admin).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 solo un admin con el permiso lo cambia", async () => {
        mocks.admin.mockResolvedValue({ id: 2, rol: "ADMIN", admin: null });
        await expect(cambiarNombreComercial(2, 19, { nombreComercial: "Empresa Dos", motivo: "Cambió de marca" }, AHORA)).rejects.toThrow("No tienes permisos");
        expect(mocks.actualizar).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 cambia el nombre, deja el antes y el después en la bitácora y avisa a la empresa con el motivo", async () => {
        expect(await cambiarNombreComercial(2, 19, { nombreComercial: "  Empresa Dos ", motivo: "Cambió de marca" }, AHORA))
            .toEqual({ nombreComercial: "Empresa Dos" });
        // Revisión de KAN-43: la cuenta de la empresa antes que su Empresa (el aviso de la campana apunta a ella)
        expect(mocks.orden).toEqual(["admin", 'raw:SELECT id FROM "User" WHERE id = ? FOR SHARE:41', 'raw:SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE:19']);
        expect(mocks.actualizar).toHaveBeenCalledWith({ where: { id: 19, updatedAt: ACTUALIZADA }, data: { nombre_comercial: "Empresa Dos" } });
        expect(mocks.bitacora).toHaveBeenCalledWith({
            data: {
                actorTipo: "ADMIN", adminId: 20, actorNombre: "Rosa Díaz", accion: ACCION_NOMBRE_COMERCIAL_CAMBIADO, objetivoTipo: "EMPRESA", objetivoId: 19,
                motivo: "Cambió de marca", antes: { nombreComercial: "Empresa Uno" }, despues: { nombreComercial: "Empresa Dos" },
            },
        });
        const aviso = mocks.correo.mock.calls[0][0].data;
        expect(aviso).toMatchObject({ destinatarioEmail: "rh@empresa.test", claveDeduplicacion: "nombre-comercial:77" });
        expect(aviso.mensaje).toContain("de «Empresa Uno» a «Empresa Dos»");
        expect(aviso.mensaje).toContain("Motivo: «Cambió de marca»");
        // DEC-053 (KAN-43): también en su campana
        expect(mocks.campana).toHaveBeenCalledExactlyOnceWith({ data: [{
            usuarioId: 41, tipo: "GENERAL", titulo: aviso.titulo, mensaje: aviso.mensaje, enlace: "/empresa/inicio",
        }] });
    });

    it("RN-EMP-16 a una cuenta desactivada se le cambia el nombre, pero no se le encola el aviso", async () => {
        mocks.empresa.mockResolvedValue({ id: 19, usuarioId: 41, nombre_comercial: "Empresa Uno", updatedAt: ACTUALIZADA, usuario: { correo: "rh@empresa.test", estadoCuenta: "DESACTIVADA" } });
        expect(await cambiarNombreComercial(2, 19, { nombreComercial: "Empresa Dos", motivo: "m" }, AHORA)).toEqual({ nombreComercial: "Empresa Dos" });
        expect(mocks.bitacora).toHaveBeenCalledOnce();
        expect(mocks.correo).not.toHaveBeenCalled();
        expect(mocks.campana).not.toHaveBeenCalled();
    });

    it("rechaza el mismo nombre y un cambio simultáneo", async () => {
        await expect(cambiarNombreComercial(2, 19, { nombreComercial: "Empresa Uno", motivo: "m" }, AHORA)).rejects.toThrow("Es el mismo nombre comercial");
        mocks.actualizar.mockResolvedValue({ count: 0 });
        await expect(cambiarNombreComercial(2, 19, { nombreComercial: "Empresa Dos", motivo: "m" }, AHORA)).rejects.toThrow("La empresa cambió");
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });
});
