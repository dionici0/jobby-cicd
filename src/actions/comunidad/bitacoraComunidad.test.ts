import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = {
        publicacion: { update: vi.fn() },
        publicacionGrupoCarrera: { update: vi.fn() },
        bitacoraAdmin: { create: vi.fn() },
        admin: { findUnique: vi.fn(async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" })) },
    };
    return { tx, usuario: vi.fn(), publicacion: vi.fn(), publicacionGrupo: vi.fn() };
});
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        publicacion: { findUnique: mocks.publicacion },
        publicacionGrupoCarrera: { findUnique: mocks.publicacionGrupo },
        $transaction: (operacion: (tx: unknown) => unknown) => operacion(mocks.tx),
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));

import { retirarPublicacionAction } from "./publicaciones";
import { eliminarPublicacionGrupoAction } from "./gruposCarrera";

const ADMIN = { id: 9, rol: "ADMIN", admin: { id: 3, esSuperAdmin: false }, empresa: null, estudiante: null };

beforeEach(() => {
    vi.clearAllMocks();
    mocks.publicacion.mockResolvedValue({ id: 40, empresaId: 7, activa: true, autorPerfil: null });
    mocks.publicacionGrupo.mockResolvedValue({ id: 50, autorUsuarioId: 21, activo: true });
});

describe("lo que un admin quita de la comunidad queda en la bitácora (RN-ADM-07, DEC-050)", () => {
    it("RN-ADM-07 retirar la publicación de una empresa deja quién, el motivo y el estado", async () => {
        mocks.usuario.mockResolvedValue(ADMIN);
        expect(await retirarPublicacionAction({ publicacionId: 40, motivo: "Oferta engañosa" })).toMatchObject({ success: true });
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "ADMIN", adminId: 3, actorNombre: "Rosa Díaz", accion: "PUBLICACION_RETIRADA", objetivoTipo: "PUBLICACION",
            objetivoId: 40, motivo: "Oferta engañosa", antes: { activa: true }, despues: { activa: false },
        } });
    });

    it("RN-ADM-07 si la empresa retira la suya, no es una acción de admin", async () => {
        mocks.usuario.mockResolvedValue({ id: 30, rol: "EMPRESA", admin: null, empresa: { id: 7 }, estudiante: null });
        expect(await retirarPublicacionAction({ publicacionId: 40 })).toMatchObject({ success: true });
        expect(mocks.tx.bitacoraAdmin.create).not.toHaveBeenCalled();
    });

    it("RN-ADM-07 borrar la publicación de grupo de otra persona queda registrado; borrar la propia, no", async () => {
        mocks.usuario.mockResolvedValue(ADMIN);
        expect(await eliminarPublicacionGrupoAction(50)).toMatchObject({ success: true });
        expect(mocks.tx.bitacoraAdmin.create).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "ADMIN", adminId: 3, actorNombre: "Rosa Díaz", accion: "PUBLICACION_GRUPO_ELIMINADA", objetivoTipo: "PUBLICACION_GRUPO",
            objetivoId: 50, motivo: null, antes: { activo: true }, despues: { activo: false },
        } });

        mocks.tx.bitacoraAdmin.create.mockClear();
        mocks.usuario.mockResolvedValue({ id: 21, rol: "ESTUDIANTE", admin: null, empresa: null, estudiante: { id: 2 } });
        await eliminarPublicacionGrupoAction(50);
        expect(mocks.tx.bitacoraAdmin.create).not.toHaveBeenCalled();
    });
});
