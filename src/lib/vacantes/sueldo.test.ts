import { describe, expect, it } from "vitest";
import { formatearSueldo } from "./sueldo";

describe("formatearSueldo", () => {
    it("rango, desde, hasta, un solo valor o nada", () => {
        expect(formatearSueldo(6000, 8000)).toBe("$6,000 - $8,000");
        expect(formatearSueldo(6000, null)).toBe("Desde $6,000");
        expect(formatearSueldo(null, 8000)).toBe("Hasta $8,000");
        expect(formatearSueldo(7000, 7000)).toBe("$7,000");
        expect(formatearSueldo(null, null)).toBeNull();
        expect(formatearSueldo(0, 0)).toBeNull();
    });
});
