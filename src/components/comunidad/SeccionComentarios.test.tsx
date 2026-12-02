// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/actions/comunidad/comentarios", () => ({
    crearComentarioAction: vi.fn(),
    eliminarComentarioAction: vi.fn(),
    obtenerComentariosPublicacionAction: vi.fn(),
    obtenerMasRespuestasHiloAction: vi.fn(),
}));
vi.mock("./ModalReportar", () => ({
    default: ({ tituloElemento }: { tituloElemento: string }) => <button type="button">Reportar {tituloElemento}</button>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import SeccionComentarios from "./SeccionComentarios";
import { crearComentarioAction, eliminarComentarioAction, obtenerComentariosPublicacionAction, obtenerMasRespuestasHiloAction } from "@/actions/comunidad/comentarios";
import { toast } from "sonner";

const autor = (nombre: string) => ({ noDisponible: false, estudiante: { nombre, apellidoPaterno: "Paz", carrera: { nombre: "TI" } }, empresa: null });
const comentario = (id: number, nombre: string, permisos: { esMio: boolean; puedeEliminar: boolean }, cambios: object = {}) => ({
    id, contenido: `Texto de ${nombre}`, createdAt: "2026-12-02T15:00:00.000Z", activo: true, parentId: null,
    autorPerfil: autor(nombre), ...permisos, ...cambios,
});

function mostrar(onComentarioEliminado?: (eliminados: number) => void) {
    const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={cliente}><SeccionComentarios publicacionId={77} onComentarioEliminado={onComentarioEliminado} /></QueryClientProvider>);
}

beforeEach(() => {
    vi.mocked(obtenerComentariosPublicacionAction).mockResolvedValue({
        comentarios: [{
            ...comentario(1, "Ana", { esMio: false, puedeEliminar: false }),
            respuestas: [comentario(2, "Luis", { esMio: true, puedeEliminar: true }, { parentId: 1 })],
            totalRespuestas: 1, respuestasRestantes: 0,
        }],
        siguienteCursor: null,
    } as never);
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("SeccionComentarios (HZ-136)", () => {
    it("solo ofrece borrar lo que el servidor deja borrar, y no ofrece reportar lo propio", async () => {
        mostrar();
        await screen.findByText("Texto de Ana");

        expect(screen.getAllByRole("button", { name: /^Eliminar/ })).toHaveLength(1);
        expect(screen.getByRole("button", { name: "Eliminar respuesta" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Eliminar comentario" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Reportar Comentario de Ana Paz" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Reportar Respuesta de Luis/ })).not.toBeInTheDocument();
    });

    it("borrar pide confirmar ahí mismo y quita solo la respuesta", async () => {
        vi.mocked(eliminarComentarioAction).mockResolvedValue({ success: true } as never);
        const confirmNativo = vi.spyOn(window, "confirm");
        mostrar();
        await screen.findByText("Texto de Luis");

        fireEvent.click(screen.getByRole("button", { name: "Eliminar respuesta" }));
        expect(eliminarComentarioAction).not.toHaveBeenCalled();
        fireEvent.click(within(screen.getByRole("group", { name: "¿Eliminar respuesta?" })).getByRole("button", { name: "Sí" }));

        await waitFor(() => expect(screen.queryByText("Texto de Luis")).not.toBeInTheDocument());
        expect(eliminarComentarioAction).toHaveBeenCalledWith({ comentarioId: 2 });
        expect(screen.getByText("Texto de Ana")).toBeInTheDocument();
        expect(confirmNativo).not.toHaveBeenCalled();
    });

    it("«No» cancela sin borrar, y un error se avisa con un toast, sin alert", async () => {
        vi.mocked(eliminarComentarioAction).mockResolvedValue({ success: false, error: "No tienes permiso." } as never);
        const alertNativo = vi.spyOn(window, "alert").mockImplementation(() => {});
        mostrar();
        await screen.findByText("Texto de Luis");

        fireEvent.click(screen.getByRole("button", { name: "Eliminar respuesta" }));
        fireEvent.click(screen.getByRole("button", { name: "No" }));
        expect(screen.queryByRole("group", { name: "¿Eliminar respuesta?" })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Eliminar respuesta" }));
        fireEvent.click(screen.getByRole("button", { name: "Sí" }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No tienes permiso."));
        expect(alertNativo).not.toHaveBeenCalled();
        expect(screen.getByText("Texto de Luis")).toBeInTheDocument();
    });
});

describe("SeccionComentarios: responder (HZ-137)", () => {
    it("la respuesta nueva aparece una sola vez", async () => {
        vi.mocked(crearComentarioAction).mockResolvedValue({
            success: true,
            comentario: comentario(3, "Ana", { esMio: true, puedeEliminar: true }, { parentId: 1, contenido: "Gracias por leer" }),
        } as never);
        mostrar();
        await screen.findByText("Texto de Ana");

        fireEvent.click(screen.getByRole("button", { name: "Responder" }));
        fireEvent.change(screen.getByPlaceholderText(/Responder a Ana/), { target: { value: "Gracias por leer" } });
        fireEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));

        await screen.findByText("Gracias por leer");
        expect(screen.getAllByText("Gracias por leer")).toHaveLength(1);
    });
});

describe("SeccionComentarios: contadores y «Ver más respuestas» (HZ-138)", () => {
    it("borrar una respuesta baja «N respuestas» y le dice a la tarjeta cuántos comentarios quitó el servidor", async () => {
        vi.mocked(eliminarComentarioAction).mockResolvedValue({ success: true, eliminados: 1 } as never);
        const alEliminar = vi.fn();
        mostrar(alEliminar);
        await screen.findByText("· 1 respuesta");

        fireEvent.click(screen.getByRole("button", { name: "Eliminar respuesta" }));
        fireEvent.click(screen.getByRole("button", { name: "Sí" }));

        await waitFor(() => expect(alEliminar).toHaveBeenCalledWith(1));
        expect(screen.queryByText("· 1 respuesta")).not.toBeInTheDocument();
    });

    it("«Ver más respuestas» pide las que siguen después de la última visible y no repite ninguna", async () => {
        vi.mocked(obtenerComentariosPublicacionAction).mockResolvedValue({
            comentarios: [{
                ...comentario(1, "Ana", { esMio: false, puedeEliminar: false }),
                respuestas: [
                    comentario(2, "Luis", { esMio: false, puedeEliminar: false }, { parentId: 1 }),
                    comentario(3, "Rosa", { esMio: false, puedeEliminar: false }, { parentId: 1 }),
                ],
                totalRespuestas: 3, respuestasRestantes: 1,
            }],
            siguienteCursor: null,
        } as never);
        vi.mocked(obtenerMasRespuestasHiloAction).mockResolvedValue({
            success: true, siguienteCursor: null,
            respuestas: [
                comentario(3, "Rosa", { esMio: false, puedeEliminar: false }, { parentId: 1 }),
                comentario(4, "Iván", { esMio: false, puedeEliminar: false }, { parentId: 1 }),
            ],
        } as never);
        mostrar();

        fireEvent.click(await screen.findByRole("button", { name: "Ver 1 respuesta más" }));

        await screen.findByText("Texto de Iván");
        expect(obtenerMasRespuestasHiloAction).toHaveBeenCalledWith(expect.objectContaining({ parentId: 1, cursor: 3 }));
        expect(screen.getAllByText("Texto de Rosa")).toHaveLength(1);
    });
});
