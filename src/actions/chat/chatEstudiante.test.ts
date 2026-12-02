import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/actions/comunidad/helpers", () => ({
    obtenerOCrearPerfilComunidad: vi.fn(),
    existeBloqueoBilateral: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        conexionEstudiante: { findFirst: vi.fn() },
        perfilComunidad: { findUnique: vi.fn() },
        conversacion: { findFirst: vi.fn(), create: vi.fn() },
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { iniciarChatConexionAction } from "./chatEstudiante";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad } from "@/actions/comunidad/helpers";
import { prisma } from "@/lib/prisma";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 2, estudiante: { id: 7 }, empresa: null } as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
        { perfil: { id: 20 }, tipo: "ESTUDIANTE", entidadId: 7 } as never,
    );
    vi.mocked(existeBloqueoBilateral).mockResolvedValue(false);
    vi.mocked(prisma.conexionEstudiante.findFirst).mockResolvedValue({ id: 1, estatus: "ACEPTADA" } as never);
    vi.mocked(prisma.conversacion.findFirst).mockResolvedValue(null);
    vi.mocked(prisma.conversacion.create).mockResolvedValue({ id: 99 } as never);
});

describe("iniciar chat con una conexión", () => {
    it.each(["DESACTIVADA", "BAJA_SOLICITADA", "PENDIENTE"])(
        "RN-GEN-05 no se abre un chat con un estudiante %s", async (estadoCuenta) => {
            vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue(
                { estudiante: { usuario: { estadoCuenta } }, empresa: null } as never,
            );

            const res = await iniciarChatConexionAction({ conexionPerfilId: 30 });

            expect(res).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
            expect(prisma.conversacion.findFirst).not.toHaveBeenCalled();
            expect(prisma.conversacion.create).not.toHaveBeenCalled();
        });

    it("RN-GEN-05 con un estudiante activo el chat se abre", async () => {
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue(
            { estudiante: { usuario: { estadoCuenta: "ACTIVA" } }, empresa: null } as never,
        );

        const res = await iniciarChatConexionAction({ conexionPerfilId: 30 });

        expect(res).toEqual({ success: true, conversacionId: 99 });
    });
});
