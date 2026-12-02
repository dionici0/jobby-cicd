import { describe, expect, it } from "vitest";
import { elegirAccesoPerfilPublico } from "./accesoPerfilPublico";

describe("elegirAccesoPerfilPublico (HZ-127)", () => {
    it("HZ-127 sin sesión lleva al catálogo público, no a /inicio (que manda al login)", () => {
        expect(elegirAccesoPerfilPublico({ conSesion: false, esEstudiante: false, panel: "/inicio" }))
            .toEqual({ tipo: "explorar", titulo: "Explorar vacantes", texto: "Ver todas las vacantes", href: "/vacantes" });
    });

    it("HZ-127 el estudiante tiene un solo botón a su búsqueda", () => {
        expect(elegirAccesoPerfilPublico({ conSesion: true, esEstudiante: true, panel: "/inicio" }))
            .toEqual({ tipo: "explorar", titulo: "Explorar vacantes", texto: "Ver todas las vacantes", href: "/inicio" });
    });

    it("HZ-127 la empresa y el admin van a su panel", () => {
        expect(elegirAccesoPerfilPublico({ conSesion: true, esEstudiante: false, panel: "/empresa/inicio" }))
            .toEqual({ tipo: "panel", titulo: "Mi panel", texto: "Ir a mi panel", href: "/empresa/inicio" });
    });
});
