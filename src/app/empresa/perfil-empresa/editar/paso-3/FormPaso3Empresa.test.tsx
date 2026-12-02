// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ guardar: vi.fn(), eliminarFoto: vi.fn(), push: vi.fn() }));

vi.mock("@/actions/perfilEmpresa", () => ({
    guardarPaso3Empresa: mocks.guardar,
    agregarFotoEmpresa: vi.fn(),
    eliminarFotoEmpresa: mocks.eliminarFoto,
    actualizarLogoEmpresa: vi.fn(),
    eliminarLogoEmpresa: vi.fn(),
    actualizarBannerEmpresa: vi.fn(),
    eliminarBannerEmpresa: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("sonner", () => ({ toast: { loading: vi.fn(), dismiss: vi.fn(), success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

import FormPaso3Empresa from "./FormPaso3Empresa";

const empresa = {
    nombre_comercial: "Empresa Uno", logo_url: "data:image/png;base64,bG9nbw==", banner_url: null,
    rfc: "EUN010101AAA", municipio: "Chetumal", razon_social: "Empresa Uno SA",
};
const valores = { descripcion: "Servicios profesionales", sitio_web: "", linkedin: "", facebook: "" };

describe("FormPaso3Empresa (RN-EMP-11)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.guardar.mockResolvedValue({ success: true });
    });

    it("RN-EMP-11 la aprobada no ve «Eliminar» en el logo ni la X de su única foto (DEC-017, DEC-070)", () => {
        render(<FormPaso3Empresa valoresIniciales={valores} empresa={empresa} fotosActuales={["https://f.test/1.png"]} perfilCompleto />);
        expect(screen.queryByRole("button", { name: "Eliminar logo" })).not.toBeInTheDocument();
        expect(screen.queryByTitle("Eliminar esta foto")).not.toBeInTheDocument();
        expect(screen.getByText("Siempre debe quedar al menos una foto: sube la nueva antes de quitar la última.")).toBeInTheDocument();
        expect(screen.getByText("(obligatoria)")).toBeInTheDocument();
    });

    it("RN-EMP-11 con dos fotos, la aprobada puede quitar cualquiera", () => {
        render(<FormPaso3Empresa valoresIniciales={valores} empresa={empresa} fotosActuales={["https://f.test/1.png", "https://f.test/2.png"]} perfilCompleto />);
        expect(screen.getAllByTitle("Eliminar esta foto")).toHaveLength(2);
    });

    it("RN-EMP-11 la aprobada no envía la descripción vacía", async () => {
        render(<FormPaso3Empresa valoresIniciales={valores} empresa={empresa} fotosActuales={["https://f.test/1.png"]} perfilCompleto />);
        fireEvent.change(screen.getByPlaceholderText(/Cuéntale a los candidatos/), { target: { value: "   " } });
        fireEvent.click(screen.getByRole("button", { name: /Finalizar y Ver Perfil/ }));
        expect(await screen.findByText("Tu empresa está verificada: la descripción no puede quedar vacía.")).toBeInTheDocument();
        expect(mocks.guardar).not.toHaveBeenCalled();
    });

    it("antes de aprobarse, la empresa puede quitar el logo y su única foto, y guardar sin descripción", async () => {
        render(<FormPaso3Empresa valoresIniciales={{ ...valores, descripcion: "" }} empresa={empresa} fotosActuales={["https://f.test/1.png"]} />);
        expect(screen.getByRole("button", { name: "Eliminar logo" })).toBeInTheDocument();
        expect(screen.getByTitle("Eliminar esta foto")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Finalizar y Ver Perfil/ }));
        await waitFor(() => expect(mocks.guardar).toHaveBeenCalledOnce());
    });
});
