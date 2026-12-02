import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { adminsQueRecibenAvisos, avisarEnCampana } from "./avisos";

function crearTx() {
    const tx = {
        notificacion: { createMany: vi.fn(async () => ({ count: 1 })) },
        bandejaEstado: { upsert: vi.fn(async (_args: { where: { usuarioId: number } }) => ({})) },
        user: { findMany: vi.fn(async () => [{ id: 1, correo: "laura@utchetumal.edu.mx" }]) },
    };
    return { tx, cliente: tx as unknown as Prisma.TransactionClient };
}

describe("avisarEnCampana (RN-NOT-02)", () => {
    it("RN-NOT-02 deja el aviso y sube la revisión de la bandeja de su destinatario", async () => {
        const { tx, cliente } = crearTx();
        await avisarEnCampana(cliente, { usuarioId: 41, titulo: "Título", mensaje: "Mensaje", enlace: "/empresa/inicio" });
        expect(tx.notificacion.createMany).toHaveBeenCalledExactlyOnceWith({ data: [
            { usuarioId: 41, tipo: "GENERAL", titulo: "Título", mensaje: "Mensaje", enlace: "/empresa/inicio" },
        ] });
        expect(tx.bandejaEstado.upsert).toHaveBeenCalledExactlyOnceWith({
            where: { usuarioId: 41 }, create: { usuarioId: 41, revision: BigInt(1) }, update: { revision: { increment: BigInt(1) } },
        });
    });

    it("RN-NOT-02 con varios avisos, una sola escritura y una revisión por destinatario", async () => {
        const { tx, cliente } = crearTx();
        await avisarEnCampana(cliente, [
            { usuarioId: 1, titulo: "A", mensaje: "a" }, { usuarioId: 2, titulo: "B", mensaje: "b" }, { usuarioId: 1, titulo: "C", mensaje: "c" },
        ]);
        expect(tx.notificacion.createMany).toHaveBeenCalledOnce();
        expect(tx.notificacion.createMany.mock.calls[0]).toEqual([{ data: [
            { usuarioId: 1, tipo: "GENERAL", titulo: "A", mensaje: "a", enlace: null },
            { usuarioId: 2, tipo: "GENERAL", titulo: "B", mensaje: "b", enlace: null },
            { usuarioId: 1, tipo: "GENERAL", titulo: "C", mensaje: "c", enlace: null },
        ] }]);
        expect(tx.bandejaEstado.upsert.mock.calls.map(([args]) => args.where.usuarioId)).toEqual([1, 2]);
    });

    it("RN-NOT-02 sin avisos no escribe nada", async () => {
        const { tx, cliente } = crearTx();
        await avisarEnCampana(cliente, []);
        expect(tx.notificacion.createMany).not.toHaveBeenCalled();
        expect(tx.bandejaEstado.upsert).not.toHaveBeenCalled();
    });
});

describe("adminsQueRecibenAvisos (RN-NOT-05)", () => {
    it("RN-NOT-05 solo los admins con la cuenta activa: no los desactivados ni los que no crean su contraseña (PM, 2026-11-22)", async () => {
        const { tx, cliente } = crearTx();
        expect(await adminsQueRecibenAvisos(cliente)).toEqual([{ id: 1, correo: "laura@utchetumal.edu.mx" }]);
        expect(tx.user.findMany).toHaveBeenCalledExactlyOnceWith({
            where: { rol: "ADMIN", estadoCuenta: "ACTIVA", admin: { isNot: null } },
            select: { id: true, correo: true }, orderBy: { id: "asc" },
        });
    });
});
