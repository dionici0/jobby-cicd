// @vitest-environment jsdom
// DEC-095: en la app se postula con el modal de la web. El modal va en un portal: dentro de la barra fija de la
// vacante (que tiene `backdrop-filter`) su `position: fixed` quedaría medido contra la barra y no contra la pantalla.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/components/ModalPostulacion", () => ({
    default: (props: { tipoContrato: string; tieneCVPerfil: boolean; onSuccess: () => void }) => (
        <div role="dialog" aria-label="Postularse a Vacante" data-contrato={props.tipoContrato} data-cv={String(props.tieneCVPerfil)}>
            <button type="button" onClick={props.onSuccess}>Enviar</button>
        </div>
    ),
}));

import { BotonPostularMovil } from "./BotonPostularMovil";

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("BotonPostularMovil (DEC-095)", () => {
    it("RN-POS-16 abre el modal de la web fuera de la barra, con el tipo de contrato y si tiene CV en el perfil", () => {
        render(
            <div data-testid="barra">
                <BotonPostularMovil vacanteId={7} vacanteTitulo="Barista" empresaNombre="Café" tipoContrato="ESTADIA" tieneCVPerfil />
            </div>,
        );
        expect(screen.queryByRole("dialog")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /Postularme ahora/ }));
        const modal = screen.getByRole("dialog", { name: "Postularse a Vacante" });
        expect(screen.getByTestId("barra").contains(modal)).toBe(false);
        expect(modal.parentElement).toBe(document.body);
        expect(modal.dataset).toMatchObject({ contrato: "ESTADIA", cv: "true" });
    });

    it("al enviar, va a la confirmación de la app", () => {
        render(<BotonPostularMovil vacanteId={7} vacanteTitulo="Barista" empresaNombre="Café" tipoContrato="MEDIO_TIEMPO" tieneCVPerfil={false} />);
        fireEvent.click(screen.getByRole("button", { name: /Postularme ahora/ }));
        fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
        expect(mocks.push).toHaveBeenCalledWith("/m/postulaciones/enviada");
    });
});
