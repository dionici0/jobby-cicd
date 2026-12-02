import { describe, expect, it } from "vitest";
import { ARCHIVO_MUY_GRANDE, MAX_BYTES_ARCHIVO } from "./limitesSubida";
import { MAX_BYTES_CV } from "@/lib/cv/archivoCV";
import { validarPdfSeguro } from "@/lib/fileSecurity";

describe("tope de los archivos que se suben (HZ-113)", () => {
    it("HZ-113 es de 4 MB, con margen bajo los 4.5 MB que acepta Vercel por petición, y lo usa el CV", () => {
        expect(MAX_BYTES_ARCHIVO).toBe(4 * 1024 * 1024);
        expect(MAX_BYTES_ARCHIVO).toBeLessThan(4.5 * 1000 * 1000);
        expect(MAX_BYTES_CV).toBe(MAX_BYTES_ARCHIVO);
        expect(ARCHIVO_MUY_GRANDE).toBe("El archivo no debe pesar más de 4 MB.");
    });

    it("HZ-113 validarPdfSeguro rechaza por defecto un PDF de más de 4 MB", async () => {
        const grande = new File([new Uint8Array(MAX_BYTES_ARCHIVO + 1)], "cv.pdf", { type: "application/pdf" });
        expect(await validarPdfSeguro(grande)).toEqual({ valido: false, error: "El archivo no debe exceder 4 MB." });
    });
});
