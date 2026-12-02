// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ usuario: vi.fn(), enCurso: vi.fn(), formulario: vi.fn() }));

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/empresas/cambioCorreo", () => ({ cambioCorreoEnCurso: mocks.enCurso, AVISO_CORREO_EN_REVISION: "Mientras tu solicitud está en revisión no puedes cambiar el correo." }));
vi.mock("next/navigation", () => ({ redirect: vi.fn((ruta: string): never => { throw new Error(ruta); }) }));
vi.mock("./CambioCorreoEmpresa", () => ({ default: mocks.formulario }));

import CuentaEmpresaPage from "./page";

const empresa = { nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: null, cargo_contacto: "Reclutadora" };

describe("CuentaEmpresaPage (RN-EMP-16)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.usuario.mockResolvedValue({ id: 7, correo: "rh@empresa.test", empresa });
        mocks.enCurso.mockResolvedValue(null);
        mocks.formulario.mockReturnValue(<div>Formulario</div>);
    });

    it("RN-EMP-16 muestra el correo y el responsable, y pasa el cambio en curso al formulario", async () => {
        mocks.enCurso.mockResolvedValue({ correoNuevo: "nuevo@empresa.test", expiraAt: new Date(), vencido: false, agotado: false });
        render(await CuentaEmpresaPage());
        expect(screen.getByText("rh@empresa.test")).toBeInTheDocument();
        expect(screen.getByText("Ana Pérez")).toBeInTheDocument();
        expect(mocks.usuario).toHaveBeenCalledWith({ rolesPermitidos: ["EMPRESA"], incluirDetalles: false });
        expect(mocks.enCurso).toHaveBeenCalledWith(7);
        expect(mocks.formulario.mock.calls[0][0]).toEqual({
            correoActual: "rh@empresa.test",
            contacto: { nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "", cargo: "Reclutadora" },
            enCurso: { correoNuevo: "nuevo@empresa.test", vencido: false, agotado: false },
        });
    });

    it("RN-EMP-13 en revisión no ofrece el cambio de correo y dice a quién pedírselo (PM, 2026-11-19)", async () => {
        mocks.usuario.mockResolvedValue({ id: 7, correo: "rh@empresa.test", empresa: { ...empresa, estatus_verificacion: "PENDIENTE" } });
        render(await CuentaEmpresaPage());
        expect(screen.getByText("Mientras tu solicitud está en revisión no puedes cambiar el correo.")).toBeInTheDocument();
        expect(mocks.formulario).not.toHaveBeenCalled();
    });

    it("sin una sesión de empresa verificada lleva al login", async () => {
        mocks.usuario.mockResolvedValue(null);
        await expect(CuentaEmpresaPage()).rejects.toThrow("/login?tipo=empresa");
        expect(mocks.enCurso).not.toHaveBeenCalled();
    });
});
