import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ usuario: vi.fn(), perfil: vi.fn(), actualizar: vi.fn() }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("./helpers", () => ({ obtenerOCrearPerfilComunidad: mocks.perfil }));
vi.mock("@/lib/prisma", () => ({ prisma: { perfilComunidad: { update: mocks.actualizar } } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { actualizarConfiguracionComunidadAction } from "./perfil";

beforeEach(() => {
    vi.clearAllMocks();
    mocks.usuario.mockResolvedValue({ id: 40 });
    mocks.perfil.mockResolvedValue({ perfil: { id: 5 }, tipo: "ESTUDIANTE" });
    mocks.actualizar.mockResolvedValue({ id: 5 });
});

describe("actualizarConfiguracionComunidadAction (HZ-109)", () => {
    it("HZ-109 el interruptor de la app solo cambia «Permitir publicar»: la presentación y las propuestas quedan igual", async () => {
        expect(await actualizarConfiguracionComunidadAction({ presenciaSocialActiva: false })).toMatchObject({ success: true });

        const { data } = mocks.actualizar.mock.calls[0][0];
        expect(data).toEqual({ presenciaSocialActiva: false, permitirPropuestas: undefined, biografiaCorta: undefined });
    });

    it("HZ-109 Configuración de la web guarda todo lo que manda, y una presentación vacía queda sin presentación", async () => {
        await actualizarConfiguracionComunidadAction({ presenciaSocialActiva: true, permitirPropuestas: true, biografiaCorta: "   " });

        expect(mocks.actualizar).toHaveBeenCalledWith({
            where: { id: 5 }, data: { presenciaSocialActiva: true, permitirPropuestas: true, biografiaCorta: null },
        });
    });

    it("rechaza una presentación de más de 280 caracteres sin guardar nada", async () => {
        expect(await actualizarConfiguracionComunidadAction({ biografiaCorta: "x".repeat(281) })).toHaveProperty("error");
        expect(mocks.actualizar).not.toHaveBeenCalled();
    });
});
