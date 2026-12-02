// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("@/actions/comunidad/publicaciones", () => ({ obtenerMuroComunidadAction: vi.fn() }));
vi.mock("@/actions/comunidad/publicacionesEstudiante", () => ({ crearPublicacionEstudianteAction: vi.fn() }));
vi.mock("./PublicacionCard", () => ({
    default: ({ publicacion, onRetirada }: { publicacion: { id: number; contenido: string }; onRetirada: (id: number) => void }) => (
        <p>
            {publicacion.contenido}
            <button type="button" onClick={() => onRetirada(publicacion.id)}>Retirar {publicacion.id}</button>
        </p>
    ),
}));

import MuroClient from "./MuroClient";
import CrearPublicacionEstudianteModal from "./CrearPublicacionEstudianteModal";
import { CLAVE_MURO } from "./claveMuro";
import { obtenerMuroComunidadAction } from "@/actions/comunidad/publicaciones";
import { crearPublicacionEstudianteAction } from "@/actions/comunidad/publicacionesEstudiante";

const publicacion = (id: number, contenido: string) => ({
    id, contenido, audiencia: "COMUNIDAD_JOBY", createdAt: new Date("2026-11-29T15:00:00Z"), empresa: null,
    autorEstudiante: null, vacante: null, conteoLikes: 0, dioLike: false, esMio: false,
});

function conConsultas(cliente: QueryClient) {
    return function Envoltura({ children }: { children: ReactNode }) {
        return <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
    };
}
const nuevoCliente = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("MuroClient (HZ-129)", () => {
    it("HZ-129 muestra la primera página que trae la página del servidor, sin volver a pedirla", () => {
        render(<MuroClient publicacionesIniciales={[publicacion(1, "Primera")]} siguienteCursorInicial={null} />,
            { wrapper: conConsultas(nuevoCliente()) });

        expect(screen.getByText("Primera")).toBeInTheDocument();
        expect(obtenerMuroComunidadAction).not.toHaveBeenCalled();
    });

    it("HZ-129 al invalidarse (lo que hace el modal al publicar) vuelve a pedir el muro y muestra lo nuevo", async () => {
        const cliente = nuevoCliente();
        vi.mocked(obtenerMuroComunidadAction).mockResolvedValue({
            publicaciones: [publicacion(2, "Recién publicada"), publicacion(1, "Primera")], siguienteCursor: null,
        } as never);
        render(<MuroClient publicacionesIniciales={[publicacion(1, "Primera")]} siguienteCursorInicial={null} />,
            { wrapper: conConsultas(cliente) });

        await act(() => cliente.invalidateQueries({ queryKey: [CLAVE_MURO] }));

        expect(await screen.findByText("Recién publicada")).toBeInTheDocument();
        expect(obtenerMuroComunidadAction).toHaveBeenCalledWith({ filtro: "TODO", cursor: undefined, limite: 10 });
    });

    it("HZ-69 lo retirado se quita de todas las pestañas del muro, no solo de la abierta", async () => {
        const cliente = nuevoCliente();
        cliente.setQueryData([CLAVE_MURO, "EMPRESAS"], { pages: [{ publicaciones: [publicacion(1, "Primera")], siguienteCursor: null }], pageParams: [null] });
        render(<MuroClient publicacionesIniciales={[publicacion(1, "Primera")]} siguienteCursorInicial={null} />,
            { wrapper: conConsultas(cliente) });

        fireEvent.click(screen.getByRole("button", { name: "Retirar 1" }));

        const empresas = cliente.getQueryData<{ pages: { publicaciones: unknown[] }[] }>([CLAVE_MURO, "EMPRESAS"]);
        expect(empresas?.pages[0].publicaciones).toEqual([]);
        await waitFor(() => expect(screen.queryByText("Primera")).not.toBeInTheDocument());
    });

    it("si no carga, lo dice en la pantalla y deja reintentar", async () => {
        vi.mocked(obtenerMuroComunidadAction)
            .mockResolvedValueOnce({ error: "Ocurrió un error al cargar las publicaciones." } as never)
            .mockResolvedValueOnce({ publicaciones: [publicacion(5, "De una empresa")], siguienteCursor: null } as never);
        render(<MuroClient publicacionesIniciales={[]} siguienteCursorInicial={null} />, { wrapper: conConsultas(nuevoCliente()) });

        fireEvent.click(screen.getByRole("button", { name: "Empresas" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("No se pudieron cargar las publicaciones.");
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
        expect(await screen.findByText("De una empresa")).toBeInTheDocument();
        expect(obtenerMuroComunidadAction).toHaveBeenLastCalledWith({ filtro: "EMPRESAS", cursor: undefined, limite: 10 });
    });
});

describe("CrearPublicacionEstudianteModal (HZ-129)", () => {
    it("HZ-129 al publicar invalida el muro para que muestre la publicación nueva", async () => {
        const cliente = nuevoCliente();
        const invalidar = vi.spyOn(cliente, "invalidateQueries");
        vi.mocked(crearPublicacionEstudianteAction).mockResolvedValue({ success: true, publicacionId: 9, mensaje: "Listo" });
        render(<CrearPublicacionEstudianteModal />, { wrapper: conConsultas(cliente) });

        fireEvent.click(screen.getByRole("button", { name: /Compartir Proyecto/ }));
        fireEvent.change(screen.getByPlaceholderText(/Qué estás aprendiendo/), { target: { value: "Terminé mi primer proyecto en React" } });
        fireEvent.submit(screen.getByPlaceholderText(/Qué estás aprendiendo/).closest("form")!);

        await vi.waitFor(() => expect(invalidar).toHaveBeenCalledWith({ queryKey: [CLAVE_MURO] }));
    });
});
