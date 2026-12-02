import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/actions/comunidad/helpers", () => ({
    obtenerOCrearPerfilComunidad: vi.fn(),
    existeBloqueoBilateral: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        documentoEstudiante: { findMany: vi.fn(), findUnique: vi.fn() },
        conversacion: { findUnique: vi.fn() },
        permisoDocumento: { findUnique: vi.fn() },
        $transaction: vi.fn(),
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
    compartirDocumentoEnChatAction, obtenerMisDocumentosAction, validarDescargaDocumentoAction,
} from "./documentos";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad } from "@/actions/comunidad/helpers";
import { prisma } from "@/lib/prisma";
import { AVISO_CUENTA_NO_DISPONIBLE, USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

const activa = { estadoCuenta: "ACTIVA" };

function empresa(estatus_verificacion: string) {
    return { id: 8, nombre_comercial: "Acme", estatus_verificacion, usuario: activa };
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 2, estudiante: { id: 7 }, empresa: null } as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
        { perfil: { id: 20 }, tipo: "ESTUDIANTE", entidadId: 7 } as never,
    );
    vi.mocked(existeBloqueoBilateral).mockResolvedValue(false);
});

describe("mis documentos", () => {
    it("RN-GEN-05 una empresa oculta con acceso al documento aparece como Usuario no disponible", async () => {
        vi.mocked(prisma.documentoEstudiante.findMany).mockResolvedValue([{
            id: 1, titulo: "CV",
            permisos: [
                { id: 11, estatus: "ACTIVO", beneficiario: { id: 30, estudiante: null, empresa: empresa("SUSPENDIDA") } },
                { id: 12, estatus: "ACTIVO", beneficiario: { id: 31, estudiante: null, empresa: empresa("APROBADA") } },
            ],
        }] as never);

        const [documento] = await obtenerMisDocumentosAction();

        // Se conserva el permiso (el estudiante puede revocarlo), sin el nombre de la empresa.
        expect(documento.permisos[0]).toMatchObject({
            id: 11,
            estatus: "ACTIVO",
            beneficiario: { id: 30, disponible: false, estudiante: null, empresa: { nombre_comercial: USUARIO_NO_DISPONIBLE } },
        });
        expect(documento.permisos[1].beneficiario).toMatchObject({ empresa: { nombre_comercial: "Acme" } });
    });
});

describe("compartir un documento en el chat", () => {
    it("RN-GEN-05 no se comparte un documento con una cuenta que ya no se muestra", async () => {
        vi.mocked(prisma.documentoEstudiante.findUnique).mockResolvedValue(
            { id: 1, estudianteId: 7, activo: true, titulo: "CV", tipo: "CV" } as never,
        );
        vi.mocked(prisma.conversacion.findUnique).mockResolvedValue({
            id: 99, estatus: "ACTIVA",
            participantes: [
                { perfilId: 20, perfil: { estudiante: { usuario: activa }, empresa: null } },
                { perfilId: 30, perfil: { estudiante: null, empresa: { ...empresa("APROBADA"), usuario: { estadoCuenta: "DESACTIVADA" } } } },
            ],
        } as never);

        const res = await compartirDocumentoEnChatAction({ documentoId: 1, conversacionId: 99 });

        expect(res).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });
});

describe("validar la descarga de un documento", () => {
    it("RN-GEN-05 la empresa deja de ver el documento de un estudiante oculto", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 1, estudiante: null, empresa: { id: 8 } } as never);
        vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
            { perfil: { id: 30 }, tipo: "EMPRESA", entidadId: 8 } as never,
        );
        vi.mocked(prisma.permisoDocumento.findUnique).mockResolvedValue({
            id: 11, otorgadoPorPerfilId: 20, beneficiarioPerfilId: 30, estatus: "ACTIVO", expiraAt: null,
            documento: { archivoUrl: "data:application/pdf;base64,AAAA", archivoNombre: "cv.pdf", archivoMime: "application/pdf" },
            conversacion: { estatus: "ACTIVA", participantes: [] },
            otorgadoPor: { estudiante: { usuario: { estadoCuenta: "BAJA_SOLICITADA" } }, empresa: null },
        } as never);

        const res = await validarDescargaDocumentoAction({ permisoId: 11 });

        expect(res).toEqual({ autorizado: false, error: AVISO_CUENTA_NO_DISPONIBLE });
    });
});
