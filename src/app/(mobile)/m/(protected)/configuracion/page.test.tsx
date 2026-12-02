// RN-GEN-01, DEC-090: la configuración de la app no menciona el chat cuando está apagado.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn().mockResolvedValue({ id: 9, correo: "ana@utchetumal.edu.mx" }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/actions/comunidad/perfil", () => ({ obtenerMiPerfilComunidadAction: vi.fn().mockResolvedValue(null) }));
vi.mock("@/actions/auth", () => ({ logoutAction: vi.fn() }));
vi.mock("@/components/mobile/MobileHeader", () => ({ MobileHeader: () => null }));
vi.mock("@/components/mobile/ToggleComunidad", () => ({ ToggleComunidad: () => null }));
vi.mock("@/components/mobile/BotonCerrarSesion", () => ({ BotonCerrarSesion: () => null }));

import MobileConfiguracionPage from "./page";

const texto = async () => renderToStaticMarkup(await MobileConfiguracionPage()).replace(/<[^>]+>/g, "");

beforeEach(() => {
    vi.stubEnv("INTERRUPTOR_COMUNIDAD", undefined);
});
afterEach(() => {
    vi.unstubAllEnvs();
});

describe("/m/configuracion según el interruptor del chat (RN-GEN-01, DEC-090)", () => {
    it("DEC-090 con el chat apagado (por defecto) no lo menciona", async () => {
        vi.stubEnv("INTERRUPTOR_CHAT", undefined);
        const pagina = await texto();

        expect(pagina).not.toMatch(/chat|conversaciones/i);
        expect(pagina).toContain("Avisos en tu teléfono aunque la app esté cerrada.");
        expect(pagina).toContain("Reglas de uso de Joby.");
    });

    it("DEC-090 con el chat encendido conserva sus textos", async () => {
        vi.stubEnv("INTERRUPTOR_CHAT", "true");
        const pagina = await texto();

        expect(pagina).toContain("Recibe avisos cuando te escriban al chat.");
        expect(pagina).toContain("Incluye aviso de monitoreo de conversaciones.");
    });
});
