import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstadoCuenta } from "@prisma/client";
import { enlacePerfilPublico } from "@/lib/perfilPublico/enlace";

const mocks = vi.hoisted(() => ({ estudiante: vi.fn(), archivo: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: { estudiante: { findUnique: mocks.estudiante }, archivoCV: { findUnique: mocks.archivo } },
}));

import { GET } from "./route";

const pedir = (enlace: string) => GET(new Request("http://localhost/api/cv/publico/x"), { params: Promise.resolve({ enlace }) });

function estudiante(cambios: Record<string, unknown> = {}) {
    return { perfil_publico: true, compartir_cv: true, cvArchivoId: 55, usuario: { estadoCuenta: EstadoCuenta.ACTIVA }, ...cambios };
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.estudiante.mockResolvedValue(estudiante());
    mocks.archivo.mockResolvedValue({ contenido: new Uint8Array(Buffer.from("%PDF-1.4 publico")) });
});

describe("GET /api/cv/publico/[enlace] (RN-GEN-03, DEC-059)", () => {
    it("RN-GEN-03 entrega el CV si el estudiante compartió su perfil y su CV, sin que lo indexen", async () => {
        const res = await pedir(enlacePerfilPublico(3));
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toBe("application/pdf");
        expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
        expect(res.headers.get("Cache-Control")).toBe("private, no-store");
        expect(mocks.estudiante).toHaveBeenCalledWith({
            where: { id: 3 },
            select: { perfil_publico: true, compartir_cv: true, cvArchivoId: true, usuario: { select: { estadoCuenta: true } } },
        });
        expect(mocks.archivo).toHaveBeenCalledWith({ where: { id: 55 }, select: { contenido: true } });
    });

    it.each([
        ["«Compartir mi CV» apagado", estudiante({ compartir_cv: false })],
        ["el perfil sin compartir", estudiante({ perfil_publico: false })],
        ["sin CV", estudiante({ cvArchivoId: null })],
        ["la cuenta desactivada (DEC-069)", estudiante({ usuario: { estadoCuenta: EstadoCuenta.DESACTIVADA } })],
        ["la baja solicitada (DEC-069)", estudiante({ usuario: { estadoCuenta: EstadoCuenta.BAJA_SOLICITADA } })],
        ["un estudiante que no existe", null],
    ])("RN-GEN-03 responde «no encontrado» con %s", async (_caso, fila) => {
        mocks.estudiante.mockResolvedValue(fila);
        expect((await pedir(enlacePerfilPublico(3))).status).toBe(404);
        expect(mocks.archivo).not.toHaveBeenCalled();
    });

    it("RN-GEN-03 un enlace alterado no lee nada", async () => {
        const firma = enlacePerfilPublico(3).slice(enlacePerfilPublico(3).indexOf("-") + 1);
        expect((await pedir(`4-${firma}`)).status).toBe(404);
        expect(mocks.estudiante).not.toHaveBeenCalled();
    });

    it("RN-GEN-03 si el archivo ya no existe, responde «no encontrado»", async () => {
        mocks.archivo.mockResolvedValue(null);
        expect((await pedir(enlacePerfilPublico(3))).status).toBe(404);
    });
});
