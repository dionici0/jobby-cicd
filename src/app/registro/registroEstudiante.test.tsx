// @vitest-environment jsdom
// RN-CTA-20 (DEC-082): en el paso 2 del registro de estudiante, la matrícula se escribe dos veces.
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    parametros: new URLSearchParams(""),
    verificarCorreo: vi.fn(),
    registrarEstudiante: vi.fn(),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: mocks.push }),
    useSearchParams: () => mocks.parametros,
}));
vi.mock("@/actions/registro", () => ({
    verificarCorreoDisponibleRegistro: mocks.verificarCorreo,
    registrarEstudiante: mocks.registrarEstudiante,
}));
vi.mock("@/actions/registroEmpresa", () => ({ registrarEmpresa: vi.fn() }));

import RegistroPage from "./page";
import { MENSAJE_MATRICULAS_DISTINTAS } from "@/lib/registro/esquemas";

function escribir(id: string, valor: string) {
    fireEvent.change(document.getElementById(id)!, { target: { value: valor } });
}

async function llegarAlPaso2() {
    render(<RegistroPage />);
    await screen.findByRole("heading", { name: "Crea tu perfil universitario en Joby" });
    escribir("correo", "ana@utchetumal.edu.mx");
    escribir("password", "Segura123");
    escribir("confirmPassword", "Segura123");
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    await waitFor(() => expect(document.getElementById("matriculaConfirmacion")!.closest(".hidden")).toBeNull());
    escribir("nombre", "Ana");
    escribir("apellidoPaterno", "Pérez");
    escribir("matricula", "2300012345");
}

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mocks.verificarCorreo.mockResolvedValue({ disponible: true });
    mocks.registrarEstudiante.mockResolvedValue({ success: true, redirect: "/verificar-correo" });
});

describe("registro de estudiante, paso 2 (RN-CTA-20)", () => {
    it("RN-CTA-20 con una confirmación distinta no avanza y dice que no coinciden", async () => {
        await llegarAlPaso2();
        escribir("matriculaConfirmacion", "2300012399");
        fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));

        expect(await screen.findByText(MENSAJE_MATRICULAS_DISTINTAS)).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Finalizar y Crear Cuenta" })).not.toBeInTheDocument();
        expect(mocks.registrarEstudiante).not.toHaveBeenCalled();
    });

    it("RN-CTA-20 la confirmación no acepta pegar ni soltar texto arrastrado", async () => {
        await llegarAlPaso2();
        const confirmacion = document.getElementById("matriculaConfirmacion")!;
        const pegar = new Event("paste", { bubbles: true, cancelable: true });
        const soltar = new Event("drop", { bubbles: true, cancelable: true });
        confirmacion.dispatchEvent(pegar);
        confirmacion.dispatchEvent(soltar);
        expect(pegar.defaultPrevented).toBe(true);
        expect(soltar.defaultPrevented).toBe(true);
    });

    it("HZ-100 al pasar al paso 3, el «Continuar» del clic deja la página y no se vuelve el botón de enviar", async () => {
        // En el navegador el paso cambia durante el mismo clic; si el botón fuera el mismo elemento, ya de
        // enviar, ese clic crearía la cuenta sin mostrar el paso 3. jsdom no reproduce ese orden, así que se
        // comprueba que son elementos distintos.
        await llegarAlPaso2();
        escribir("matriculaConfirmacion", "2300012345");
        const continuar = screen.getByRole("button", { name: /Continuar/ });
        fireEvent.click(continuar);

        const finalizar = await screen.findByRole("button", { name: "Finalizar y Crear Cuenta" });
        expect(finalizar).not.toBe(continuar);
        expect(continuar.isConnected).toBe(false);
        expect(continuar).toHaveAttribute("type", "button");
        expect(mocks.registrarEstudiante).not.toHaveBeenCalled();
    });

    it("HZ-100 con el paso 3 ya lleno, un doble clic en «Continuar» no crea la cuenta y el foco va al paso 3", async () => {
        await llegarAlPaso2();
        escribir("matriculaConfirmacion", "2300012345");
        fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
        await screen.findByRole("button", { name: "Finalizar y Crear Cuenta" });
        escribir("carreraId", "8");
        escribir("periodo_academico", "5");
        fireEvent.click(document.getElementById("aceptaTerminosEstudiante")!);
        fireEvent.click(screen.getByRole("button", { name: /Atrás/ }));

        fireEvent.click(await screen.findByRole("button", { name: /Continuar/ }));
        const finalizar = await screen.findByRole("button", { name: "Finalizar y Crear Cuenta" });
        await waitFor(() => expect(finalizar).toBeEnabled());
        fireEvent.click(finalizar); // el segundo clic del doble clic cae sobre «Finalizar»

        await new Promise((resolver) => setTimeout(resolver, 50));
        expect(mocks.registrarEstudiante).not.toHaveBeenCalled();
        expect(document.activeElement).toHaveTextContent("Perfil Académico y Privacidad");

        // Un clic hecho a propósito, ya con el paso 3 a la vista, sí crea la cuenta
        await new Promise((resolver) => setTimeout(resolver, 650));
        fireEvent.click(finalizar);
        await waitFor(() => expect(mocks.registrarEstudiante).toHaveBeenCalledTimes(1));
    });

    it("RN-CTA-20 con la misma matrícula avanza al paso 3", async () => {
        await llegarAlPaso2();
        escribir("matriculaConfirmacion", "2300012345");
        fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
        expect(await screen.findByRole("button", { name: "Finalizar y Crear Cuenta" })).toBeInTheDocument();
        expect(screen.queryByText(MENSAJE_MATRICULAS_DISTINTAS)).not.toBeInTheDocument();
        // RN-NOT-07 (DEC-057, KAN-43): sin interruptor de alertas
        expect(screen.queryByText("Alertas inteligentes de vacantes afines")).not.toBeInTheDocument();
        expect(document.querySelector('input[name="aceptaNotificacionesEmpleo"]')).toBeNull();
    });
});

describe("«Iniciar sesión» desde el registro (RN-CTA-16, HZ-134)", () => {
    it("HZ-134 quien llegó desde una vacante conserva el regreso a ella al preferir entrar", async () => {
        mocks.parametros = new URLSearchParams({ redirect: "/v/xyz" });
        render(<RegistroPage />);
        expect(await screen.findByRole("link", { name: "Iniciar sesión" })).toHaveAttribute("href", "/login?redirect=%2Fv%2Fxyz");
    });

    it("HZ-134 sin vacante lleva al login sin nada más", async () => {
        mocks.parametros = new URLSearchParams("");
        render(<RegistroPage />);
        expect(await screen.findByRole("link", { name: "Iniciar sesión" })).toHaveAttribute("href", "/login");
    });
});
