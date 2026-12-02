import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/actions/comunidad/helpers", () => ({
    obtenerOCrearPerfilComunidad: vi.fn(),
    existeBloqueoBilateral: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { permisoDocumento: { findUnique: vi.fn() } } }));

import { GET } from "./route";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad } from "@/actions/comunidad/helpers";
import { prisma } from "@/lib/prisma";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

function permiso(estadoCuenta: string) {
    return {
        id: 11, otorgadoPorPerfilId: 20, beneficiarioPerfilId: 30, estatus: "ACTIVO", expiraAt: null,
        documento: { archivoUrl: "data:application/pdf;base64,JVBERi0=", archivoNombre: "cv.pdf" },
        conversacion: { estatus: "ACTIVA", participantes: [] },
        otorgadoPor: { estudiante: { usuario: { estadoCuenta } }, empresa: null },
    };
}

function descargar() {
    return GET(new Request("http://localhost/api/chat/documentos/11/descargar"), { params: Promise.resolve({ id: "11" }) });
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 1, estudiante: null, empresa: { id: 8 } } as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue({ perfil: { id: 30 }, tipo: "EMPRESA", entidadId: 8 } as never);
    vi.mocked(existeBloqueoBilateral).mockResolvedValue(false);
});

describe("GET /api/chat/documentos/[id]/descargar", () => {
    it.each(["DESACTIVADA", "BAJA_SOLICITADA"])(
        "RN-GEN-05 la empresa deja de descargar el documento de un estudiante %s", async (estadoCuenta) => {
            vi.mocked(prisma.permisoDocumento.findUnique).mockResolvedValue(permiso(estadoCuenta) as never);

            const respuesta = await descargar();

            expect(respuesta.status).toBe(403);
            expect(await respuesta.json()).toEqual({ error: AVISO_CUENTA_NO_DISPONIBLE });
        });

    it("RN-GEN-05 el documento de un estudiante activo se sigue descargando", async () => {
        vi.mocked(prisma.permisoDocumento.findUnique).mockResolvedValue(permiso("ACTIVA") as never);

        const respuesta = await descargar();

        expect(respuesta.status).toBe(200);
        expect(respuesta.headers.get("Content-Type")).toBe("application/pdf");
    });
});
