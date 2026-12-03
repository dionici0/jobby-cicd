/*
 * Las imágenes de la siembra, como data URL (así las guarda la app: `uploadService`). Los logos y los avatares se
 * dibujan aquí; las fotos y las portadas salen de las fotos CC0 que baja `npm run demo:fotos` a una carpeta fuera del
 * repositorio. Nada es SVG: el formulario de la empresa lo rechaza.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import type { FotoDemo } from "./reglas";

/** Dónde quedan las fotos bajadas (se puede cambiar con DEMO_FOTOS_DIR). */
export const DIR_FOTOS = process.env.DEMO_FOTOS_DIR || path.join(os.homedir(), ".cache", "joby-demo", "fotos");

export function archivoDeFoto(foto: FotoDemo): string {
    return path.join(DIR_FOTOS, path.basename(new URL(foto.url).pathname));
}

function dataUrl(tipo: "image/png" | "image/jpeg", contenido: Buffer): string {
    return `data:${tipo};base64,${contenido.toString("base64")}`;
}

function escaparXml(texto: string): string {
    return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Un texto centrado sobre un fondo, rasterizado a PNG (el SVG solo vive aquí). */
async function pngConTexto(lado: number, fondo: string, color: string, texto: string, redondo: boolean): Promise<Buffer> {
    const tamano = Math.round(lado * (texto.length <= 2 ? 0.42 : texto.length <= 3 ? 0.34 : 0.24));
    const forma = redondo
        ? `<circle cx="${lado / 2}" cy="${lado / 2}" r="${lado / 2}" fill="${fondo}"/>`
        : `<rect width="${lado}" height="${lado}" rx="${Math.round(lado * 0.18)}" fill="${fondo}"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}">${forma}
        <text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700"
            font-size="${tamano}" letter-spacing="${texto.length > 2 ? 2 : 0}" fill="${color}">${escaparXml(texto)}</text></svg>`;
    return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

/** El logo de la empresa: sus iniciales en sus colores. */
export async function logoEmpresa(sigla: string, [fondo, texto]: [string, string]): Promise<string> {
    return dataUrl("image/png", await pngConTexto(400, fondo, texto, sigla, false));
}

const COLORES_AVATAR = ["#0F766E", "#1D4ED8", "#7C3AED", "#B45309", "#BE123C", "#047857", "#4338CA", "#0E7490", "#A21CAF", "#9A3412"];

/** El avatar del estudiante: sus iniciales en un color que sale de su nombre (siempre el mismo). */
export async function avatarEstudiante(nombre: string, apellido: string): Promise<string> {
    const iniciales = `${nombre[0]}${apellido[0]}`.toUpperCase();
    const indice = createHash("sha256").update(`${nombre} ${apellido}`).digest()[0] % COLORES_AVATAR.length;
    return dataUrl("image/png", await pngConTexto(256, COLORES_AVATAR[indice], "#FFFFFF", iniciales, true));
}

function leerFoto(foto: FotoDemo): Buffer {
    const archivo = archivoDeFoto(foto);
    if (!fs.existsSync(archivo)) {
        throw new Error(`Falta la foto ${path.basename(archivo)} en ${DIR_FOTOS}. Bájalas primero con «npm run demo:fotos».`);
    }
    return fs.readFileSync(archivo);
}

/** Una foto del local o del equipo, a lo más de 1200 px de ancho y sin metadatos. */
export async function fotoEmpresa(foto: FotoDemo): Promise<string> {
    const contenido = await sharp(leerFoto(foto)).rotate().resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    return dataUrl("image/jpeg", contenido);
}

/** La portada del perfil público: la foto recortada a 3:1. */
export async function portadaEmpresa(foto: FotoDemo): Promise<string> {
    const contenido = await sharp(leerFoto(foto)).rotate().resize(1200, 400, { fit: "cover", position: "attention" }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
    return dataUrl("image/jpeg", contenido);
}
