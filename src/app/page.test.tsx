import { describe, expect, it, vi } from "vitest";

vi.mock("./page-components/LandingClient", () => ({ default: () => null }));
vi.mock("next/font/google", () => ({ Inter: () => ({ className: "inter" }) }));
vi.mock("@/components/ui/sonner", () => ({ Toaster: () => null }));
vi.mock("@/components/providers/QueryProvider", () => ({ default: () => null }));

import * as portada from "./page";
import * as raiz from "./layout";

describe("portada", () => {
    it("RN-VAC-03 la portada sí se indexa: ni ella ni el layout raíz piden noindex", () => {
        expect("metadata" in portada).toBe(false);
        expect(raiz.metadata.robots).toBeUndefined();
    });
});
