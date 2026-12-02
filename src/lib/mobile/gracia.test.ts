import { describe, expect, it } from "vitest";
import { formatearCuentaRegresiva, segundosDeGracia } from "./gracia";

const AHORA = Date.parse("2026-12-01T15:00:00.000Z");

describe("la cuenta regresiva de la gracia en la app (RN-POS-04, DEC-095)", () => {
    it("RN-POS-04 cuenta los segundos que faltan para `editableHasta` y nunca baja de cero", () => {
        expect(segundosDeGracia("2026-12-01T15:04:07.900Z", AHORA)).toBe(247);
        expect(segundosDeGracia(new Date("2026-12-01T14:59:00.000Z"), AHORA)).toBe(0);
        expect(segundosDeGracia("no es fecha", AHORA)).toBe(0);
    });

    it("muestra minutos y segundos con dos cifras", () => {
        expect(formatearCuentaRegresiva(247)).toBe("04:07");
        expect(formatearCuentaRegresiva(300)).toBe("05:00");
        expect(formatearCuentaRegresiva(-3)).toBe("00:00");
    });
});
