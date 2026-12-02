// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/actions/comunidad/seguimientos", () => ({ establecerSeguimientoAction: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import BotonSeguirEmpresa from "./BotonSeguirEmpresa";
import { establecerSeguimientoAction } from "@/actions/comunidad/seguimientos";
import { toast } from "sonner";

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const props = { destinoPerfilId: 10, inicialSiguiendo: false, inicialConteoSeguidores: 4, nombreEmpresa: "Hotel Caribe" };

describe("BotonSeguirEmpresa (HZ-130)", () => {
    it("HZ-130 sin sesión solo muestra cuántos la siguen, sin un «Seguir» que el servidor rechazaría", () => {
        render(<BotonSeguirEmpresa {...props} puedeSeguir={false} />);

        expect(screen.getByText("4 seguidores")).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("HZ-130 al seguir dice dónde salen sus publicaciones y usa el conteo del servidor", async () => {
        vi.mocked(establecerSeguimientoAction).mockResolvedValue({ success: true, siguiendo: true, conteoSeguidores: 7 });
        render(<BotonSeguirEmpresa {...props} />);

        fireEvent.click(screen.getByRole("button", { name: /Seguir/ }));

        await waitFor(() => expect(toast.success).toHaveBeenCalledWith(
            "Ahora sigues a Hotel Caribe. Verás sus publicaciones en Comunidad, en «Siguiendo».",
        ));
        expect(screen.getByText("7 seguidores")).toBeInTheDocument();
        expect(vi.mocked(toast.success).mock.calls[0][0]).not.toMatch(/inicio/);
    });
});
