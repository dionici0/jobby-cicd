import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RolUsuario } from "@prisma/client";

const mocks = vi.hoisted(() => ({ bloquearCuenta: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/postulaciones/transaccion", async (original) => ({
    ...(await original<typeof import("@/lib/postulaciones/transaccion")>()),
    ejecutarTransaccionSeleccion: (operacion: (tx: unknown) => unknown) => operacion(tx),
    bloquearCuentaActor: mocks.bloquearCuenta,
}));
vi.mock("@/lib/utils/hash", () => ({ encodeId: (id: number) => `hash-${id}` }));

const tx = {
    archivoCV: { upsert: vi.fn() },
    estudiante: { update: vi.fn() },
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
};

import {
    borrarCVSiNadieLoUsa, cambiarCVDelPerfil, dataUrlPdf, guardarArchivoCV, urlCVPostulacion, URL_CV_PERFIL,
} from "./archivoCV";

const PDF = Buffer.from("%PDF-1.4 nuevo");
const sql = (llamada: unknown[]) => (llamada[0] as TemplateStringsArray).join("?");

beforeEach(() => {
    vi.resetAllMocks();
    mocks.bloquearCuenta.mockResolvedValue({ id: 7, estudiante: { id: 3 } });
    tx.archivoCV.upsert.mockResolvedValue({ id: 80 });
    tx.$queryRaw.mockResolvedValue([{ cvArchivoId: 55 }]);
});

describe("almacenamiento del CV (RN-POS-05, DEC-042)", () => {
    it("RN-POS-05 el mismo PDF del mismo estudiante se guarda una sola vez: se busca por su sha256", async () => {
        expect(await guardarArchivoCV(tx as never, 3, PDF)).toBe(80);
        const hash = createHash("sha256").update(PDF).digest("hex");
        expect(tx.archivoCV.upsert).toHaveBeenCalledWith({
            where: { estudianteId_hash: { estudianteId: 3, hash } },
            update: {},
            create: { estudianteId: 3, hash, contenido: new Uint8Array(PDF), tamano: PDF.length },
            select: { id: true },
        });
    });

    it("DEC-042 (opción A) borra el archivo solo si ni el perfil ni ninguna postulación lo usan", async () => {
        await borrarCVSiNadieLoUsa(tx as never, 55);
        const consulta = sql(tx.$executeRaw.mock.calls[0]);
        expect(consulta).toContain('DELETE FROM "ArchivoCV"');
        expect(consulta).toContain('NOT EXISTS (SELECT 1 FROM "Estudiante" e WHERE e."cvArchivoId" = a."id")');
        expect(consulta).toContain('NOT EXISTS (SELECT 1 FROM "Postulacion" p WHERE p."cvArchivoId" = a."id")');
        expect(tx.$executeRaw.mock.calls[0][1]).toBe(55);
        await borrarCVSiNadieLoUsa(tx as never, null);
        expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it("RN-POS-05 cambiar el CV del perfil bloquea la cuenta y la fila del estudiante, y borra el anterior si nadie lo usa", async () => {
        expect(await cambiarCVDelPerfil(7, PDF)).toEqual({ estudianteId: 3, teniaCV: true });
        expect(mocks.bloquearCuenta).toHaveBeenCalledWith(tx, { usuarioId: 7, rol: RolUsuario.ESTUDIANTE, exigirVerificado: false });
        expect(sql(tx.$queryRaw.mock.calls[0])).toMatch(/FROM "Estudiante" WHERE "id" = \? FOR UPDATE/);
        expect(tx.estudiante.update).toHaveBeenCalledWith({ where: { id: 3 }, data: { cvArchivoId: 80 } });
        expect(tx.$executeRaw.mock.calls[0][1]).toBe(55);
    });

    it("RN-POS-05 quitar el CV deja el perfil sin archivo; subir el mismo PDF otra vez no cambia nada", async () => {
        expect(await cambiarCVDelPerfil(7, null)).toEqual({ estudianteId: 3, teniaCV: true });
        expect(tx.archivoCV.upsert).not.toHaveBeenCalled();
        expect(tx.estudiante.update).toHaveBeenCalledWith({ where: { id: 3 }, data: { cvArchivoId: null } });

        vi.clearAllMocks();
        tx.archivoCV.upsert.mockResolvedValue({ id: 55 });
        await cambiarCVDelPerfil(7, PDF);
        expect(tx.estudiante.update).not.toHaveBeenCalled();
        expect(tx.$executeRaw).not.toHaveBeenCalled();
    });

    it("las direcciones usan el id ofuscado y el data URL conserva el PDF", () => {
        expect(urlCVPostulacion(10)).toBe("/api/cv/postulacion/hash-10");
        expect(URL_CV_PERFIL).toBe("/api/cv/perfil");
        expect(dataUrlPdf(new Uint8Array(PDF))).toBe(`data:application/pdf;base64,${PDF.toString("base64")}`);
    });
});
