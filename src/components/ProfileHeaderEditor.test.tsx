// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EstatusEmpresa } from "@prisma/client";
import { empresaEditable } from "@/lib/transicionesEmpresa";

vi.mock("@/actions/perfilEmpresa", () => ({
    actualizarLogoEmpresa: vi.fn(),
    eliminarLogoEmpresa: vi.fn(),
    actualizarBannerEmpresa: vi.fn(),
    eliminarBannerEmpresa: vi.fn(),
}));
vi.mock("sonner", () => ({
    toast: { loading: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

import ProfileHeaderEditor from "./ProfileHeaderEditor";
import AvatarEmpresa from "@/app/empresa/perfil-empresa/editar/paso-3/AvatarEmpresa";
import BannerUpload from "@/app/empresa/perfil-empresa/editar/paso-3/BannerUpload";
import { eliminarLogoEmpresa, eliminarBannerEmpresa } from "@/actions/perfilEmpresa";

const empresa = {
    id: 1,
    nombre_comercial: "Empresa de prueba",
    logo_url: "data:image/png;base64,bG9nbw==",
    banner_url: "data:image/png;base64,YmFubmVy",
};

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(eliminarLogoEmpresa).mockResolvedValue({ success: true });
    vi.mocked(eliminarBannerEmpresa).mockResolvedValue({ success: true });
});

describe("ProfileHeaderEditor", () => {
    it.each([
        [EstatusEmpresa.SIN_ENVIAR, "Perfil sin enviar", true],
        // RN-EMP-13 (DEC-016): en revisión no se edita
        [EstatusEmpresa.PENDIENTE, "En revisi\u00f3n", false],
        [EstatusEmpresa.REQUIERE_CAMBIOS, "Correcci\u00f3n requerida", true],
        [EstatusEmpresa.APROBADA, "Cuenta verificada", false],
        [EstatusEmpresa.RECHAZADA, "Solicitud rechazada", false],
        [EstatusEmpresa.SUSPENDIDA, "Cuenta suspendida", false],
    ])("muestra etiqueta y controles correctos para %s", (estatus, etiqueta, editable) => {
        const { container } = render(
            <ProfileHeaderEditor
                empresa={{ ...empresa, estatus_verificacion: estatus }}
                editable={empresaEditable(estatus)}
            />,
        );

        expect(screen.getByText(etiqueta)).toBeInTheDocument();
        expect(screen.getByRole("img", { name: "Logo de empresa" })).toHaveAttribute("src", empresa.logo_url);
        expect(screen.getByRole("img", { name: "Banner de empresa" })).toHaveAttribute("src", empresa.banner_url);
        expect(container.querySelectorAll('input[type="file"]')).toHaveLength(editable ? 2 : 0);
        expect(screen.queryAllByRole("button", { name: /Eliminar (logo|banner)/ })).toHaveLength(editable ? 2 : 0);
    });

    it("mantiene los placeholders sin controles en modo de solo lectura", () => {
        const { container } = render(
            <ProfileHeaderEditor
                empresa={{ ...empresa, logo_url: null, banner_url: null, estatus_verificacion: "SUSPENDIDA" }}
                editable={false}
            />,
        );

        expect(screen.getByText("E")).toBeInTheDocument();
        expect(screen.getByText("Cuenta suspendida")).toBeInTheDocument();
        expect(container.querySelectorAll("input, button")).toHaveLength(0);
    });

    it("conserva los controles editables por defecto usados por el wizard", () => {
        render(<><AvatarEmpresa logoActualUrl={empresa.logo_url} iniciales="E" /><BannerUpload bannerActualUrl={empresa.banner_url} /></>);

        expect(screen.getByLabelText("Cambiar logo")).toBeInTheDocument();
        expect(screen.getByLabelText("Cambiar banner")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Eliminar logo" })).toHaveAttribute("type", "button");
        expect(screen.getByRole("button", { name: "Eliminar banner" })).toHaveAttribute("type", "button");
    });

    it.each(["logo", "banner"])("permite eliminar %s sin enviar el formulario del wizard", async (medio) => {
        const user = userEvent.setup();
        const submit = vi.fn();
        render(
            <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
                <ProfileHeaderEditor empresa={{ ...empresa, estatus_verificacion: "PENDIENTE" }} editable />
            </form>,
        );
        await user.click(screen.getByRole("button", { name: `Eliminar ${medio}` }));
        await user.click(screen.getByRole("button", { name: "S\u00ed, eliminar" }));

        expect(medio === "logo" ? eliminarLogoEmpresa : eliminarBannerEmpresa).toHaveBeenCalledTimes(1);
        expect(medio === "logo" ? eliminarBannerEmpresa : eliminarLogoEmpresa).not.toHaveBeenCalled();
        expect(submit).not.toHaveBeenCalled();
    });

    it.each(["logo", "banner"])("retira el modal de %s al perder editabilidad sin despachar acciones", async (medio) => {
        const user = userEvent.setup();
        const { rerender } = render(
            <ProfileHeaderEditor empresa={{ ...empresa, estatus_verificacion: "PENDIENTE" }} editable />,
        );
        await user.click(screen.getByRole("button", { name: `Eliminar ${medio}` }));
        expect(screen.getByRole("button", { name: "S\u00ed, eliminar" })).toBeInTheDocument();

        rerender(<ProfileHeaderEditor empresa={{ ...empresa, estatus_verificacion: "APROBADA" }} editable={false} />);

        expect(screen.queryByRole("button", { name: "S\u00ed, eliminar" })).not.toBeInTheDocument();
        expect(eliminarLogoEmpresa).not.toHaveBeenCalled();
        expect(eliminarBannerEmpresa).not.toHaveBeenCalled();
    });
});
