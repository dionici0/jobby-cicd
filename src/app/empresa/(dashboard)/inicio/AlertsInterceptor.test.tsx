// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ replace }),
    useSearchParams: () => new URLSearchParams("error=locked"),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

import AlertsInterceptor from "./AlertsInterceptor";
import { toast } from "sonner";

describe("AlertsInterceptor", () => {
    it("RN-EMP-11 explica el bloqueo por estado sin decir que se pidan cambios a la administración", () => {
        render(<AlertsInterceptor />);

        expect(toast.error).toHaveBeenCalledWith("Edición no disponible", {
            description: "Tu perfil no se puede editar en el estado actual de tu empresa. Si tienes dudas, comunícate con Vinculación de la UT Chetumal.",
        });
        expect(replace).toHaveBeenCalledWith("/empresa/inicio", { scroll: false });
    });
});
