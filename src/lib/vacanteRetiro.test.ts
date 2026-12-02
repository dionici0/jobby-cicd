import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusVacante, type Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
    orden: [] as string[],
    cuenta: vi.fn(), vacante: vi.fn(), responder: vi.fn(), ruta: vi.fn(), bloqueo: vi.fn(),
    actualizar: vi.fn(), bitacora: vi.fn(), notificacion: vi.fn(), bandeja: vi.fn(), usuario: vi.fn(), correo: vi.fn(),
    registros: vi.fn(),
}));

const tx = {
    vacante: {
        findUnique: mocks.ruta,
        updateMany: (args: unknown) => { mocks.orden.push("vacante.updateMany"); return mocks.actualizar(args); },
    },
    $queryRaw: (sql: TemplateStringsArray, ...valores: unknown[]) => { mocks.orden.push(`raw:${sql.join("?").trim()}:${valores.join(",")}`); return mocks.bloqueo(); },
    bitacoraAdmin: { create: (args: unknown) => { mocks.orden.push("bitacora"); return mocks.bitacora(args); } },
    // KAN-47: la bitácora guarda el nombre del admin en la fecha
    admin: { findUnique: async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" }) },
    notificacion: { create: mocks.notificacion },
    $executeRaw: mocks.bandeja,
    user: { findUnique: mocks.usuario },
    outboxEvento: { create: mocks.correo },
} as unknown as Prisma.TransactionClient;

vi.mock("@/lib/postulaciones/transaccion", async (original) => ({
    ...(await original<typeof import("@/lib/postulaciones/transaccion")>()),
    ejecutarTransaccionSeleccion: (operacion: (t: Prisma.TransactionClient) => Promise<unknown>) => operacion(tx),
    bloquearCuentaActor: (...args: unknown[]) => { mocks.orden.push("cuenta"); return mocks.cuenta(...args); },
    bloquearVacante: (...args: unknown[]) => { mocks.orden.push("vacante"); return mocks.vacante(...args); },
}));
vi.mock("@/lib/postulaciones/cierreVacante", async (original) => ({
    ...(await original<typeof import("@/lib/postulaciones/cierreVacante")>()),
    responderPendientesAlCerrar: (...args: unknown[]) => { mocks.orden.push("responder"); return mocks.responder(...args); },
}));

import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { CAUSA_RETIRO_ESCUELA } from "@/lib/postulaciones/cierreVacante";
import {
    ACCION_VACANTE_RETIRADA, AVISO_VACANTE_YA_CONCLUIDA, MAX_CARACTERES_MOTIVO_RETIRO, idsRetiradas,
    motivosDeRetiro, retirarVacante,
} from "./vacanteRetiro";

const admin = { id: 7, rol: "ADMIN", admin: { id: 70, esSuperAdmin: false } };
const actualizada = new Date("2026-11-17T10:00:00Z");
const vacanteAbierta = {
    id: 3, titulo: "Prácticas de soporte", estatus: EstatusVacante.ABIERTA, procesoConcluidoAt: null, cerrada_en: null,
    updatedAt: actualizada, empresaId: 4, empresa: { id: 4, usuarioId: 40, nombre_comercial: "Empresa Uno" },
};

beforeEach(() => {
    vi.clearAllMocks();
    mocks.orden.length = 0;
    mocks.cuenta.mockResolvedValue(admin);
    mocks.vacante.mockResolvedValue(vacanteAbierta);
    mocks.ruta.mockResolvedValue({ empresa: { usuarioId: 40 } });
    mocks.bloqueo.mockResolvedValue([]);
    mocks.actualizar.mockResolvedValue({ count: 1 });
    mocks.responder.mockResolvedValue(3);
    mocks.bitacora.mockResolvedValue({ id: 900 });
    mocks.usuario.mockResolvedValue({ correo: "empresa@example.test" });
});

describe("retirarVacante (RN-VAC-12, RN-ADM-06)", () => {
    it("RN-VAC-12 el motivo es obligatorio y tiene tope; sin él no se abre la transacción", async () => {
        await expect(retirarVacante(7, 3, "   ")).rejects.toThrow("Escribe el motivo del retiro.");
        await expect(retirarVacante(7, 3, "x".repeat(MAX_CARACTERES_MOTIVO_RETIRO + 1))).rejects.toThrow(`${MAX_CARACTERES_MOTIVO_RETIRO} caracteres`);
        expect(mocks.cuenta).not.toHaveBeenCalled();
    });

    it("RN-ADM-06 sin perfil de admin no retira nada", async () => {
        mocks.cuenta.mockResolvedValue({ ...admin, admin: null });
        await expect(retirarVacante(7, 3, "Oferta engañosa")).rejects.toThrow("No tienes permisos");
        expect(mocks.vacante).not.toHaveBeenCalled();
    });

    it("RN-VAC-12 una vacante ya concluida no se retira y no se escribe nada", async () => {
        mocks.vacante.mockResolvedValue({ ...vacanteAbierta, estatus: EstatusVacante.CERRADA, procesoConcluidoAt: actualizada });
        await expect(retirarVacante(7, 3, "Oferta engañosa")).rejects.toThrow(AVISO_VACANTE_YA_CONCLUIDA);
        expect(mocks.actualizar).not.toHaveBeenCalled();
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });

    it("una vacante que no existe da error", async () => {
        mocks.ruta.mockResolvedValue(null);
        await expect(retirarVacante(7, 3, "Oferta engañosa")).rejects.toBeInstanceOf(ErrorProcesoSeleccion);
        expect(mocks.vacante).not.toHaveBeenCalled();
    });

    it.each([EstatusVacante.ABIERTA, EstatusVacante.PAUSADA, EstatusVacante.VENCIDA, EstatusVacante.CERRADA])(
        "RN-VAC-12 se retira una vacante %s que no está concluida (PM, 2026-11-17)",
        async (estatus) => {
            mocks.vacante.mockResolvedValue({ ...vacanteAbierta, estatus });
            await expect(retirarVacante(7, 3, "Oferta engañosa")).resolves.toEqual({ respondidas: 3 });
        },
    );

    it("RN-VAC-12 bloquea la cuenta de la empresa antes que su Empresa, y cierra la vacante antes de responder", async () => {
        await retirarVacante(7, 3, "  Oferta engañosa  ");
        // Como la desactivación y la baja (bloquearCuentaCascada): cuenta → Empresa (revisión de KAN-46)
        expect(mocks.orden).toEqual([
            "cuenta", 'raw:SELECT id FROM "User" WHERE id = ? FOR SHARE:40', "vacante", "vacante.updateMany", "responder", "bitacora",
        ]);
        expect(mocks.cuenta).toHaveBeenCalledWith(tx, { usuarioId: 7, rol: "ADMIN", exigirVerificado: false });
        const { where, data } = mocks.actualizar.mock.calls[0][0];
        expect(where).toEqual({ id: 3, updatedAt: actualizada, procesoConcluidoAt: null });
        expect(data).toMatchObject({ estatus: EstatusVacante.CERRADA, causaConclusion: CAUSA_RETIRO_ESCUELA });
        expect(data.procesoConcluidoAt).toBeInstanceOf(Date);
        expect(data.cerrada_en).toEqual(data.procesoConcluidoAt);
        const [, vacante, ahora] = mocks.responder.mock.calls[0];
        expect(vacante).toEqual({
            id: 3, titulo: "Prácticas de soporte", causaConclusion: CAUSA_RETIRO_ESCUELA,
            empresa: { usuarioId: 40, nombre_comercial: "Empresa Uno" },
        });
        expect(ahora).toEqual(data.procesoConcluidoAt);
    });

    it("una vacante cerrada con el botón anterior conserva su fecha de cierre", async () => {
        const cerrada = new Date("2026-11-01T12:00:00Z");
        mocks.vacante.mockResolvedValue({ ...vacanteAbierta, estatus: EstatusVacante.CERRADA, cerrada_en: cerrada });
        await retirarVacante(7, 3, "Oferta engañosa");
        expect(mocks.actualizar.mock.calls[0][0].data.cerrada_en).toEqual(cerrada);
    });

    it("si la vacante cambió a pesar del bloqueo, deshace todo", async () => {
        mocks.actualizar.mockResolvedValue({ count: 0 });
        await expect(retirarVacante(7, 3, "Oferta engañosa")).rejects.toThrow("La vacante cambió");
        expect(mocks.responder).not.toHaveBeenCalled();
    });

    it("RN-ADM-07 queda en la bitácora quién la retiró, por qué y cuántos candidatos recibieron respuesta", async () => {
        await retirarVacante(7, 3, "  Oferta engañosa  ");
        expect(mocks.bitacora.mock.calls[0][0].data).toEqual({
            actorTipo: "ADMIN", adminId: 70, actorNombre: "Rosa Díaz", accion: ACCION_VACANTE_RETIRADA, objetivoTipo: "VACANTE", objetivoId: 3,
            motivo: "Oferta engañosa", antes: { estatus: "ABIERTA" }, despues: { estatus: "CERRADA", respondidas: 3 },
        });
    });

    it("RN-VAC-12 la empresa recibe el motivo por correo y su aviso queda guardado para la campana (KAN-43)", async () => {
        await retirarVacante(7, 3, "Oferta engañosa");
        const notificacion = mocks.notificacion.mock.calls[0][0].data;
        expect(notificacion).toMatchObject({ usuarioId: 40, titulo: "La escuela retiró tu vacante", enlace: "/empresa/vacantes?tab=cerradas" });
        expect(notificacion.mensaje).toContain("«Prácticas de soporte»");
        expect(notificacion.mensaje).toContain("«Oferta engañosa»");
        expect(mocks.bandeja).toHaveBeenCalledOnce();
        const correo = mocks.correo.mock.calls[0][0].data;
        expect(correo).toMatchObject({
            tipo: "VACANTE_RETIRADA", destinatarioEmail: "empresa@example.test", postulacionId: null,
            claveDeduplicacion: "vacante-retirada:900", estado: "PENDIENTE",
        });
        expect(correo.mensaje).toContain("«Oferta engañosa»");
    });
});

describe("motivosDeRetiro (RN-VAC-12)", () => {
    const db = { bitacoraAdmin: { findMany: mocks.registros } } as unknown as Pick<Prisma.TransactionClient, "bitacoraAdmin">;

    it("sin vacantes retiradas no consulta", async () => {
        expect((await motivosDeRetiro(db, [])).size).toBe(0);
        expect(mocks.registros).not.toHaveBeenCalled();
    });

    it("lee el último motivo de cada vacante en una sola consulta", async () => {
        mocks.registros.mockResolvedValue([
            { objetivoId: 3, motivo: "El más reciente" }, { objetivoId: 3, motivo: "Uno anterior" }, { objetivoId: 5, motivo: "Otro" },
        ]);
        const motivos = await motivosDeRetiro(db, [3, 5]);
        expect(mocks.registros).toHaveBeenCalledOnce();
        expect(mocks.registros.mock.calls[0][0].where).toEqual({
            objetivoTipo: "VACANTE", objetivoId: { in: [3, 5] }, accion: ACCION_VACANTE_RETIRADA,
        });
        expect([...motivos]).toEqual([[3, "El más reciente"], [5, "Otro"]]);
    });

    it("idsRetiradas solo toma las vacantes con la causa del retiro", () => {
        expect(idsRetiradas([
            { id: 1, causaConclusion: CAUSA_RETIRO_ESCUELA }, { id: 2, causaConclusion: "CANCELADA_EMPRESA" }, { id: 3, causaConclusion: null },
        ])).toEqual([1]);
    });
});
