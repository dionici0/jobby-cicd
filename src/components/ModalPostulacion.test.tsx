// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ postular: vi.fn() }));
vi.mock("@/actions/postulaciones", () => ({ postularVacanteAction: mocks.postular }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import ModalPostulacion from "./ModalPostulacion";

const props = { vacanteId: 3, vacanteTitulo: "Estadía en soporte", empresaNombre: "Empresa", tieneCVPerfil: true, onClose: vi.fn(), onSuccess: vi.fn() };

describe("ModalPostulacion (HZ-101)", () => {
    beforeEach(() => mocks.postular.mockReset());

    // jsdom no calcula tamaños: se revisa que el panel tenga alto máximo y que el formulario se desplace. El
    // tamaño real se revisa en el navegador con una ventana baja y con el ancho de un celular.
    it("HZ-101 en una vacante de estadía, el panel no pasa del alto de la pantalla y el formulario se desplaza", () => {
        render(<ModalPostulacion {...props} tipoContrato="ESTADIA" />);

        const panel = screen.getByRole("dialog", { name: /postularse a vacante/i });
        expect(panel).toHaveClass("max-h-full", "flex", "flex-col");
        const formulario = screen.getByRole("button", { name: /confirmar y enviar postulación/i }).closest("form");
        expect(formulario).toHaveClass("min-h-0", "overflow-y-auto");
        expect(panel).toContainElement(formulario);
        expect(screen.getByText(/vacante de estadía profesional/i)).toBeInTheDocument();
    });

    it("HZ-101 al editar desde «Mis postulaciones» usa el mismo panel desplazable", () => {
        render(<ModalPostulacion {...props} tipoContrato="TIEMPO_COMPLETO" isEdit />);

        expect(screen.getByRole("dialog", { name: /editar postulación/i })).toHaveClass("max-h-full");
        expect(screen.getByRole("button", { name: /actualizar postulación/i }).closest("form")).toHaveClass("overflow-y-auto");
    });

    it("RN-POS-16 en una estadía manda al servidor la casilla de los trámites", async () => {
        mocks.postular.mockResolvedValue({ success: true, message: "Listo" });
        render(<ModalPostulacion {...props} tipoContrato="ESTADIA" />);
        fireEvent.click(screen.getByRole("checkbox", { name: /trámites de estadía/i }));
        fireEvent.click(screen.getByRole("button", { name: /confirmar y enviar postulación/i }));
        await waitFor(() => expect(mocks.postular).toHaveBeenCalled());
        expect((mocks.postular.mock.calls[0][0] as FormData).get("aceptaTramitesEstadia")).toBe("true");
    });

    it("RN-POS-16 en una vacante que no es de estadía no manda la casilla", async () => {
        mocks.postular.mockResolvedValue({ success: true, message: "Listo" });
        render(<ModalPostulacion {...props} tipoContrato="TIEMPO_COMPLETO" />);
        fireEvent.click(screen.getByRole("button", { name: /confirmar y enviar postulación/i }));
        await waitFor(() => expect(mocks.postular).toHaveBeenCalled());
        expect((mocks.postular.mock.calls[0][0] as FormData).get("aceptaTramitesEstadia")).toBeNull();
    });
});

describe("ModalPostulacion: datos de contacto (RN-POS-15)", () => {
    it("RN-POS-15 avisa que, si la empresa lo selecciona, verá su correo y su teléfono", () => {
        render(<ModalPostulacion {...props} tipoContrato="TIEMPO_COMPLETO" />);
        // HZ-103: no promete que el CV llegue sin datos de contacto
        expect(screen.getByText("Si la empresa te selecciona, verá tu correo y tu teléfono. Tu CV lo ve desde que te postulas, con los datos que incluya.")).toBeInTheDocument();
    });

    it("HZ-119 dice en español que se envía una copia fija, sin «Snapshoot»", () => {
        render(<ModalPostulacion {...props} tipoContrato="TIEMPO_COMPLETO" />);

        expect(screen.getByText("Se envía una copia del CV de tu perfil")).toBeInTheDocument();
        expect(screen.getByText("Copia fija de tu postulación")).toBeInTheDocument();
        expect(screen.queryByText(/Snapshoot/)).not.toBeInTheDocument();
    });
});

