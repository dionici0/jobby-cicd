import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { huellaConstancia } from "./constanciaValidada";

describe("constancia validada (DEC-092)", () => {
    it("DEC-092 la huella es el SHA-256 del PDF, no del texto en base64", () => {
        const pdf = Buffer.from("%PDF-1.4 constancia de prueba");
        expect(huellaConstancia(pdf.toString("base64"))).toBe(createHash("sha256").update(pdf).digest("hex"));
        expect(huellaConstancia(pdf.toString("base64"))).toMatch(/^[0-9a-f]{64}$/);
    });
});
