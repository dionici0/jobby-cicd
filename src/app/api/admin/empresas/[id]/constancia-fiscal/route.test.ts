import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ sesion: vi.fn(), usuario: vi.fn(), documento: vi.fn(), bitacora: vi.fn() }));

vi.mock("@/lib/session", () => ({ getSession: mocks.sesion }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        user: { findUnique: mocks.usuario },
        documentoVerificacionEmpresa: { findUnique: mocks.documento },
        bitacoraAdmin: { create: mocks.bitacora },
        admin: { findUnique: async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" }) },
    },
}));

import { GET } from "./route";

function pedir(id = "19", consulta = "") {
    const request = { nextUrl: new URL(`http://localhost:3000/api/admin/empresas/${id}/constancia-fiscal${consulta}`) } as NextRequest;
    return GET(request, { params: Promise.resolve({ id }) });
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.sesion.mockResolvedValue({ userId: 2 });
    mocks.usuario.mockResolvedValue({ rol: "ADMIN", admin: { id: 20, esSuperAdmin: false } });
    mocks.documento.mockResolvedValue({ archivoBase64: Buffer.from("%PDF-1.4").toString("base64"), resultado: "PENDIENTE", empresa: { estatus_verificacion: "PENDIENTE" } });
    mocks.bitacora.mockResolvedValue({ id: 1 });
});

describe("descarga de la constancia fiscal (RN-EMP-12)", () => {
    it("RN-EMP-12 solo un admin la descarga", async () => {
        mocks.sesion.mockResolvedValueOnce(null);
        expect((await pedir()).status).toBe(401);
        mocks.usuario.mockResolvedValueOnce({ rol: "EMPRESA", admin: null });
        expect((await pedir()).status).toBe(403);
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });

    it("RN-EMP-12 registra qué admin la descargó y cuándo antes de entregarla (DEC-021, DEC-050)", async () => {
        const respuesta = await pedir();
        expect(respuesta.status).toBe(200);
        expect(respuesta.headers.get("Content-Type")).toBe("application/pdf");
        expect(mocks.bitacora).toHaveBeenCalledExactlyOnceWith({
            data: {
                actorTipo: "ADMIN", adminId: 20, actorNombre: "Rosa Díaz", accion: "CSF_DESCARGADA", objetivoTipo: "EMPRESA",
                objetivoId: 19, motivo: null,
            },
        });
    });

    it("RN-EMP-12 si no se puede registrar la descarga, no entrega el archivo", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.bitacora.mockRejectedValue(new Error("base caída"));
        const respuesta = await pedir();
        expect(respuesta.status).toBe(500);
        expect(respuesta.headers.get("Content-Type")).not.toBe("application/pdf");
    });

    it("una constancia ya revisada o inexistente no se entrega ni se registra", async () => {
        mocks.documento.mockResolvedValue({ archivoBase64: null, resultado: "VALIDADA", empresa: { estatus_verificacion: "APROBADA" } });
        expect((await pedir()).status).toBe(404);
        expect((await pedir("abc")).status).toBe(404);
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });

    it("DEC-092 la última validada se descarga en cualquier estado, y la descarga queda registrada como de la validada", async () => {
        mocks.documento.mockResolvedValue({
            validadaBase64: Buffer.from("%PDF-validada").toString("base64"), validadaSha256: "f".repeat(64),
        });
        const respuesta = await pedir("19", "?version=validada");

        expect(respuesta.status).toBe(200);
        expect(respuesta.headers.get("Content-Disposition")).toContain("constancia-fiscal-19-validada.pdf");
        expect(Buffer.from(await respuesta.arrayBuffer()).toString()).toBe("%PDF-validada");
        // Con la huella: aunque después se valide otra, se sabe qué documento bajó
        expect(mocks.bitacora).toHaveBeenCalledWith({ data: expect.objectContaining({ accion: "CSF_DESCARGADA", despues: { version: "validada", sha256: "f".repeat(64) } }) });
    });

    it("DEC-092 sin una validada guardada no hay nada que descargar", async () => {
        mocks.documento.mockResolvedValue({ validadaBase64: null, validadaSha256: null });
        expect((await pedir("19", "?version=validada")).status).toBe(404);
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });
});
