// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ guardar: vi.fn() }));
vi.mock("@/actions/perfil", () => ({ updateOpcionesCompartir: mocks.guardar }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import CompartirPerfil, { AVISO_SECCIONES_APAGADAS } from "./CompartirPerfil";

const ENLACE = "3-AbCdEfGhIjKlMnOpQrStUv";

function pintar(cambios: Partial<Parameters<typeof CompartirPerfil>[0]> = {}) {
    return render(
        <CompartirPerfil
            enlace={ENLACE}
            publicoInicial
            compartirExperienciaInicial
            compartirProyectosInicial
            compartirHabilidadesInicial
            compartirIdiomasInicial
            compartirEducacionInicial
            compartirCvInicial={false}
            {...cambios}
        />,
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.guardar.mockResolvedValue({ success: true });
});

describe("«Compartir mi Perfil» (RN-GEN-03)", () => {
    it("RN-GEN-03 (HZ-76) el enlace usa el id firmado, sin codificarlo de nuevo", async () => {
        pintar();
        await waitFor(() => expect(screen.getByText(`${window.location.origin}/p/${ENLACE}`)).toBeInTheDocument());
    });

    it("RN-GEN-03 DEC-093 con las secciones como vienen (apagadas) avisa que nada se muestra hasta activarlo", () => {
        pintar({
            compartirExperienciaInicial: false, compartirProyectosInicial: false, compartirHabilidadesInicial: false,
            compartirIdiomasInicial: false, compartirEducacionInicial: false,
        });

        expect(screen.getByText(AVISO_SECCIONES_APAGADAS)).toBeInTheDocument();
        for (const boton of screen.getAllByRole("button", { name: /^Alternar / })) {
            expect(boton).toHaveAttribute("aria-pressed", "false");
        }
    });

    it("RN-GEN-03 (DEC-059) ofrece «Mi CV en PDF» entre las secciones y lo guarda al activarlo", async () => {
        pintar();

        expect(screen.getByText("Mi CV en PDF")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Alternar Mi CV en PDF" }));

        await waitFor(() => expect(mocks.guardar).toHaveBeenCalledWith({ compartir_cv: true }));
    });

    it("RN-GEN-03 no promete un CV verificado y avisa que no muestra la matrícula", () => {
        pintar();

        expect(screen.queryByText(/CV verificado/)).not.toBeInTheDocument();
        expect(screen.getByText(/No muestra tu matrícula ni tus datos de contacto, salvo los que vengan en tu CV/)).toBeInTheDocument();
        expect(screen.getByText("Escanea para ver mi perfil")).toBeInTheDocument();
    });

    it("RN-GEN-03 al compartir el CV avisa que puede incluir su correo (HZ-103)", () => {
        const { rerender } = pintar();
        expect(screen.queryByRole("note")).not.toBeInTheDocument();

        rerender(
            <CompartirPerfil
                enlace={ENLACE} publicoInicial compartirExperienciaInicial compartirProyectosInicial compartirHabilidadesInicial
                compartirIdiomasInicial compartirEducacionInicial compartirCvInicial
            />,
        );
        expect(screen.getByRole("note")).toHaveTextContent("Tu CV puede incluir tu correo u otros datos de contacto");
    });

    it("RN-GEN-03 con el perfil privado no muestra secciones, enlace ni QR", () => {
        pintar({ publicoInicial: false });

        expect(screen.queryByText("Mi CV en PDF")).not.toBeInTheDocument();
        expect(screen.queryByText(/\/p\//)).not.toBeInTheDocument();
        expect(screen.getByText("Tu perfil está en modo privado")).toBeInTheDocument();
    });
});
