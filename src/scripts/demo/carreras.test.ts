import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CARRERAS, CARRERAS_POR_ID } from "./datos/estudiantes";

// El formulario de registro trae las carreras escritas con su id. Si la siembra las crea con otro id, cada estudiante
// que se registra queda en otra carrera (lo encontró la prueba con correo real del lote 14).

function opcionesDelFormulario(): [number, string][] {
    const pagina = fs.readFileSync(path.resolve(__dirname, "../../app/registro/page.tsx"), "utf8");
    return [...pagina.matchAll(/<option value="(\d+)">([^<]+)<\/option>/g)].map((m) => [Number(m[1]), m[2].trim()]);
}

describe("siembra de demostración · carreras", () => {
    it("crea cada carrera con el id con el que la ofrece el formulario de registro", () => {
        expect(opcionesDelFormulario()).toEqual(CARRERAS_POR_ID.map(([id, nombre]) => [id, nombre]));
    });

    it("son las 8 carreras oficiales, una vez cada una", () => {
        expect(new Set(CARRERAS_POR_ID.map(([, nombre]) => nombre))).toEqual(new Set(Object.values(CARRERAS)));
        expect(CARRERAS_POR_ID.map(([id]) => id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    });
});
