import { describe, expect, it } from "vitest";
import { CATALOGO_HABILIDADES } from "@/lib/data/habilidades";
import {
    LARGO_MAXIMO_HABILIDAD, MAX_HABILIDADES, claveComparacion, claveHabilidad, compararHabilidades, nombreEnCatalogo,
    normalizarHabilidad, normalizarListaHabilidades, opcionesDeSugerencia, sugerirHabilidades,
} from "./habilidades";

describe("claveHabilidad (DEC-089)", () => {
    it("DEC-089 ignora mayúsculas, acentos, espacios y signos, y conserva # y +", () => {
        expect(claveHabilidad("Node.js")).toBe("nodejs");
        expect(claveHabilidad(" NODE JS ")).toBe("nodejs");
        expect(claveHabilidad("Node-JS")).toBe("nodejs");
        expect(claveHabilidad("Repostería")).toBe("reposteria");
        expect(claveHabilidad("Diseño")).toBe("diseno");
        expect(claveHabilidad("C#")).toBe("c#");
        expect(claveHabilidad("C++")).toBe("c++");
        expect(claveHabilidad("CI/CD")).toBe("cicd");
    });
});

describe("el catálogo", () => {
    it("ninguna clave (de nombre o de alias) se repite entre dos habilidades", () => {
        const dueno = new Map<string, string>();
        for (const { nombre, alias = [] } of CATALOGO_HABILIDADES) {
            for (const clave of [nombre, ...alias].map(claveHabilidad)) {
                expect(dueno.get(clave) ?? nombre, `«${clave}» está en «${dueno.get(clave)}» y en «${nombre}»`).toBe(nombre);
                dueno.set(clave, nombre);
            }
        }
    });

    it("cada nombre cabe en el límite de caracteres", () => {
        for (const { nombre } of CATALOGO_HABILIDADES) expect(nombre.length).toBeLessThanOrEqual(LARGO_MAXIMO_HABILIDAD);
    });
});

describe("normalizarHabilidad (DEC-089, HZ-123)", () => {
    it("HZ-123 lo que está en el catálogo se guarda con su forma correcta", () => {
        expect(normalizarHabilidad("typescript")).toBe("TypeScript");
        expect(normalizarHabilidad("POSTGRESQL")).toBe("PostgreSQL");
        expect(normalizarHabilidad("nodejs")).toBe("Node.js");
        expect(normalizarHabilidad("reactjs")).toBe("React");
        expect(normalizarHabilidad("reposteria")).toBe("Repostería");
        expect(normalizarHabilidad("servicio al cliente")).toBe("Atención al cliente");
    });

    it("DEC-089 lo que no está en el catálogo se guarda como se escribió, sin espacios de más y con 40 caracteres", () => {
        expect(normalizarHabilidad("  Contabilidad   Fiscal ")).toBe("Contabilidad Fiscal");
        expect(normalizarHabilidad("iOS")).toBe("iOS");
        expect(normalizarHabilidad("x".repeat(60))).toHaveLength(LARGO_MAXIMO_HABILIDAD);
        expect(normalizarHabilidad("  ...  ")).toBe("");
    });

    it("corta por caracteres sin partir un emoji, y une los acentos escritos como letra + marca", () => {
        const conEmoji = normalizarHabilidad(`${"a".repeat(39)}😀x`);
        expect(Array.from(conEmoji)).toHaveLength(LARGO_MAXIMO_HABILIDAD);
        expect(conEmoji.endsWith("😀")).toBe(true);
        expect(normalizarHabilidad("Gestio\u0301n de almacenes")).toBe("Gestión de almacenes");
    });
});

describe("normalizarListaHabilidades (DEC-089)", () => {
    it("DEC-089 quita repetidas por clave (se queda la primera), vacías, y corta en 15", () => {
        expect(normalizarListaHabilidades(["Node.js", "nodejs", "NODE JS", "", "React", "react.js"])).toEqual(["Node.js", "React"]);
        const muchas = Array.from({ length: 20 }, (_, i) => `Habilidad ${i}`);
        expect(normalizarListaHabilidades(muchas)).toHaveLength(MAX_HABILIDADES);
    });
});

describe("compararHabilidades (DEC-089)", () => {
    it("DEC-089 compara igual contra igual: sin falsos positivos por texto contenido", () => {
        expect(compararHabilidades(["Java"], ["JavaScript"])).toEqual({ coincidentes: [], faltantes: ["JavaScript"] });
        expect(compararHabilidades(["Go"], ["MongoDB", "Google Ads"]).coincidentes).toEqual([]);
        expect(compararHabilidades(["Excel"], ["Excel avanzado"]).coincidentes).toEqual([]);
    });

    it("DEC-089 coinciden las variantes y los alias de la misma habilidad", () => {
        expect(compararHabilidades(["nodejs", "react.js", "ingles"], ["Node.js", "React", "Inglés", "SQL"])).toEqual({
            coincidentes: ["Node.js", "React", "Inglés"], faltantes: ["SQL"],
        });
        expect(claveComparacion("js")).toBe(claveComparacion("JavaScript"));
    });
});

describe("sugerirHabilidades (DEC-089)", () => {
    const opciones = ["JavaScript", "Java", "Node.js", "React", "Repostería", "Contabilidad fiscal"];

    it("DEC-089 encuentra por clave y por alias, primero las que empiezan igual", () => {
        expect(sugerirHabilidades("node js", opciones, [])).toEqual(["Node.js"]);
        expect(sugerirHabilidades("js", opciones, [])).toContain("JavaScript");
        expect(sugerirHabilidades("java", opciones, [])).toEqual(["JavaScript", "Java"]);
        expect(sugerirHabilidades("reposteria", opciones, [])).toEqual(["Repostería"]);
        expect(sugerirHabilidades("conta", opciones, [])).toEqual(["Contabilidad fiscal"]);
    });

    it("no sugiere lo que ya se agregó, aunque esté escrito distinto", () => {
        expect(sugerirHabilidades("rea", opciones, ["reactjs"])).toEqual([]);
        expect(sugerirHabilidades("", opciones, [])).toEqual([]);
    });
});

describe("opcionesDeSugerencia (DEC-089)", () => {
    it("DEC-089 suma el catálogo y las de fuera usadas por al menos 2, con su forma más usada", () => {
        const opciones = opcionesDeSugerencia([
            { texto: "Contabilidad fiscal", usos: 2 },
            { texto: "contabilidad Fiscal", usos: 1 },
            { texto: "Atencion a huespedes", usos: 1 },
            { texto: "nodejs", usos: 9 },
        ]);
        expect(opciones).toContain("Contabilidad fiscal");
        expect(opciones).not.toContain("contabilidad Fiscal");
        expect(opciones).not.toContain("Atencion a huespedes");
        expect(opciones.filter((o) => o === "Node.js")).toHaveLength(1);
        expect(nombreEnCatalogo("nodejs")).toBe("Node.js");
    });
});
