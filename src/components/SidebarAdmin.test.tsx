// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));
vi.mock("@/actions/auth", () => ({ logoutAdminAction: vi.fn() }));

import SidebarAdmin from "./SidebarAdmin";

const admin = { nombre: "Rosa", apellido: "Díaz", esSuperAdmin: false };

afterEach(cleanup);

describe("SidebarAdmin: Moderación (DEC-096)", () => {
    it("con algo que moderar, «Moderación» aparece con los reportes pendientes", () => {
        render(<SidebarAdmin admin={admin} moderacion={{ pendientes: 3 }} />);

        const enlace = screen.getByRole("link", { name: /Moderación/ });
        expect(enlace).toHaveAttribute("href", "/admin/moderacion");
        expect(screen.getByLabelText("3 reportes pendientes")).toHaveTextContent("3");
    });

    it("sin reportes pendientes no muestra el contador", () => {
        render(<SidebarAdmin admin={admin} moderacion={{ pendientes: 0 }} />);

        expect(screen.getByRole("link", { name: "Moderación" })).toBeInTheDocument();
        expect(screen.queryByLabelText(/pendiente/)).not.toBeInTheDocument();
    });

    it("con la comunidad y los testimonios apagados no aparece", () => {
        render(<SidebarAdmin admin={admin} moderacion={null} />);

        expect(screen.queryByRole("link", { name: /Moderación/ })).not.toBeInTheDocument();
    });
});
