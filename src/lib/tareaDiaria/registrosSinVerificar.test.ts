import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = {
        user: { deleteMany: vi.fn() },
        passwordResetToken: { deleteMany: vi.fn() },
        estudiante: { findUnique: vi.fn() },
        bitacoraAdmin: { updateMany: vi.fn() },
    };
    return {
        tx, candidatos: vi.fn(), bloquearCuenta: vi.fn(), bloquearCascadas: vi.fn(), omitirOutbox: vi.fn(),
        transaccion: vi.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)),
    };
});
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findMany: mocks.candidatos } } }));
vi.mock("@/lib/postulaciones/cascadasCuenta", () => ({
    bloquearCuentaCascada: mocks.bloquearCuenta, bloquearCascadasCuenta: mocks.bloquearCascadas,
    omitirOutboxCuenta: mocks.omitirOutbox,
}));
vi.mock("@/lib/postulaciones/transaccion", () => ({
    ErrorProcesoSeleccion: class extends Error {}, ejecutarTransaccionSeleccion: mocks.transaccion,
}));

import { corteRegistrosSinVerificar, purgarRegistrosSinVerificar } from "./registrosSinVerificar";

const hoy = "2026-11-03";
const corte = new Date("2026-10-28T05:00:00.000Z"); // inicio del 28 de octubre en Chetumal
const correr = () => purgarRegistrosSinVerificar({ hoy, presupuesto: { agotado: () => false } });

function registro(id: number, ultimoCodigo: string | null, cambios: Record<string, unknown> = {}) {
    return {
        id, correo: `registro${id}@utchetumal.edu.mx`, rol: "ESTUDIANTE", verifiedAt: null, estadoCuenta: "PENDIENTE" as const,
        ultimo_reenvio_at: ultimoCodigo ? new Date(ultimoCodigo) : null,
        updatedAt: new Date("2026-10-20T15:00:00.000Z"), ...cambios,
    };
}

let cuentas: Map<number, ReturnType<typeof registro>>;

beforeEach(() => {
    vi.resetAllMocks();
    mocks.transaccion.mockImplementation(async (operacion) => operacion(mocks.tx));
    mocks.bloquearCuenta.mockImplementation(async (_tx: unknown, id: number) => cuentas.get(id) ?? null);
    mocks.bloquearCascadas.mockResolvedValue([]);
    mocks.tx.user.deleteMany.mockResolvedValue({ count: 1 });
    mocks.tx.passwordResetToken.deleteMany.mockResolvedValue({ count: 0 });
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

function usar(...lista: ReturnType<typeof registro>[]) {
    cuentas = new Map(lista.map((c) => [c.id, c]));
    mocks.candidatos.mockResolvedValue(lista.map(({ id }) => ({ id })));
}

describe("RN-CTA-05 la tarea diaria borra los registros sin verificar a los 7 días del último código", () => {
    it("RN-CTA-05 el corte es el inicio del día de Chetumal de hace 6 días", () => {
        expect(corteRegistrosSinVerificar(hoy)).toEqual(corte);
    });

    it("RN-CTA-05 busca estudiantes y empresas sin verificar, nunca admins, con el último código vencido", async () => {
        usar();
        await correr();
        expect(mocks.candidatos).toHaveBeenCalledWith({
            where: {
                id: { gt: 0 }, estadoCuenta: "PENDIENTE" as const, rol: { in: ["ESTUDIANTE", "EMPRESA"] },
                OR: [
                    { ultimo_reenvio_at: { lt: corte } },
                    { ultimo_reenvio_at: null, updatedAt: { lt: corte } },
                ],
            },
            select: { id: true }, orderBy: { id: "asc" }, take: 100,
        });
    });

    it("RN-CTA-05 borra el registro de hace 8 días y no el de hace 6", async () => {
        usar(registro(1, "2026-10-26T15:00:00.000Z"), registro(2, "2026-10-28T15:00:00.000Z"));

        expect(await correr()).toEqual({ procesados: 1, fallidos: 0, omitidos: 1, incompleto: false });

        expect(mocks.tx.user.deleteMany).toHaveBeenCalledOnce();
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledWith({
            where: { id: 1, estadoCuenta: "PENDIENTE" as const, updatedAt: new Date("2026-10-20T15:00:00.000Z") },
        });
    });

    it("RN-CTA-05 cuenta los días en fechas de Chetumal: un código del día 7 a las 23:30 ya cumplió", async () => {
        usar(registro(1, "2026-10-28T04:30:00.000Z")); // 27 de octubre, 23:30 en Chetumal
        expect(await correr()).toMatchObject({ procesados: 1 });
    });

    it("RN-CTA-05 libera el correo y la matrícula: borra la cuenta y su token de recuperación", async () => {
        usar(registro(1, "2026-10-20T15:00:00.000Z"), registro(2, "2026-10-20T15:00:00.000Z", { rol: "EMPRESA" }));
        mocks.bloquearCascadas.mockResolvedValueOnce([40]);

        expect(await correr()).toMatchObject({ procesados: 2, fallidos: 0 });

        expect(mocks.omitirOutbox).toHaveBeenCalledWith(mocks.tx, [40]);
        expect(mocks.tx.passwordResetToken.deleteMany).toHaveBeenCalledWith({ where: { email: "registro1@utchetumal.edu.mx" } });
        expect(mocks.tx.passwordResetToken.deleteMany).toHaveBeenCalledWith({ where: { email: "registro2@utchetumal.edu.mx" } });
        expect(mocks.bloquearCuenta.mock.invocationCallOrder[0]).toBeLessThan(mocks.tx.user.deleteMany.mock.invocationCallOrder[0]);
    });

    it("RN-ADM-07 si la escuela había corregido su matrícula, la bitácora se queda sin ella antes de borrar", async () => {
        usar(registro(1, "2026-10-20T15:00:00.000Z"));
        mocks.tx.estudiante.findUnique.mockResolvedValue({ id: 42 });
        expect(await correr()).toMatchObject({ procesados: 1 });
        expect(mocks.tx.bitacoraAdmin.updateMany).toHaveBeenCalledWith({
            where: { objetivoTipo: "ESTUDIANTE", objetivoId: 42 }, data: { antes: Prisma.DbNull, despues: Prisma.DbNull },
        });
        expect(mocks.tx.bitacoraAdmin.updateMany.mock.invocationCallOrder[0]).toBeLessThan(mocks.tx.user.deleteMany.mock.invocationCallOrder[0]);
    });

    it("RN-CTA-05 sin fecha de último código usa el último cambio de la cuenta, que nunca es anterior", async () => {
        usar(
            registro(1, null, { updatedAt: new Date("2026-10-25T15:00:00.000Z") }),
            registro(2, null, { updatedAt: new Date("2026-10-30T15:00:00.000Z") }),
        );
        expect(await correr()).toMatchObject({ procesados: 1, omitidos: 1 });
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledWith({ where: expect.objectContaining({ id: 1 }) });
    });

    it("RN-CTA-05 no borra si al bloquear la cuenta ya se verificó, es admin o recibió un código nuevo", async () => {
        usar(
            registro(1, "2026-10-20T15:00:00.000Z", { verifiedAt: new Date("2026-11-03T05:30:00.000Z"), estadoCuenta: "ACTIVA" as const }),
            registro(2, "2026-10-20T15:00:00.000Z", { rol: "ADMIN" }),
            registro(3, "2026-11-03T05:59:00.000Z"),
        );
        expect(await correr()).toEqual({ procesados: 0, fallidos: 0, omitidos: 3, incompleto: false });
        expect(mocks.tx.user.deleteMany).not.toHaveBeenCalled();
    });

    it("RN-CTA-05 si una cuenta falla se anota y las demás se borran igual", async () => {
        usar(registro(1, "2026-10-20T15:00:00.000Z"), registro(2, "2026-10-20T15:00:00.000Z"));
        mocks.tx.user.deleteMany.mockResolvedValueOnce({ count: 0 });

        expect(await correr()).toEqual({ procesados: 1, fallidos: 1, omitidos: 0, incompleto: false });
        expect(console.error).toHaveBeenCalledWith("[tarea-diaria] registrosSinVerificar: falló el elemento 1", expect.any(Error));
    });

    it("RN-CTA-05 correr la tarea dos veces no borra de más: la segunda ya no encuentra el registro", async () => {
        usar(registro(1, "2026-10-20T15:00:00.000Z"));
        expect(await correr()).toMatchObject({ procesados: 1 });
        cuentas.clear();
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledOnce();
    });
});
