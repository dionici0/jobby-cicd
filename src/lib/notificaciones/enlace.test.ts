// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { abrirEnlaceNotificacion, esRutaInterna } from "./enlace";

afterEach(() => { vi.unstubAllGlobals(); });

describe("abrirEnlaceNotificacion (RN-NOT-08, KAN-43)", () => {
    it("RN-NOT-08 las rutas de Joby van con el router", () => {
        const navegar = vi.fn();
        abrirEnlaceNotificacion("/empresa/inicio", navegar);
        expect(navegar).toHaveBeenCalledExactlyOnceWith("/empresa/inicio");
        expect(esRutaInterna("//otro-sitio.test")).toBe(false);
    });

    it("RN-NOT-08 un mailto: de una consulta de soporte se abre con el navegador, no con el router", () => {
        const assign = vi.fn();
        vi.stubGlobal("location", { ...window.location, assign });
        const navegar = vi.fn();
        abrirEnlaceNotificacion("mailto:ana@example.test", navegar);
        expect(assign).toHaveBeenCalledExactlyOnceWith("mailto:ana@example.test");
        expect(navegar).not.toHaveBeenCalled();
    });

    it("RN-NOT-08 ignora otros esquemas, enlaces a otro sitio y un aviso sin enlace (revisión de KAN-43)", () => {
        const assign = vi.fn();
        vi.stubGlobal("location", { ...window.location, origin: "http://localhost:3000", assign });
        const navegar = vi.fn();
        abrirEnlaceNotificacion("javascript:alert(1)", navegar);
        abrirEnlaceNotificacion(null, navegar);
        abrirEnlaceNotificacion("//otro-sitio.test/x", navegar);
        abrirEnlaceNotificacion("/\\otro-sitio.test/x", navegar);
        abrirEnlaceNotificacion("https://otro-sitio.test/login", navegar);
        expect(assign).not.toHaveBeenCalled();
        expect(navegar).not.toHaveBeenCalled();
    });

    it("RN-NOT-08 un enlace absoluto a Joby mismo se abre con el navegador", () => {
        const assign = vi.fn();
        vi.stubGlobal("location", { ...window.location, origin: "http://localhost:3000", assign });
        abrirEnlaceNotificacion("http://localhost:3000/empresa/vacantes", vi.fn());
        expect(assign).toHaveBeenCalledExactlyOnceWith("http://localhost:3000/empresa/vacantes");
    });
});
