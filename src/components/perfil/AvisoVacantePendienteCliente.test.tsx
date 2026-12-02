// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { StrictMode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ consumir: vi.fn(), push: vi.fn(), toast: vi.fn() }));

vi.mock("@/actions/intentPostulacion", () => ({ consumirRegresoAVacanteAction: mocks.consumir }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.toast } }));

import AvisoVacantePendienteCliente, { AVISO_REGRESO_A_VACANTE } from "./AvisoVacantePendienteCliente";

const VACANTE = "/perfil-publico-empresa/abc?vacante=xyz";
const base = {
    titulo: "Prácticas de desarrollo", empresa: "Soluciones del Caribe", destino: VACANTE,
    faltantes: [] as string[], regresarAutomaticamente: true,
};

describe("aviso de la vacante guardada en el perfil (RN-CTA-16)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.consumir.mockResolvedValue({ regresar: true });
    });

    it("RN-CTA-16 nombra la vacante, dice qué falta y promete el regreso solo si Joby lo mandó a completar el perfil", () => {
        const { rerender } = render(<AvisoVacantePendienteCliente {...base} faltantes={["Foto de Perfil", "Currículum Vitae"]} listo={false} regresoPendiente />);
        expect(screen.getByText("Completa tu perfil para postularte a «Prácticas de desarrollo»")).toBeInTheDocument();
        expect(screen.getByText(/Te falta: Foto de Perfil, Currículum Vitae\./)).toBeInTheDocument();
        expect(screen.getByText(/te llevamos de regreso a la vacante/)).toBeInTheDocument();

        rerender(<AvisoVacantePendienteCliente {...base} faltantes={["Foto de Perfil"]} listo={false} regresoPendiente={false} />);
        expect(screen.queryByText(/te llevamos de regreso/)).not.toBeInTheDocument();
        // Entrar a su perfil no promete nada ni toca la cookie
        expect(mocks.consumir).not.toHaveBeenCalled();
    });

    it("RN-CTA-16 en cuanto el perfil tiene lo necesario, lo regresa a la vacante", async () => {
        const { rerender } = render(<AvisoVacantePendienteCliente {...base} listo={false} regresoPendiente />);
        expect(mocks.consumir).not.toHaveBeenCalled();
        rerender(<AvisoVacantePendienteCliente {...base} listo regresoPendiente />);
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(VACANTE));
        expect(mocks.toast).toHaveBeenCalledWith(AVISO_REGRESO_A_VACANTE, { id: "regreso-a-vacante" });
    });

    it("RN-CTA-16 en modo estricto de React (doble efecto) pide el regreso y navega una sola vez", async () => {
        render(<StrictMode><AvisoVacantePendienteCliente {...base} listo regresoPendiente /></StrictMode>);
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(VACANTE));
        expect(mocks.consumir).toHaveBeenCalledOnce();
        expect(mocks.push).toHaveBeenCalledOnce();
    });

    it("RN-CTA-16 si el servidor dice que la promesa ya se cumplió, no navega", async () => {
        mocks.consumir.mockResolvedValue({ regresar: false });
        render(<AvisoVacantePendienteCliente {...base} listo regresoPendiente />);
        await waitFor(() => expect(mocks.consumir).toHaveBeenCalled());
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it("RN-CTA-16 si el estudiante ya se fue a otra página cuando responde el servidor, no lo saca de ahí", async () => {
        let responder: (valor: { regresar: boolean }) => void = () => {};
        mocks.consumir.mockReturnValue(new Promise((resolver) => { responder = resolver; }));
        const { unmount } = render(<AvisoVacantePendienteCliente {...base} listo regresoPendiente />);
        unmount();
        responder({ regresar: true });
        await Promise.resolve();
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it("RN-CTA-16 si falla la llamada, lo vuelve a intentar al pintarse otra vez", async () => {
        mocks.consumir.mockRejectedValueOnce(new Error("sin red"));
        const { rerender } = render(<AvisoVacantePendienteCliente {...base} listo regresoPendiente />);
        await waitFor(() => expect(mocks.consumir).toHaveBeenCalledOnce());
        rerender(<AvisoVacantePendienteCliente {...base} destino={`${VACANTE}&otra=1`} listo regresoPendiente />);
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(`${VACANTE}&otra=1`));
    });

    it("RN-CTA-16 en los pasos de \"Completa tu Perfil\" no lo saca a mitad del paso: solo ofrece ir a la vacante", () => {
        render(<AvisoVacantePendienteCliente {...base} listo regresoPendiente regresarAutomaticamente={false} />);
        expect(screen.getByRole("link", { name: /ir a la vacante/i })).toHaveAttribute("href", VACANTE);
        expect(mocks.consumir).not.toHaveBeenCalled();
    });

    it("RN-CTA-16 si entró a su perfil por su cuenta con el perfil listo, no lo saca: le ofrece ir a la vacante", () => {
        render(<AvisoVacantePendienteCliente {...base} listo regresoPendiente={false} />);
        expect(screen.getByRole("link", { name: /ir a la vacante/i })).toHaveAttribute("href", VACANTE);
        expect(mocks.consumir).not.toHaveBeenCalled();
        expect(mocks.push).not.toHaveBeenCalled();
    });
});
