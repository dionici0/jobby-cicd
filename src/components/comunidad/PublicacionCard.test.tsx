// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/actions/comunidad/publicaciones", () => ({
    establecerReaccionAction: vi.fn(), retirarPublicacionAction: vi.fn(), compartirPublicacionAction: vi.fn(),
}));
vi.mock("./ModalReportar", () => ({ default: () => <button type="button">Reportar</button> }));
vi.mock("./SeccionComentarios", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import PublicacionCard from "./PublicacionCard";
import { retirarPublicacionAction } from "@/actions/comunidad/publicaciones";

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const base = {
    id: 1, contenido: "Hola comunidad", audiencia: "PUBLICA", createdAt: new Date("2026-11-19T15:00:00.000Z"),
    vacante: null, conteoLikes: 0, dioLike: false, esMio: false,
};
const autor = { id: 3, nombre: "Ana", apellidoPaterno: "Paz", foto_perfil_url: null, carrera: { nombre: "TI" } };
const empresa = (estatus_verificacion: string) => ({ id: 4, nombre_comercial: "Hotel Caribe", logo_url: null, estatus_verificacion });

describe("PublicacionCard", () => {
    it("RN-GEN-03 (HZ-76) el nombre del estudiante lleva a su perfil con el enlace firmado", () => {
        render(<PublicacionCard publicacion={{ ...base, autorEstudiante: { ...autor, enlacePerfil: "3-AbCdEfGhIjKlMnOpQrStUv" } }} />);

        expect(screen.getByRole("link", { name: "Ana Paz" })).toHaveAttribute("href", "/p/3-AbCdEfGhIjKlMnOpQrStUv");
    });

    it("RN-GEN-03 si el estudiante no compartió su perfil, su nombre no es un enlace", () => {
        render(<PublicacionCard publicacion={{ ...base, autorEstudiante: { ...autor, enlacePerfil: null } }} />);

        expect(screen.getByText("Ana Paz")).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Ana Paz" })).not.toBeInTheDocument();
    });

    it("RN-EMP-14 en solo lectura (vista previa) no se reporta ni se comparte", () => {
        const { rerender } = render(<PublicacionCard publicacion={{ ...base, empresa: empresa("PENDIENTE") }} />);
        expect(screen.getByRole("button", { name: /Compartir/ })).toBeInTheDocument();

        rerender(<PublicacionCard publicacion={{ ...base, empresa: empresa("PENDIENTE") }} soloLectura />);
        expect(screen.queryByRole("button", { name: /Compartir/ })).not.toBeInTheDocument();
    });

    it("RN-EMP-14 (HZ-46) «Validada» solo aparece si la empresa está aprobada, y ya no hay subtítulo «Empresa Validada»", () => {
        const { rerender } = render(<PublicacionCard publicacion={{ ...base, empresa: empresa("APROBADA") }} />);
        expect(screen.getByText("Validada")).toBeInTheDocument();

        rerender(<PublicacionCard publicacion={{ ...base, empresa: empresa("PENDIENTE") }} />);
        expect(screen.queryByText("Validada")).not.toBeInTheDocument();
        expect(screen.queryByText("Empresa Validada")).not.toBeInTheDocument();
    });
});

describe("PublicacionCard: retirar la propia (HZ-69)", () => {
    it("HZ-69 el botón pide confirmar en un diálogo de Joby y al confirmar retira la publicación", async () => {
        vi.mocked(retirarPublicacionAction).mockResolvedValue({ success: true, mensaje: "Publicación retirada correctamente." });
        const onRetirada = vi.fn();
        render(<PublicacionCard publicacion={{ ...base, esMio: true, autorEstudiante: { ...autor, enlacePerfil: null } }} onRetirada={onRetirada} />);

        fireEvent.click(screen.getByRole("button", { name: "Retirar publicación" }));
        expect(screen.getByRole("alertdialog", { name: "¿Retirar esta publicación?" })).toBeInTheDocument();
        expect(retirarPublicacionAction).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Retirar" }));
        await waitFor(() => expect(onRetirada).toHaveBeenCalledWith(1));
        expect(retirarPublicacionAction).toHaveBeenCalledWith({ publicacionId: 1 });
    });

    it("HZ-69 sin el diálogo confirmado no se retira, y en una publicación ajena no hay botón", () => {
        const { rerender } = render(<PublicacionCard publicacion={{ ...base, esMio: true, autorEstudiante: { ...autor, enlacePerfil: null } }} />);
        fireEvent.click(screen.getByRole("button", { name: "Retirar publicación" }));
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
        expect(retirarPublicacionAction).not.toHaveBeenCalled();

        rerender(<PublicacionCard publicacion={{ ...base, esMio: false, autorEstudiante: { ...autor, enlacePerfil: null } }} />);
        expect(screen.queryByRole("button", { name: "Retirar publicación" })).not.toBeInTheDocument();
    });

    it("HZ-69 la publicación propia se retira, no se reporta; la ajena se reporta", () => {
        const { rerender } = render(<PublicacionCard publicacion={{ ...base, esMio: true, autorEstudiante: { ...autor, enlacePerfil: null } }} />);
        expect(screen.queryByRole("button", { name: "Reportar" })).not.toBeInTheDocument();

        rerender(<PublicacionCard publicacion={{ ...base, esMio: false, autorEstudiante: { ...autor, enlacePerfil: null } }} />);
        expect(screen.getByRole("button", { name: "Reportar" })).toBeInTheDocument();
    });

    it("HZ-133 el logo de la empresa por su dirección (con ?v=) se muestra sin el optimizador de Next", () => {
        const logo = "/api/imagenes/empresa/ICQ/logo?v=1bb5e29cdd21";
        render(<PublicacionCard publicacion={{ ...base, empresa: { ...empresa("APROBADA"), logo_url: logo } }} />);
        expect(screen.getByRole("img", { name: "Hotel Caribe" })).toHaveAttribute("src", logo);
    });
});
