import { deflateSync } from "node:zlib";

// Imágenes para las empresas del seed: PNG dibujados aquí, sin archivos ni dependencias. No son SVG porque el
// formulario de la empresa los rechaza (un SVG puede llevar código).

type Color = readonly [number, number, number];

const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});

function crc32(datos: Buffer): number {
    let c = 0xffffffff;
    for (const byte of datos) c = TABLA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function bloque(tipo: string, datos: Buffer): Buffer {
    const cuerpo = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
    const largo = Buffer.alloc(4);
    largo.writeUInt32BE(datos.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(cuerpo));
    return Buffer.concat([largo, cuerpo, crc]);
}

/**
 * Un PNG de `ancho` × `alto` con un fondo y una franja abajo (el último tercio), como data URL: así se guardan los logos
 * y las fotos de las empresas (`uploadService`).
 */
export function imagenPng(ancho: number, alto: number, fondo: Color, franja: Color): string {
    const filas = Array.from({ length: alto }, (_, y) => {
        const fila = Buffer.alloc(1 + ancho * 3); // el primer byte es el filtro de la fila: 0, ninguno
        const color = y >= Math.floor((alto * 2) / 3) ? franja : fondo;
        for (let x = 0; x < ancho; x++) fila.set(color, 1 + x * 3);
        return fila;
    });
    const encabezado = Buffer.alloc(13);
    encabezado.writeUInt32BE(ancho, 0);
    encabezado.writeUInt32BE(alto, 4);
    encabezado[8] = 8; // 8 bits por canal
    encabezado[9] = 2; // RGB
    const png = Buffer.concat([
        FIRMA_PNG,
        bloque("IHDR", encabezado),
        bloque("IDAT", deflateSync(Buffer.concat(filas))),
        bloque("IEND", Buffer.alloc(0)),
    ]);
    return `data:image/png;base64,${png.toString("base64")}`;
}
