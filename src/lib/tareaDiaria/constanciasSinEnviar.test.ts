import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = {
        $queryRaw: vi.fn(),
        documentoVerificacionEmpresa: { findUnique: vi.fn(), updateMany: vi.fn() },
        empresa: { update: vi.fn() },
        bitacoraAdmin: { create: vi.fn() },
    };
    return { tx, lote: vi.fn(), transaccion: vi.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)) };
});
vi.mock("@/lib/prisma", () => ({ prisma: { documentoVerificacionEmpresa: { findMany: mocks.lote } } }));
vi.mock("@/lib/postulaciones/transaccion", () => ({ ejecutarTransaccionSeleccion: mocks.transaccion }));

import { borrarConstanciasSinEnviar, corteConstanciasSinEnviar } from "./constanciasSinEnviar";

const hoy = "2026-11-30";
// Inicio del 1 de noviembre en Chetumal (UTC-5): lo subido antes ya cumplió 30 días el 30 de noviembre
const corte = new Date("2026-11-01T05:00:00.000Z");
const correr = () => borrarConstanciasSinEnviar({ hoy, presupuesto: { agotado: () => false } });
const subida = new Date("2026-10-31T23:00:00.000Z");

function actual(cambios: Record<string, unknown> = {}) {
    return { archivoBase64: "JVBERi0=", archivoSubidoAt: subida, resultado: "PENDIENTE", empresa: { estatus_verificacion: "SIN_ENVIAR" }, ...cambios };
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.lote.mockResolvedValueOnce([{ id: 4, empresaId: 19, archivoSubidoAt: subida }]).mockResolvedValue([]);
    mocks.tx.documentoVerificacionEmpresa.findUnique.mockResolvedValue(actual());
    mocks.tx.documentoVerificacionEmpresa.updateMany.mockResolvedValue({ count: 1 });
});

describe("constanciasSinEnviar (RN-EMP-12, DEC-021)", () => {
    it("RN-EMP-12 los 30 días se cuentan en fechas de Chetumal", () => {
        expect(corteConstanciasSinEnviar(hoy)).toEqual(corte);
    });

    it("RN-EMP-12 busca solo CSF con archivo, sin revisar, de empresas que no enviaron su expediente", async () => {
        await correr();
        expect(mocks.lote.mock.calls[0][0].where).toEqual({
            id: { gt: 0 }, archivoBase64: { not: null }, resultado: "PENDIENTE", archivoSubidoAt: { lt: corte },
            empresa: { estatus_verificacion: { in: ["SIN_ENVIAR", "REQUIERE_CAMBIOS"] } },
        });
    });

    it("RN-EMP-12 borra el archivo con la empresa bloqueada y lo deja en la bitácora como «Sistema»", async () => {
        expect(await correr()).toMatchObject({ procesados: 1, fallidos: 0 });
        expect(mocks.tx.$queryRaw).toHaveBeenCalledOnce();
        expect(mocks.tx.documentoVerificacionEmpresa.updateMany).toHaveBeenCalledWith({
            where: { id: 4, archivoSubidoAt: subida, resultado: "PENDIENTE" }, data: { archivoBase64: null, archivoSubidoAt: null },
        });
        // Un envío que leyó la CSF antes de borrarla ya no puede dejar a la empresa en revisión sin constancia
        expect(mocks.tx.empresa.update).toHaveBeenCalledWith({ where: { id: 19 }, data: { updatedAt: expect.any(Date) } });
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledWith({
            data: {
                actorTipo: "SISTEMA", adminId: null, actorNombre: null, accion: "CSF_BORRADA_SIN_ENVIAR", objetivoTipo: "EMPRESA",
                objetivoId: 19, motivo: null, antes: { subidaAt: subida.toISOString() },
            },
        });
    });

    it.each([
        ["la empresa ya la envió a revisión", actual({ empresa: { estatus_verificacion: "PENDIENTE" } })],
        ["subió otra después del corte", actual({ archivoSubidoAt: new Date("2026-11-20T15:00:00.000Z") })],
        ["ya se revisó", actual({ resultado: "VALIDADA", archivoBase64: null })],
    ])("RN-EMP-12 no la toca si %s mientras tanto", async (_caso, leida) => {
        mocks.tx.documentoVerificacionEmpresa.findUnique.mockResolvedValue(leida);
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });
        expect(mocks.tx.documentoVerificacionEmpresa.updateMany).not.toHaveBeenCalled();
        expect(mocks.tx.bitacoraAdmin.create).not.toHaveBeenCalled();
    });
});
