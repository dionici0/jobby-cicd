import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { nombreDeAdmin, quienEnBitacora, registrarEnBitacora } from "./bitacora";

function cliente(nombre: { nombre: string; apellidoPaterno: string } | null = { nombre: "Rosa", apellidoPaterno: "Díaz" }) {
    const crear = vi.fn(async (args: unknown) => ({ id: 1, args }));
    const buscar = vi.fn(async () => nombre);
    const db = { bitacoraAdmin: { create: crear }, admin: { findUnique: buscar } } as unknown as Pick<Prisma.TransactionClient, "bitacoraAdmin" | "admin">;
    return { db, crear, buscar };
}

describe("registrarEnBitacora (RN-ADM-07, DEC-050)", () => {
    it("RN-ADM-07 guarda quién, qué, sobre qué, el motivo y los estados, con el nombre del admin en la fecha", async () => {
        const { db, crear, buscar } = cliente();
        await registrarEnBitacora(db, {
            actor: { tipo: "ADMIN", adminId: 3 }, accion: "EMPRESA_SUSPENDIDA", objetivoTipo: "EMPRESA", objetivoId: 19,
            motivo: "Fraude", antes: { estatus: "APROBADA" }, despues: { estatus: "SUSPENDIDA" },
        });
        expect(buscar).toHaveBeenCalledWith({ where: { id: 3 }, select: { nombre: true, apellidoPaterno: true } });
        expect(crear).toHaveBeenCalledWith({ data: {
            actorTipo: "ADMIN", adminId: 3, actorNombre: "Rosa Díaz", accion: "EMPRESA_SUSPENDIDA", objetivoTipo: "EMPRESA",
            objetivoId: 19, motivo: "Fraude", antes: { estatus: "APROBADA" }, despues: { estatus: "SUSPENDIDA" },
        } });
    });

    it("RN-ADM-07 si ya trae el nombre del admin, no lo vuelve a leer", async () => {
        const { db, crear, buscar } = cliente();
        await registrarEnBitacora(db, { actor: { tipo: "ADMIN", adminId: 3, nombre: "Rosa Díaz" }, accion: "X", objetivoTipo: "EMPRESA", objetivoId: 1 });
        expect(buscar).not.toHaveBeenCalled();
        expect(crear.mock.calls[0][0]).toEqual({ data: {
            actorTipo: "ADMIN", adminId: 3, actorNombre: "Rosa Díaz", accion: "X", objetivoTipo: "EMPRESA", objetivoId: 1, motivo: null,
        } });
    });

    it("DEC-050 las acciones automáticas y las de la empresa no llevan admin ni nombre", async () => {
        const { db, crear, buscar } = cliente();
        await registrarEnBitacora(db, { actor: { tipo: "SISTEMA" }, accion: "VACANTE_VENCIDA", objetivoTipo: "VACANTE", objetivoId: 8 });
        await registrarEnBitacora(db, { actor: { tipo: "EMPRESA" }, accion: "SOLICITUD_ENVIADA", objetivoTipo: "EMPRESA", objetivoId: 19 });
        expect(buscar).not.toHaveBeenCalled();
        expect(crear.mock.calls.map(([args]) => (args as { data: unknown }).data)).toEqual([
            { actorTipo: "SISTEMA", adminId: null, actorNombre: null, accion: "VACANTE_VENCIDA", objetivoTipo: "VACANTE", objetivoId: 8, motivo: null },
            { actorTipo: "EMPRESA", adminId: null, actorNombre: null, accion: "SOLICITUD_ENVIADA", objetivoTipo: "EMPRESA", objetivoId: 19, motivo: null },
        ]);
    });

    it("un admin que todavía no completa su perfil queda sin nombre", async () => {
        const { db, crear } = cliente({ nombre: "", apellidoPaterno: "" });
        await registrarEnBitacora(db, { actor: { tipo: "ADMIN", adminId: 3 }, accion: "X", objetivoTipo: "EMPRESA", objetivoId: 1 });
        expect((crear.mock.calls[0][0] as { data: { actorNombre: unknown } }).data.actorNombre).toBeNull();
        expect(nombreDeAdmin(null)).toBeNull();
    });
});

describe("quienEnBitacora (KAN-47)", () => {
    const admin = { nombre: "Rosa", apellidoPaterno: "Ortiz" };

    it("HZ-36 muestra el nombre que tenía el admin en la fecha, no el de hoy", () => {
        expect(quienEnBitacora({ actorTipo: "ADMIN", actorNombre: "Rosa Díaz", admin })).toBe("Rosa Díaz");
    });

    it("en los registros anteriores, sin nombre guardado, usa el de hoy; si el admin ya no existe, lo dice", () => {
        expect(quienEnBitacora({ actorTipo: "ADMIN", actorNombre: null, admin })).toBe("Rosa Ortiz");
        expect(quienEnBitacora({ actorTipo: "ADMIN", actorNombre: null, admin: null })).toBe("Un admin que ya no existe");
    });

    it("DEC-050 lo automático es «Sistema» y lo de la empresa, «La empresa»", () => {
        expect(quienEnBitacora({ actorTipo: "SISTEMA", actorNombre: null, admin: null })).toBe("Sistema");
        expect(quienEnBitacora({ actorTipo: "EMPRESA", actorNombre: null, admin: null })).toBe("La empresa");
    });
});
