// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    parametros: new URLSearchParams("tipo=empresa"),
    verificarCorreo: vi.fn(),
    registrarEmpresa: vi.fn(),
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
vi.mock("@/actions/registroEmpresa", () => ({ registrarEmpresa: mocks.registrarEmpresa }));

import RegistroPage from "./page";

const CLAVE = "registro_empresa_cache";
const CONTRASENA = "Segura123";

function escribir(id: string, valor: string) {
    fireEvent.change(document.getElementById(id)!, { target: { value: valor } });
}

async function llenarPaso1(correo: string) {
    render(<RegistroPage />);
    await screen.findByRole("heading", { name: "Registra tu empresa en Joby" });
    escribir("correo", correo);
    escribir("password", CONTRASENA);
    escribir("confirmPassword", CONTRASENA);
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
}

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mocks.verificarCorreo.mockResolvedValue({ disponible: true });
    mocks.registrarEmpresa.mockResolvedValue({ success: true, redirect: "/verificar-correo" });
});

describe("formulario de registro de empresa", () => {
    it("RN-CTA-02 RN-EMP-02 con negocio@gmail.com pasa al paso 2", async () => {
        await llenarPaso1("negocio@gmail.com");
        expect(await screen.findByRole("button", { name: "Finalizar y Crear Cuenta" })).toBeInTheDocument();
        // RN-CTA-06: el paso 1 manda la contraseña para reconocer al dueño de un registro pendiente
        expect(mocks.verificarCorreo).toHaveBeenCalledWith("negocio@gmail.com", CONTRASENA);
    });

    it("RN-NOT-07 el paso 2 ya no muestra el interruptor de alertas ni lo manda (DEC-057, KAN-43)", async () => {
        await llenarPaso1("negocio@gmail.com");
        await screen.findByRole("button", { name: "Finalizar y Crear Cuenta" });
        expect(screen.queryByText("Avisos sobre candidatos altamente calificados")).not.toBeInTheDocument();
        expect(document.querySelector('input[name="aceptaNotificacionesEmpleo"]')).toBeNull();
    });

    it("RN-CTA-07 con un correo sin @ no avanza", async () => {
        await llenarPaso1("negocio.gmail.com");
        expect(await screen.findByText("Correo inválido")).toBeInTheDocument();
        expect(mocks.verificarCorreo).not.toHaveBeenCalled();
        expect(screen.getByRole("button", { name: /Continuar/ })).toBeInTheDocument();
    });

    it("HZ-20 al terminar, el borrador en sessionStorage no tiene la contraseña", async () => {
        await llenarPaso1("negocio@gmail.com");
        await screen.findByRole("button", { name: "Finalizar y Crear Cuenta" });
        escribir("nombre_comercial", "Tacos Don Luis");
        escribir("nombre_contacto", "Luis");
        escribir("apellidoPaterno_empresa", "Can");
        escribir("cargo_contacto", "Dueño");
        fireEvent.click(document.getElementById("aceptaTerminosEmpresa")!);
        // HZ-100: un clic en los 600 ms tras llegar al último paso se toma como el segundo de un doble clic
        await new Promise((resolver) => setTimeout(resolver, 650));
        fireEvent.click(screen.getByRole("button", { name: "Finalizar y Crear Cuenta" }));

        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/verificar-correo"));
        expect(mocks.registrarEmpresa).toHaveBeenCalledWith(expect.objectContaining({ correo: "negocio@gmail.com", password: CONTRASENA }));
        const guardado = sessionStorage.getItem(CLAVE) ?? "";
        expect(JSON.parse(guardado)).toMatchObject({ correo: "negocio@gmail.com", nombre_comercial: "Tacos Don Luis" });
        expect(guardado).not.toContain(CONTRASENA);
        expect(guardado).not.toContain("password");
        expect(guardado).not.toContain("correoAnterior");
    });

    it("HZ-20 un borrador viejo con contraseña se limpia al cargar y la contraseña se vuelve a escribir", async () => {
        sessionStorage.setItem(CLAVE, JSON.stringify({
            correo: "negocio@gmail.com", password: CONTRASENA, confirmPassword: CONTRASENA,
            correoAnterior: "otra@empresa.com", nombre_comercial: "Tacos Don Luis",
        }));
        render(<RegistroPage />);
        await waitFor(() => expect(document.getElementById("correo")).toHaveValue("negocio@gmail.com"));
        expect(document.getElementById("password")).toHaveValue("");
        expect(document.getElementById("confirmPassword")).toHaveValue("");
        const guardado = sessionStorage.getItem(CLAVE) ?? "";
        expect(guardado).not.toContain(CONTRASENA);
        expect(guardado).not.toContain("otra@empresa.com");
        expect(document.querySelector('input[name="correoAnterior"]')).toBeNull();
    });
});
