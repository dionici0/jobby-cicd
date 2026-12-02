import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { DIR_ARCHIVOS } from "./entorno";

// Archivos que suben las pruebas: PDFs de una página hechos a mano e imágenes dibujadas (nada real).

export const ARCHIVOS = {
    cv: path.join(DIR_ARCHIVOS, "cv-prueba.pdf"),
    cvNuevo: path.join(DIR_ARCHIVOS, "cv-actualizado.pdf"),
    constancia: path.join(DIR_ARCHIVOS, "constancia-prueba.pdf"),
    logo: path.join(DIR_ARCHIVOS, "logo-prueba.png"),
    foto: path.join(DIR_ARCHIVOS, "foto-prueba.jpg"),
};

function pdfSimple(lineas: string[]): Buffer {
    const esc = (t: string) => t.replace(/[\\()]/g, (c) => "\\" + c);
    const texto = "BT /F1 12 Tf 16 TL 72 750 Td " + lineas.map((l) => `(${esc(l)}) '`).join(" ") + " ET";
    const objetos = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        `<< /Length ${Buffer.byteLength(texto, "latin1")} >>\nstream\n${texto}\nendstream`,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ];
    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [];
    objetos.forEach((o, i) => {
        offsets.push(Buffer.byteLength(pdf, "latin1"));
        pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = Buffer.byteLength(pdf, "latin1");
    pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n` + offsets.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("");
    pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(pdf, "latin1");
}

export async function crearArchivosDePrueba(): Promise<void> {
    fs.mkdirSync(DIR_ARCHIVOS, { recursive: true });
    fs.writeFileSync(ARCHIVOS.cv, pdfSimple(["Luis Fernando Chi May", "Estudiante de Gastronomía - UT Chetumal", "Experiencia: ayudante de cocina (2025)"]));
    fs.writeFileSync(ARCHIVOS.cvNuevo, pdfSimple(["Luis Fernando Chi May", "CV ACTUALIZADO", "Estadía en cocina caliente (2026)"]));
    fs.writeFileSync(ARCHIVOS.constancia, pdfSimple(["CONSTANCIA DE SITUACIÓN FISCAL (DOCUMENTO DE PRUEBA)", "Denominación: COCINA MAYA DEL CARIBE SA DE CV"]));
    const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#0f766e"/>
<circle cx="200" cy="170" r="90" fill="#fbbf24"/><text x="200" y="195" font-family="Helvetica" font-size="80" font-weight="bold" text-anchor="middle" fill="#0f766e">CM</text></svg>`;
    const foto = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#fde68a"/>
<rect x="0" y="520" width="1200" height="280" fill="#92400e"/><text x="600" y="400" font-family="Helvetica" font-size="64" text-anchor="middle" fill="#0f766e">Imagen de prueba</text></svg>`;
    await sharp(Buffer.from(logo)).png().toFile(ARCHIVOS.logo);
    await sharp(Buffer.from(foto)).jpeg({ quality: 85 }).toFile(ARCHIVOS.foto);
}
