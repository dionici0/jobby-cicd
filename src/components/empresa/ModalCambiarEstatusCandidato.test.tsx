// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusPostulacion } from "@prisma/client";

vi.mock("@/actions/postulaciones", () => ({ cambiarEstatusPostulacionAction: vi.fn() }));
vi.mock("@/hooks/useScrollLock", () => ({ useScrollLock: () => {} }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ModalCambiarEstatusCandidato from "./ModalCambiarEstatusCandidato";

const base = {
    postulacionId: 10,
    nombreCandidato: "Candidato",
    versionActual: 7,
    onClose: () => {},
    onSuccess: () => {},
};

beforeEach(() => vi.resetAllMocks());

describe("ModalCambiarEstatusCandidato", () => {
    it("ofrece las tres decisiones desde ENVIADA con revision por defecto", () => {
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.ENVIADA} />);
        expect(screen.getByRole("button", { name: "En Revisión" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Seleccionar" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
    });

    it("muestra solo seleccion y rechazo desde EN_REVISION", () => {
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.EN_REVISION} />);
        expect(screen.queryByRole("button", { name: "En Revisión" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Seleccionar" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
    });

    it("RN-POS-06 sin permiso de seleccionar (empresa en correcciones) no ofrece «Seleccionar» y dice por qué (DEC-019)", () => {
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.ENVIADA} puedeSeleccionar={false} />);
        expect(screen.getByRole("button", { name: "En Revisión" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Seleccionar" })).not.toBeInTheDocument();
        expect(screen.getByText(/no puedes seleccionar candidatos; podrás hacerlo cuando la escuela apruebe tu cuenta/)).toBeInTheDocument();
    });

    it("no muestra VISTA ni retrocesos como opcion", () => {
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.VISTA} />);
        const botones = screen.getAllByRole("button").map((boton) => boton.textContent);
        expect(botones.join(" ")).not.toContain("Vista");
    });

    it("envia la decision elegida con la version vigente", async () => {
        const { cambiarEstatusPostulacionAction } = await import("@/actions/postulaciones");
        const { toast } = await import("sonner");
        vi.mocked(cambiarEstatusPostulacionAction).mockResolvedValue({ success: true, message: "Listo" });
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.VISTA} />);
        fireEvent.click(screen.getByRole("button", { name: "Rechazar" }));
        fireEvent.click(screen.getByRole("button", { name: "Confirmar Decisión" }));
        await waitFor(() =>
            expect(cambiarEstatusPostulacionAction).toHaveBeenCalledWith({
                postulacionId: 10,
                nuevoEstatus: EstatusPostulacion.RECHAZADA,
                mensajePublico: undefined,
                notaInterna: undefined,
                versionEsperada: 7,
            }),
        );
        expect(vi.mocked(toast.success)).toHaveBeenCalledWith("Listo");
    });

    it("RN-POS-11 al seleccionar el mensaje es obligatorio y aparece el aviso de seguir fuera de Joby", () => {
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.ENVIADA} />);
        fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }));
        expect(screen.getByText("(obligatorio)")).toBeInTheDocument();
        expect(screen.getByLabelText(/Mensaje para el Estudiante/)).toBeRequired();
        expect(screen.getByRole("note")).toHaveTextContent("Selecciona a quien quieras contactar para seguir el proceso fuera de Joby. Es definitivo.");
    });

    it.each([
        ["En Revisión", "La empresa está revisando tu postulación"],
        ["Rechazar", "Gracias por tu interés. En esta ocasión la empresa decidió continuar con otros candidatos"],
    ])("RN-POS-11 en «%s» el mensaje es opcional y dice qué envía Joby si no se escribe", (opcion, predeterminado) => {
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.ENVIADA} />);
        fireEvent.click(screen.getByRole("button", { name: opcion }));
        expect(screen.getByText("(opcional)")).toBeInTheDocument();
        expect(screen.getByLabelText(/Mensaje para el Estudiante/)).not.toBeRequired();
        expect(screen.getByText(`Si no escribes nada, Joby le enviará: «${predeterminado}».`)).toBeInTheDocument();
    });

    it.each([
        ["En Revisión", "(Visible en su portal)"],
        ["Seleccionar", "(Visible en su portal y por correo)"],
        ["Rechazar", "(Visible en su portal y por correo)"],
    ])("RN-NOT-03 en «%s» dice si el mensaje también le llega por correo (KAN-43)", (opcion, texto) => {
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.ENVIADA} />);
        fireEvent.click(screen.getByRole("button", { name: opcion }));
        expect(screen.getByText(texto)).toBeInTheDocument();
    });

    it("HZ-54 el estatus actual se muestra con su etiqueta, no con el nombre interno", () => {
        render(<ModalCambiarEstatusCandidato {...base} estatusActual={EstatusPostulacion.EN_REVISION} />);
        expect(screen.getByText("En Revisión", { selector: "span" })).toBeInTheDocument();
        expect(screen.queryByText("EN_REVISION")).not.toBeInTheDocument();
    });
});
