import { createHash } from "node:crypto";

// DEC-092 (PM, 2026-11-29 y 2026-11-30): la última constancia validada se conserva mientras exista la cuenta, con su
// huella. No hay aviso de renovación: pedir otra es manual, con «Solicitar nuevos cambios», cuando de verdad se necesite.

/** SHA-256 del PDF: prueba cuál documento se revisó, aunque después se reemplace. */
export function huellaConstancia(archivoBase64: string): string {
    return createHash("sha256").update(Buffer.from(archivoBase64, "base64")).digest("hex");
}
