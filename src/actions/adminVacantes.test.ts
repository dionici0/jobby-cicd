import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), retirar: vi.fn(), revalidar: vi.fn(), log: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));
vi.mock("@/lib/logger", () => ({ logger: { error: mocks.log } }));
vi.mock("@/lib/vacanteRetiro", () => ({ retirarVacante: mocks.retirar }));

import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { retirarVacanteAction } from "./adminVacantes";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ userId: 7 });
    mocks.retirar.mockResolvedValue({ respondidas: 3 });
});

describe("retirarVacanteAction (RN-VAC-12, RN-ADM-06)", () => {
    it("sin sesión o con un id inválido no llama al retiro", async () => {
        mocks.session.mockResolvedValue(null);
        expect(await retirarVacanteAction(3, "Motivo")).toEqual({ error: "No autorizado." });
        mocks.session.mockResolvedValue({ userId: 7 });
        expect(await retirarVacanteAction(-1, "Motivo")).toEqual({ error: "Vacante no válida." });
        expect(mocks.retirar).not.toHaveBeenCalled();
    });

    it.each([
        [0, "Vacante retirada."],
        [1, "Vacante retirada. 1 candidato recibió «No seleccionada»."],
        [3, "Vacante retirada. 3 candidatos recibieron «No seleccionada»."],
    ])("RN-VAC-12 con %i candidatos respondidos dice «%s»", async (respondidas, mensaje) => {
        mocks.retirar.mockResolvedValue({ respondidas });
        expect(await retirarVacanteAction(3, "Oferta engañosa")).toEqual({ success: true, message: mensaje });
        expect(mocks.retirar).toHaveBeenCalledWith(7, 3, "Oferta engañosa");
    });

    it("RN-ADM-06 revalida el panel, las vacantes de la empresa, el catálogo y las postulaciones", async () => {
        await retirarVacanteAction(3, "Oferta engañosa");
        const rutas = mocks.revalidar.mock.calls.map(([ruta]) => ruta);
        expect(rutas).toEqual(expect.arrayContaining(["/admin", "/empresa/vacantes", "/vacantes", "/mis-postulaciones"]));
    });

    it("un error esperado se devuelve tal cual; uno inesperado se registra y da un mensaje genérico", async () => {
        mocks.retirar.mockRejectedValue(new ErrorProcesoSeleccion("Escribe el motivo del retiro."));
        expect(await retirarVacanteAction(3, "")).toEqual({ error: "Escribe el motivo del retiro." });
        expect(mocks.log).not.toHaveBeenCalled();

        mocks.retirar.mockRejectedValue(new Error("conexión perdida"));
        expect(await retirarVacanteAction(3, "Motivo")).toEqual({ error: "No se pudo retirar la vacante. Intenta de nuevo." });
        expect(mocks.log).toHaveBeenCalledOnce();
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });
});
