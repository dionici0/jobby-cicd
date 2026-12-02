import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        grupoCarrera: { findUnique: vi.fn() },
        publicacionGrupoCarrera: { findMany: vi.fn(), create: vi.fn() },
        carrera: { findMany: vi.fn() },
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./helpers", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./helpers")>()),
    obtenerOCrearPerfilComunidad: vi.fn(),
}));

import { obtenerMiGrupoCarreraAction, publicarEnGrupoCarreraAction } from "./gruposCarrera";
import { AVISO_SIN_PRESENCIA_SOCIAL, obtenerOCrearPerfilComunidad } from "./helpers";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { PERFIL_VISIBLE } from "@/lib/cuentas/visibilidad";

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 40, estudiante: { id: 3, carreraId: 1 } } as never);
    vi.mocked(prisma.grupoCarrera.findUnique).mockResolvedValue({ id: 12, carreraId: 1, activo: true, carrera: { id: 1 } } as never);
    vi.mocked(prisma.publicacionGrupoCarrera.findMany).mockResolvedValue([]);
    vi.mocked(prisma.carrera.findMany).mockResolvedValue([]);
});

describe("obtenerMiGrupoCarreraAction", () => {
    it("RN-GEN-05 oculta las publicaciones del grupo de cuentas que no se muestran, nunca las propias", async () => {
        await obtenerMiGrupoCarreraAction(undefined, "DUDA");

        const { where } = vi.mocked(prisma.publicacionGrupoCarrera.findMany).mock.calls[0][0]!;
        expect(where).toEqual({
            grupoId: 12, activo: true, ocultoPorModeracion: false, categoria: "DUDA",
            autorPerfil: { OR: [PERFIL_VISIBLE, { estudiante: { usuarioId: 40 } }] },
        });
    });
});

describe("publicarEnGrupoCarreraAction", () => {
    const conInterruptor = (presenciaSocialActiva: boolean) => vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
        { perfil: { id: 5, presenciaSocialActiva }, tipo: "ESTUDIANTE", entidadId: 3 } as never,
    );

    it("HZ-69 con «Permitir publicar» apagado no publica en su grupo de carrera", async () => {
        conInterruptor(false);

        expect(await publicarEnGrupoCarreraAction({ grupoId: 12, contenido: "Hola, compañeros" }))
            .toEqual({ success: false, error: AVISO_SIN_PRESENCIA_SOCIAL });
        expect(prisma.publicacionGrupoCarrera.create).not.toHaveBeenCalled();
    });

    it("HZ-69 con «Permitir publicar» encendido sí publica", async () => {
        conInterruptor(true);
        vi.mocked(prisma.publicacionGrupoCarrera.create).mockResolvedValue({ id: 30 } as never);

        expect(await publicarEnGrupoCarreraAction({ grupoId: 12, contenido: "Hola, compañeros" }))
            .toMatchObject({ success: true, publicacionId: 30 });
    });
});
