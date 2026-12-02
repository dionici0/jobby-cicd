// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const { notFoundMock } = vi.hoisted(() => ({
    notFoundMock: vi.fn(() => {
        throw new Error("NEXT_NOT_FOUND");
    }),
}));

vi.mock("next/navigation", () => ({ notFound: notFoundMock }));
vi.mock("@/actions/smartwatch", () => ({ vincularRelojAction: vi.fn() }));

import VincularRelojPage from "./page";
import VincularRelojForm from "./VincularRelojForm";

describe("página /reloj con su interruptor", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        notFoundMock.mockClear();
    });

    it("RN-GEN-01 con el reloj apagado /reloj responde no encontrado", () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", "false");

        expect(() => VincularRelojPage()).toThrow("NEXT_NOT_FOUND");
        expect(notFoundMock).toHaveBeenCalledTimes(1);
    });

    it("RN-GEN-01 con el reloj encendido /reloj muestra el formulario de vinculación", () => {
        vi.stubEnv("INTERRUPTOR_RELOJ", undefined);

        const pagina = VincularRelojPage();

        expect(pagina.type).toBe(VincularRelojForm);
        expect(notFoundMock).not.toHaveBeenCalled();
    });
});
