import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ usuario: vi.fn(), update: vi.fn(), revalidar: vi.fn() }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/prisma", () => ({ prisma: { estudiante: { update: mocks.update } } }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));

import { updateOpcionesCompartir } from "./privacidad";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.usuario.mockResolvedValue({ id: 7, rol: "ESTUDIANTE", estudiante: { id: 3 } });
    mocks.update.mockResolvedValue({});
});

describe("updateOpcionesCompartir («Compartir mi Perfil»)", () => {
    it("RN-GEN-03 guarda «Compartir mi CV» del estudiante de la sesión", async () => {
        await expect(updateOpcionesCompartir({ compartir_cv: true })).resolves.toEqual({ success: true });
        expect(mocks.usuario).toHaveBeenCalledWith({ incluirDetalles: false, rolesPermitidos: ["ESTUDIANTE"] });
        expect(mocks.update).toHaveBeenCalledWith({ where: { id: 3 }, data: { compartir_cv: true } });
        expect(mocks.revalidar).toHaveBeenCalledWith("/perfil");
    });

    it("RN-GEN-03 guarda el perfil público y las secciones", async () => {
        await updateOpcionesCompartir({ perfil_publico: false, compartir_proyectos: true });
        expect(mocks.update).toHaveBeenCalledWith({ where: { id: 3 }, data: { perfil_publico: false, compartir_proyectos: true } });
    });

    it.each([
        ["un campo que no es un interruptor", { matricula: "OTRA" }],
        ["un interruptor junto con otro campo", { compartir_cv: true, cvArchivoId: 99 }],
        ["un valor que no es booleano", { perfil_publico: "true" }],
        ["un objeto vacío", {}],
    ])("RN-GEN-03 rechaza %s sin escribir nada", async (_caso, datos) => {
        await expect(updateOpcionesCompartir(datos as never)).rejects.toThrow("Opciones de privacidad inválidas");
        expect(mocks.update).not.toHaveBeenCalled();
    });

    it("RN-GEN-03 rechaza sin sesión de estudiante activo", async () => {
        mocks.usuario.mockResolvedValue(null);
        await expect(updateOpcionesCompartir({ compartir_cv: true })).rejects.toThrow("No autorizado");
        expect(mocks.update).not.toHaveBeenCalled();
    });
});
