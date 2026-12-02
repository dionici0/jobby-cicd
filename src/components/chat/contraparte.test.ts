import { describe, expect, it } from "vitest";
import { contraparteDisponible, nombreDeContraparte, subtituloDeContraparte } from "./contraparte";
import { ESTUDIANTE_DADO_DE_BAJA, USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

const oculta = { disponible: false, estudiante: null, empresa: null };
const empresa = { disponible: true, estudiante: null, empresa: { nombre_comercial: "Acme", municipio: "Bacalar" } };
const estudiante = {
    disponible: true, empresa: null,
    estudiante: { nombre: "Ana", apellidoPaterno: "Pérez", carrera: { nombre: "TI" } },
};

describe("contraparte del chat", () => {
    it("RN-GEN-05 una contraparte oculta se muestra como Usuario no disponible y no se le puede responder", () => {
        expect(contraparteDisponible(oculta)).toBe(false);
        expect(nombreDeContraparte(oculta, "Chat")).toBe(USUARIO_NO_DISPONIBLE);
        expect(subtituloDeContraparte(oculta, "Desarrollador")).toBe("Vacante: Desarrollador");
        expect(subtituloDeContraparte(oculta)).toBe("");
    });

    it("RN-CTA-19 si la cuenta del estudiante se borró, la conversación se muestra como Estudiante dado de baja", () => {
        const borrada = { disponible: false, dadoDeBaja: true, estudiante: null, empresa: null };
        expect(contraparteDisponible(borrada)).toBe(false);
        expect(nombreDeContraparte(borrada, "Chat")).toBe(ESTUDIANTE_DADO_DE_BAJA);
    });

    it("una contraparte visible se muestra con su nombre", () => {
        expect(contraparteDisponible(empresa)).toBe(true);
        expect(nombreDeContraparte(empresa, "Chat")).toBe("Acme");
        expect(subtituloDeContraparte(empresa)).toBe("Bacalar");
        expect(nombreDeContraparte(estudiante, "Chat")).toBe("Ana Pérez");
        expect(subtituloDeContraparte(estudiante, "Desarrollador")).toBe("TI");
    });

    it("sin datos de la contraparte se usa el texto de respaldo", () => {
        expect(nombreDeContraparte(null, "Contacto")).toBe("Contacto");
        expect(contraparteDisponible(undefined)).toBe(true);
    });
});
