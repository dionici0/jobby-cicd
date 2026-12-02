// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ iniciarIntencion: vi.fn(), push: vi.fn(), avisoPerfil: vi.fn<(props: { faltantes?: string[] }) => null>() }));

vi.mock("@/actions/intentPostulacion", () => ({ iniciarIntencionPostularAction: mocks.iniciarIntencion }));
vi.mock("./ModalPostulacion", () => ({ default: () => <div>Formulario de postulación</div> }));
vi.mock("./LoginModal", () => ({ default: () => <div>Inicio de sesión</div> }));
vi.mock("./ProfileWarningModal", () => ({ default: mocks.avisoPerfil }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));

import PostularButton from "./PostularButton";
import { AVISO_CANCELADA_CON_LA_CUENTA, AVISO_CANCELADA_FUERA_DE_GRACIA } from "@/lib/reglasPostulacion";

const props = { vacanteId: 3, vacanteTitulo: "Prácticas", empresaNombre: "Empresa", tieneCVPerfil: true, tipoContrato: "ESTADIA" as const };

describe("PostularButton", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("RN-VAC-04 si la vacante ya no recibe postulaciones, el botón está desactivado y no abre el formulario", () => {
        render(<PostularButton {...props} recibePostulaciones={false} autoAbrirModal />);
        const boton = screen.getByRole("button", { name: /ya no recibe postulaciones/i });
        expect(boton).toBeDisabled();
        fireEvent.click(boton);
        expect(screen.queryByText("Formulario de postulación")).not.toBeInTheDocument();
    });

    it("RN-VAC-04 sin sesión tampoco ofrece iniciar sesión para una vacante cerrada", () => {
        render(<PostularButton {...props} recibePostulaciones={false} isLoggedIn={false} />);
        expect(screen.queryByRole("button", { name: /iniciar sesión/i })).not.toBeInTheDocument();
        expect(mocks.iniciarIntencion).not.toHaveBeenCalled();
    });

    it("si ya postuló, sigue mostrando la solicitud enviada", () => {
        render(<PostularButton {...props} recibePostulaciones={false} estadoPostulacion="YA_POSTULADO" />);
        expect(screen.getByRole("button", { name: /solicitud enviada/i })).toBeDisabled();
    });

    it.each([
        ["CANCELADA_CON_LA_CUENTA", AVISO_CANCELADA_CON_LA_CUENTA],
        ["CANCELADA", AVISO_CANCELADA_FUERA_DE_GRACIA],
    ] as const)("HZ-66 una postulación %s dice «Postulación cancelada», no «enviada», y no abre el formulario", async (estado, aviso) => {
        render(<PostularButton {...props} estadoPostulacion={estado} autoAbrirModal />);
        await act(() => new Promise((resolver) => setTimeout(resolver, 0))); // deja correr la apertura automática
        const boton = screen.getByRole("button", { name: /postulación cancelada/i });
        expect(boton).toBeDisabled();
        expect(screen.getByText(aviso)).toBeInTheDocument();
        expect(screen.queryByText(/solicitud enviada/i)).not.toBeInTheDocument();
        fireEvent.click(boton);
        expect(screen.queryByText("Formulario de postulación")).not.toBeInTheDocument();
    });

    it("RN-POS-04 si la puede volver a enviar, la vacante abre el formulario solo, como al volver de completar el perfil", async () => {
        render(<PostularButton {...props} estadoPostulacion="PUEDE_POSTULAR" autoAbrirModal />);
        expect(await screen.findByText("Formulario de postulación")).toBeInTheDocument();
    });

    it("dentro de la fecha límite abre el formulario", () => {
        render(<PostularButton {...props} />);
        fireEvent.click(screen.getByRole("button", { name: /enviar mi postulación/i }));
        expect(screen.getByText("Formulario de postulación")).toBeInTheDocument();
    });

    it("RN-CTA-16 \"Regístrate aquí\" guarda la vacante igual que iniciar sesión y lleva al registro", async () => {
        mocks.iniciarIntencion.mockResolvedValue({ success: true, vacanteId: 3 });
        const vacante = "/perfil-publico-empresa/abc?vacante=xyz";
        render(<PostularButton {...props} isLoggedIn={false} redirectAlLogin={vacante} />);
        fireEvent.click(screen.getByRole("link", { name: /regístrate aquí/i }));
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(`/registro?redirect=${encodeURIComponent(vacante)}`));
        expect(mocks.iniciarIntencion).toHaveBeenCalledWith({ vacanteId: 3, redirect: vacante });
    });

    it("RN-POS-02 con el perfil incompleto, el aviso recibe solo lo que le falta", () => {
        mocks.avisoPerfil.mockReturnValue(null);
        render(<PostularButton {...props} esPerfilCompleto={false} faltantesPerfil={["Biografía", "CV"]} />);
        fireEvent.click(screen.getByRole("button", { name: /completa tu perfil para postularte/i }));
        expect(mocks.avisoPerfil.mock.calls[0][0]).toMatchObject({ vacanteId: 3, faltantes: ["Biografía", "CV"] });
    });
});
