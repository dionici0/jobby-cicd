// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ params: new URLSearchParams(), exito: vi.fn(), alerta: vi.fn(), info: vi.fn() }));

vi.mock("@/actions/auth", () => ({ loginAction: vi.fn(), reactivarCuentaAction: vi.fn() }));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
    useSearchParams: () => mocks.params,
}));
vi.mock("sonner", () => ({ toast: { success: mocks.exito, warning: mocks.alerta, info: mocks.info, error: vi.fn() } }));

import LoginClient from "./LoginClient";
import { AVISO_SESION_CERRADA } from "@/lib/auth/estadoCuenta";

describe("LoginClient: avisos al llegar (RN-EMP-16, RN-CTA-17)", () => {
    beforeEach(() => vi.clearAllMocks());

    it("RN-EMP-16 tras cambiar el correo explica que se entra con el enlace, sin el aviso genérico de sesión cerrada", () => {
        mocks.params = new URLSearchParams("tipo=empresa&aviso=correo-cambiado");
        render(<LoginClient avisoSesion={AVISO_SESION_CERRADA} />);
        expect(mocks.exito).toHaveBeenCalledWith(
            "Tu correo cambió. Para entrar, crea tu contraseña con el enlace que enviamos a tu correo nuevo.", expect.objectContaining({ id: "aviso_correo" }),
        );
        expect(mocks.alerta).not.toHaveBeenCalledWith(AVISO_SESION_CERRADA, expect.anything());
    });

    it("RN-EMP-16 si el enlace no salió, sugiere «¿Olvidaste tu contraseña?»", () => {
        mocks.params = new URLSearchParams("tipo=empresa&aviso=correo-cambiado-sin-enlace");
        render(<LoginClient avisoSesion={null} />);
        expect(mocks.alerta).toHaveBeenCalledWith(
            "Tu correo cambió, pero no pudimos enviar el enlace. Usa «¿Olvidaste tu contraseña?» con tu correo nuevo.", expect.anything(),
        );
    });

    it("RN-CTA-17 sin ese aviso, una sesión cortada se sigue explicando", () => {
        mocks.params = new URLSearchParams("tipo=empresa");
        render(<LoginClient avisoSesion={AVISO_SESION_CERRADA} />);
        expect(mocks.alerta).toHaveBeenCalledWith(AVISO_SESION_CERRADA, expect.objectContaining({ id: "aviso_sesion" }));
    });
});

describe("LoginClient: panel lateral (HZ-119, criterio de DEC-086)", () => {
    it.each(["estudiante", "empresa"])("HZ-119 para %s no promete convenios, validación ni vinculación que no se pueden comprobar", (tipo) => {
        mocks.params = new URLSearchParams({ tipo });
        const { container } = render(<LoginClient avisoSesion={null} />);

        for (const frase of ["Convenios Acreditados", "Validación Universitaria", "Vinculación Inmediata", "Sin Intermediarios", "vinculadas formalmente", "100%"]) {
            expect(container.textContent).not.toContain(frase);
        }
        mocks.params = new URLSearchParams();
    });
});

describe("LoginClient: «Regístrate» conserva la vacante (RN-CTA-16, HZ-134)", () => {
    it("HZ-134 quien llegó desde una vacante la conserva al ir a registrarse", () => {
        mocks.params = new URLSearchParams({ redirect: "/v/xyz" });
        render(<LoginClient avisoSesion={null} />);
        expect(screen.getByRole("link", { name: "Regístrate gratis aquí" })).toHaveAttribute("href", "/registro?redirect=%2Fv%2Fxyz");
    });
});
