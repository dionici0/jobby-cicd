// @vitest-environment jsdom
// RN-GEN-01 (P-GEN-05, DEC-058; PM 2026-11-24): con el chat o la comunidad apagados, sus entradas no aparecen en la
// barra del estudiante, en la de la empresa ni en la de la app. DEC-090: lo mismo con «Acreditaciones» en la de la empresa.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/inicio", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/actions/perfilEmpresa", () => ({ enviarSolicitudVerificacion: vi.fn() }));
vi.mock("./ModalSalir", () => ({ ModalSalir: () => null }));

import Sidebar from "./Sidebar";
import SidebarEmpresa from "./SidebarEmpresa";
import { MobileBottomNav } from "./mobile/MobileBottomNav";

const APAGADOS = { chat: false, comunidad: false, acreditaciones: false };
const ENCENDIDOS = { chat: true, comunidad: true, acreditaciones: true };
const perfilEmpresa = {
    nombre_comercial: "Acme", nombre_contacto: "Rita López", cargo_contacto: "RH", ubicacion: null, progreso: 100,
    faltantes: [], faltantesAlerta: [], logoUrl: null, estatus: "APROBADA" as const,
};

afterEach(cleanup);

describe("barras de navegación con los interruptores (RN-GEN-01)", () => {
    it("estudiante: apagados no aparecen «Comunidad» ni «Mensajes»; encendidos, sí", () => {
        const { unmount } = render(<Sidebar funciones={APAGADOS} />);
        expect(screen.queryByText("Comunidad")).toBeNull();
        expect(screen.queryByText("Mensajes")).toBeNull();
        expect(screen.getByText("Mis Postulaciones")).toBeTruthy();
        unmount();

        render(<Sidebar funciones={ENCENDIDOS} />);
        expect(screen.getByText("Comunidad")).toBeTruthy();
        expect(screen.getByText("Mensajes")).toBeTruthy();
    });

    it("DEC-090 empresa: apagados no aparecen «Comunidad», «Mensajes» ni «Acreditaciones»; encendidos, sí", () => {
        const { unmount } = render(<SidebarEmpresa perfil={perfilEmpresa} funciones={APAGADOS} />);
        expect(screen.queryByText("Comunidad")).toBeNull();
        expect(screen.queryByText("Mensajes")).toBeNull();
        expect(screen.queryByText("Acreditaciones")).toBeNull();
        expect(screen.getByText("Mis Vacantes")).toBeTruthy();
        unmount();

        render(<SidebarEmpresa perfil={perfilEmpresa} funciones={ENCENDIDOS} />);
        expect(screen.getByText("Comunidad")).toBeTruthy();
        expect(screen.getByText("Mensajes")).toBeTruthy();
        expect(screen.getByText("Acreditaciones")).toBeTruthy();
    });

    it("DEC-095 app: apagados quedan «Vacantes», «Postulaciones», «Perfil» y «Config»; encendidos, las seis pestañas", () => {
        const { unmount } = render(<MobileBottomNav funciones={APAGADOS} />);
        expect(screen.getAllByRole("link").map((enlace) => enlace.textContent)).toEqual(["Vacantes", "Postulaciones", "Perfil", "Config"]);
        unmount();

        render(<MobileBottomNav funciones={ENCENDIDOS} />);
        expect(screen.getAllByRole("link").map((enlace) => enlace.getAttribute("aria-label"))).toEqual(["Vacantes", "Postulaciones", "Comunidad (beta)", "Chat", "Perfil", "Config"]);
    });

    it("DEC-096 la comunidad lleva la etiqueta «Beta» en la app y en los menús de estudiante y empresa", () => {
        const app = render(<MobileBottomNav funciones={ENCENDIDOS} />);
        expect(screen.getByRole("link", { name: "Comunidad (beta)" }).textContent).toContain("Beta");
        app.unmount();
        const estudiante = render(<Sidebar funciones={ENCENDIDOS} />);
        expect(screen.getByRole("link", { name: /Comunidad/ }).textContent).toContain("ComunidadBeta");
        estudiante.unmount();
        render(<SidebarEmpresa funciones={{ ...ENCENDIDOS, acreditaciones: false }} />);
        expect(screen.getByRole("link", { name: /Comunidad/ }).textContent).toContain("ComunidadBeta");
    });

    it("sin la prop, las tres barras quedan con todo apagado", () => {
        const { unmount } = render(<MobileBottomNav />);
        expect(screen.getAllByRole("link")).toHaveLength(4);
        unmount();
        const estudiante = render(<Sidebar />);
        expect(screen.queryByText("Comunidad")).toBeNull();
        expect(screen.queryByText("Mensajes")).toBeNull();
        estudiante.unmount();
        render(<SidebarEmpresa perfil={perfilEmpresa} />);
        expect(screen.queryByText("Comunidad")).toBeNull();
        expect(screen.queryByText("Mensajes")).toBeNull();
        expect(screen.queryByText("Acreditaciones")).toBeNull();
    });
});
