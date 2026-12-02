import { describe, expect, it } from "vitest";
import { decodeId } from "@/lib/hash";
import { imagenGuardada, imagenPedida, leerImagenGuardada, urlImagenEmpresa, urlsFotosEmpresa } from "./imagenesEmpresa";

const PNG = `data:image/png;base64,${Buffer.from("png falso").toString("base64")}`;
const OTRO_PNG = `data:image/png;base64,${Buffer.from("otro png").toString("base64")}`;

describe("imágenes de la empresa por dirección (HZ-133)", () => {
    it("HZ-133 una imagen guardada en base64 se muestra por una dirección corta con el id ofuscado", () => {
        const url = urlImagenEmpresa(7, "logo", PNG)!;
        const [, id, imagen] = /^\/api\/imagenes\/empresa\/([^/]+)\/([^?]+)\?v=[0-9a-f]{12}$/.exec(url)!;
        expect(decodeId(id)).toBe(7);
        expect(imagen).toBe("logo");
        expect(url.length).toBeLessThan(80);
    });

    it("HZ-133 la dirección cambia cuando cambia la imagen, para no mostrar una vieja guardada en caché", () => {
        expect(urlImagenEmpresa(7, "logo", PNG)).not.toBe(urlImagenEmpresa(7, "logo", OTRO_PNG));
        expect(urlImagenEmpresa(7, "logo", PNG)).toBe(urlImagenEmpresa(7, "logo", PNG));
    });

    it("sin imagen no hay dirección, y una dirección normal se deja igual", () => {
        expect(urlImagenEmpresa(7, "banner", null)).toBeNull();
        expect(urlImagenEmpresa(7, "banner", "")).toBeNull();
        expect(urlImagenEmpresa(7, "banner", "https://ejemplo.mx/logo.png")).toBe("https://ejemplo.mx/logo.png");
    });

    it("cada foto de la galería se pide por su lugar en la lista, también si hay una vacía antes", () => {
        const urls = urlsFotosEmpresa(7, [PNG, OTRO_PNG]);
        expect(urls).toHaveLength(2);
        expect(urls[0]).toContain("/foto-0?v=");
        expect(urls[1]).toContain("/foto-1?v=");
        expect(urlsFotosEmpresa(7, ["", PNG])).toEqual([expect.stringContaining("/foto-1?v=")]);
        expect(urlsFotosEmpresa(7, null)).toEqual([]);
    });

    it("la dirección dice de qué columna sale la imagen; lo demás no existe", () => {
        expect(imagenPedida("logo")).toEqual({ columna: "logo_url" });
        expect(imagenPedida("banner")).toEqual({ columna: "banner_url" });
        expect(imagenPedida("foto-1")).toEqual({ columna: "fotos_empresa", lugar: 1 });
        expect(imagenPedida("foto-x")).toBeNull();
        expect(imagenPedida("constancia")).toBeNull();

        const fila = { logo_url: "L", banner_url: null, fotos_empresa: ["F0", "F1"] };
        expect(imagenGuardada(fila, { columna: "logo_url" })).toBe("L");
        expect(imagenGuardada(fila, { columna: "banner_url" })).toBeNull();
        expect(imagenGuardada(fila, { columna: "fotos_empresa", lugar: 1 })).toBe("F1");
        expect(imagenGuardada(fila, { columna: "fotos_empresa", lugar: 2 })).toBeNull();
    });

    it("solo se sirven las imágenes que guarda Joby (JPEG, PNG o WebP en base64)", () => {
        expect(leerImagenGuardada(PNG)).toEqual({ tipo: "image/png", bytes: Buffer.from("png falso") });
        expect(leerImagenGuardada("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
        expect(leerImagenGuardada("data:application/pdf;base64,JVBERi0=")).toBeNull();
        expect(leerImagenGuardada("https://ejemplo.mx/logo.png")).toBeNull();
        expect(leerImagenGuardada(null)).toBeNull();
    });
});
