// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const refrescar = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: refrescar }) }));
vi.mock("@/actions/comunidad/moderacion", () => ({ resolverReporteAction: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ModeracionCasosClient from "./ModeracionCasosClient";
import { resolverReporteAction } from "@/actions/comunidad/moderacion";
import { toast } from "sonner";
import type { CasoModeracion } from "@/lib/comunidad/casosModeracion";

const caso = (cambios: Partial<CasoModeracion> = {}): CasoModeracion => ({
    id: 13, tipoDestino: "COMENTARIO", tipo: "ACOSO", motivoExplicacion: "Me insultó", estatus: "PENDIENTE",
    createdAt: "2026-12-02T16:00:00.000Z",
    evidencia: { contenidoTexto: "Texto ofensivo", capturadoEnServidorAt: "2026-12-02T16:00:00.000Z" },
    eventos: [],
    autor: { nombre: "Hotel Caribe", tipo: "EMPRESA", fichaAdmin: "/admin/empresas/4", estado: "ACTIVA", otrosReportes: 2, otrosConMedida: 1 },
    medidas: ["DESCARTE", "OCULTAR_CONTENIDO", "ADVERTENCIA", "SUSPENDER_PERFIL"],
    ...cambios,
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("ModeracionCasosClient (DEC-096)", () => {
    it("muestra el caso en español, con el autor, su ficha y sus demás reportes", () => {
        render(<ModeracionCasosClient casos={[caso()]} casoInicialId={null} />);
        const detalle = screen.getByRole("region", { name: "Caso" });

        expect(within(detalle).getByRole("heading", { name: "Caso #13 · Acoso o amenazas" })).toBeInTheDocument();
        expect(within(detalle).getByText("Hotel Caribe")).toBeInTheDocument();
        expect(within(detalle).getByRole("link", { name: "Ver su ficha" })).toHaveAttribute("href", "/admin/empresas/4");
        expect(within(detalle).getByText("Otros reportes sobre este autor: 2 (1 con medida).")).toBeInTheDocument();
        expect(screen.queryByText(/RESTRINGIR|SUSPENDER_PERFIL|PENDIENTE/)).not.toBeInTheDocument();
    });

    it("solo ofrece las medidas que aplican y explica «Suspender» según el autor", () => {
        render(<ModeracionCasosClient casos={[caso({ medidas: ["DESCARTE", "ADVERTENCIA", "SUSPENDER_PERFIL"] })]} casoInicialId={null} />);

        expect(screen.getAllByRole("radio").map((r) => (r as HTMLInputElement).value)).toEqual(["DESCARTE", "ADVERTENCIA", "SUSPENDER_PERFIL"]);
        expect(screen.getByText(/Suspende a la empresa, como desde su ficha/)).toBeInTheDocument();
    });

    it("con la cuenta ya suspendida, «Suspender cuenta» explica que solo se registra la medida", () => {
        const yaSuspendida = caso({ autor: { ...caso().autor!, estado: "SUSPENDIDA" } });
        render(<ModeracionCasosClient casos={[yaSuspendida]} casoInicialId={null} />);

        expect(screen.getByRole("radio", { name: /Suspender cuenta/ })).toBeEnabled();
        expect(screen.getByText(/ya está suspendida o desactivada: se registra la medida sin volver a aplicarla/)).toBeInTheDocument();
    });

    it("el título del caso dice qué se reportó, con su género", () => {
        render(<ModeracionCasosClient casos={[caso({ tipoDestino: "PUBLICACION" })]} casoInicialId={null} />);
        expect(screen.getByText("Publicación reportada")).toBeInTheDocument();
    });

    it("aplicar una medida llama a la acción con el motivo y vuelve a pedir los datos", async () => {
        vi.mocked(resolverReporteAction).mockResolvedValue({ success: true, mensaje: "Listo: se le envió la advertencia al autor." });
        render(<ModeracionCasosClient casos={[caso()]} casoInicialId={null} />);

        const aplicar = screen.getByRole("button", { name: "Aplicar medida" });
        expect(aplicar).toBeDisabled();
        fireEvent.click(screen.getByRole("radio", { name: /Enviar advertencia/ }));
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Lenguaje ofensivo" } });
        fireEvent.click(aplicar);

        await waitFor(() => expect(refrescar).toHaveBeenCalled());
        expect(resolverReporteAction).toHaveBeenCalledWith({ reporteId: 13, accion: "ADVERTENCIA", motivo: "Lenguaje ofensivo" });
        expect(toast.success).toHaveBeenCalledWith("Listo: se le envió la advertencia al autor.");
    });

    it("si la acción falla, avisa el error y no recarga", async () => {
        vi.mocked(resolverReporteAction).mockResolvedValue({ error: "Este reporte ya se resolvió. Recarga la página para ver la decisión." });
        render(<ModeracionCasosClient casos={[caso()]} casoInicialId={null} />);

        fireEvent.click(screen.getByRole("radio", { name: /Descartar/ }));
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Sin infracción" } });
        fireEvent.click(screen.getByRole("button", { name: "Aplicar medida" }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("ya se resolvió")));
        expect(refrescar).not.toHaveBeenCalled();
    });

    it("el enlace de la campana (?reporte=) abre ese caso; uno resuelto muestra la decisión", () => {
        const resuelto = caso({
            id: 14, estatus: "RESUELTO_SANCIONADO",
            eventos: [{ id: 1, accion: "OCULTAR_CONTENIDO", motivoResolucion: "Ofensivo", createdAt: "2026-12-02T17:00:00.000Z", admin: "Rosa Díaz" }],
        });
        render(<ModeracionCasosClient casos={[caso(), resuelto]} casoInicialId={14} />);
        const detalle = screen.getByRole("region", { name: "Caso" });

        expect(within(detalle).getByRole("heading", { name: /Caso #14/ })).toBeInTheDocument();
        expect(within(detalle).getByText("Ocultar contenido")).toBeInTheDocument();
        expect(within(detalle).getByText("Por: Rosa Díaz")).toBeInTheDocument();
        expect(within(detalle).queryByRole("button", { name: "Aplicar medida" })).not.toBeInTheDocument();
    });
});
