// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ irAlLogin: vi.fn() }));
vi.mock("@/lib/auth/irAlLogin", () => ({ irAlLogin: mocks.irAlLogin }));

import VigiaSesion from "./VigiaSesion";

function responder(status: number) {
    return vi.fn(async () => new Response(JSON.stringify({ ok: status === 200, revision: "1" }), { status }));
}

beforeEach(() => {
    vi.useFakeTimers();
    mocks.irAlLogin.mockReset();
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("VigiaSesion (RN-CTA-10)", () => {
    it("RN-CTA-10 con la sesión cortada, el panel abierto va al login", async () => {
        const fetch = responder(403);
        vi.stubGlobal("fetch", fetch);
        render(<VigiaSesion rutaLogin="/login?tipo=empresa" />);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(fetch).toHaveBeenCalledWith("/api/notificaciones/version", { cache: "no-store" });
        expect(mocks.irAlLogin).toHaveBeenCalledWith("/login?tipo=empresa");
    });

    it("con la sesión vigente, se queda y vuelve a revisar al minuto", async () => {
        const fetch = responder(200);
        vi.stubGlobal("fetch", fetch);
        render(<VigiaSesion rutaLogin="/login?tipo=empresa" />);
        await vi.advanceTimersByTimeAsync(120_000);
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(mocks.irAlLogin).not.toHaveBeenCalled();
    });

    it("un error de red no saca a nadie del panel", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("sin red"); }));
        render(<VigiaSesion rutaLogin="/login?tipo=empresa" />);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(mocks.irAlLogin).not.toHaveBeenCalled();
    });

    it("no consulta mientras la pestaña está oculta", async () => {
        const fetch = responder(403);
        vi.stubGlobal("fetch", fetch);
        const oculto = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
        render(<VigiaSesion rutaLogin="/login?tipo=empresa" />);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(fetch).not.toHaveBeenCalled();
        oculto.mockRestore();
    });
});
