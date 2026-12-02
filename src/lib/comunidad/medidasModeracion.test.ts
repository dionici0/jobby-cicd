import { describe, expect, it } from "vitest";
import { descripcionMedida, ETIQUETA_MEDIDA, MEDIDAS_VIGENTES, medidasParaReporte } from "./medidasModeracion";

describe("medidasParaReporte (DEC-096)", () => {
    it.each([
        { destino: "PUBLICACION", autor: "ESTUDIANTE", medidas: ["DESCARTE", "OCULTAR_CONTENIDO", "ADVERTENCIA", "SUSPENDER_PERFIL"] },
        { destino: "COMENTARIO", autor: "EMPRESA", medidas: ["DESCARTE", "OCULTAR_CONTENIDO", "ADVERTENCIA", "SUSPENDER_PERFIL"] },
        { destino: "PERFIL_EMPRESA", autor: "EMPRESA", medidas: ["DESCARTE", "ADVERTENCIA", "SUSPENDER_PERFIL"] },
        { destino: "PERFIL_ESTUDIANTE", autor: "ESTUDIANTE", medidas: ["DESCARTE", "ADVERTENCIA", "SUSPENDER_PERFIL"] },
        { destino: "TESTIMONIO_EMPRESA", autor: "ESTUDIANTE", medidas: ["DESCARTE", "ADVERTENCIA", "SUSPENDER_PERFIL"] },
        { destino: "PUBLICACION", autor: null, medidas: ["DESCARTE", "OCULTAR_CONTENIDO"] },
        { destino: "PERFIL_EMPRESA", autor: null, medidas: ["DESCARTE"] },
    ] as const)("$destino con autor $autor → $medidas", ({ destino, autor, medidas }) => {
        expect(medidasParaReporte(destino, autor)).toEqual(medidas);
    });

    it("«Restringir publicaciones» ya no se ofrece, pero conserva su etiqueta para el historial", () => {
        expect(MEDIDAS_VIGENTES).not.toContain("RESTRINGIR_PUBLICACIONES");
        expect(ETIQUETA_MEDIDA.RESTRINGIR_PUBLICACIONES).toMatch(/ya no se usa/);
    });

    it("«Suspender cuenta» se explica según el autor: la empresa se suspende, al estudiante se le desactiva la cuenta", () => {
        expect(descripcionMedida("SUSPENDER_PERFIL", "EMPRESA")).toMatch(/Suspende a la empresa.*vacantes se pausan.*Solo un admin la levanta/);
        expect(descripcionMedida("SUSPENDER_PERFIL", "ESTUDIANTE")).toMatch(/Desactiva la cuenta del estudiante.*postulaciones en proceso se cancelan.*Solo un admin la reactiva/);
    });
});
