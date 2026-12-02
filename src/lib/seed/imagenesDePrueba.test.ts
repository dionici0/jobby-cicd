import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { imagenPng } from "./imagenesDePrueba";

/** Separa los bloques de un PNG y comprueba su CRC con el de zlib. */
function bloques(png: Buffer) {
    const lista: { tipo: string; datos: Buffer }[] = [];
    for (let i = 8; i < png.length;) {
        const largo = png.readUInt32BE(i);
        const tipo = png.toString("ascii", i + 4, i + 8);
        const datos = png.subarray(i + 8, i + 8 + largo);
        expect(png.readUInt32BE(i + 8 + largo)).toBe(crc(png.subarray(i + 4, i + 8 + largo)));
        lista.push({ tipo, datos });
        i += 12 + largo;
    }
    return lista;
}

function crc(datos: Buffer): number {
    let c = 0xffffffff;
    for (const byte of datos) {
        c ^= byte;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return (c ^ 0xffffffff) >>> 0;
}

describe("imágenes de las empresas del seed", () => {
    it("es un PNG válido del tamaño pedido, con el fondo arriba y la franja abajo", () => {
        const url = imagenPng(4, 3, [15, 118, 110], [251, 191, 36]);
        expect(url.startsWith("data:image/png;base64,")).toBe(true);
        const png = Buffer.from(url.split(",")[1], "base64");

        expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        const [ihdr, idat, iend] = bloques(png);
        expect(ihdr.tipo).toBe("IHDR");
        expect(ihdr.datos.readUInt32BE(0)).toBe(4);
        expect(ihdr.datos.readUInt32BE(4)).toBe(3);
        expect(iend.tipo).toBe("IEND");

        const pixeles = inflateSync(idat.datos);
        expect(pixeles).toHaveLength(3 * (1 + 4 * 3));
        expect([...pixeles.subarray(1, 4)]).toEqual([15, 118, 110]);
        expect([...pixeles.subarray(2 * 13 + 1, 2 * 13 + 4)]).toEqual([251, 191, 36]);
    });
});
