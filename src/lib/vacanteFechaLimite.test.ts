import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  getMinimaFechaCierreVacanteString,
  getMaximaFechaCierreVacanteString,
  esFechaCierreVacanteValida,
  textoRangoFechaCierre,
  fechaLimiteParaGuardar,
  textoCierrePostulaciones,
} from "./vacanteFechaLimite";

// Validación de la fecha de cierre de una vacante. Depende de "hoy", así que fijamos el reloj al
// 15 de junio de 2026 a las 12:00 de Chetumal.

describe("vacanteFechaLimite", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T17:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("getMinimaFechaCierreVacanteString", () => {
    it("devuelve el día siguiente a hoy en formato YYYY-MM-DD", () => {
      expect(getMinimaFechaCierreVacanteString()).toBe("2026-06-16");
    });
  });

  describe("RN-GEN-04 mínimo mañana a las 20:00 de Chetumal", () => {
    beforeEach(() => {
      vi.setSystemTime(new Date("2026-11-04T01:00:00.000Z")); // 3 nov, 20:00 en Chetumal; 4 nov en UTC
    });

    it("la fecha mínima es el 4 de noviembre, no el 5 (día siguiente en UTC)", () => {
      expect(getMinimaFechaCierreVacanteString()).toBe("2026-11-04");
    });

    it("acepta mañana y rechaza hoy", () => {
      expect(esFechaCierreVacanteValida("2026-11-04")).toBe(true);
      expect(esFechaCierreVacanteValida("2026-11-03")).toBe(false);
    });

    it("a las 00:00 de Chetumal, mañana pasa a ser el 5", () => {
      const medianoche = new Date("2026-11-04T05:00:00.000Z");
      expect(getMinimaFechaCierreVacanteString(medianoche)).toBe("2026-11-05");
      expect(esFechaCierreVacanteValida("2026-11-04", medianoche)).toBe(false);
    });
  });

  describe("fechaLimiteParaGuardar", () => {
    it("RN-VAC-04 guarda la fecha elegida a las 00:00:00.000Z, sin depender de la zona del servidor", () => {
      expect(fechaLimiteParaGuardar("2026-06-16")).toEqual(new Date("2026-06-16T00:00:00.000Z"));
      expect(fechaLimiteParaGuardar("2027-01-01")).toEqual(new Date("2027-01-01T00:00:00.000Z"));
    });
  });

  describe("esFechaCierreVacanteValida", () => {
    it("acepta mañana (fecha mínima)", () => {
      expect(esFechaCierreVacanteValida("2026-06-16")).toBe(true);
    });

    it("RN-VAC-11 rechaza una fecha a más de 90 días", () => {
      expect(esFechaCierreVacanteValida("2026-12-31")).toBe(false);
    });

    it("rechaza hoy", () => {
      expect(esFechaCierreVacanteValida("2026-06-15")).toBe(false);
    });

    it("rechaza una fecha pasada", () => {
      expect(esFechaCierreVacanteValida("2026-06-14")).toBe(false);
    });

    it("rechaza cadena vacía", () => {
      expect(esFechaCierreVacanteValida("")).toBe(false);
    });

    it("rechaza un formato inválido", () => {
      expect(esFechaCierreVacanteValida("15/06/2026")).toBe(false);
    });

    it.each(["2026-02-30", "2026-02-29", "2026-04-31", "2026-13-01", "2026-00-10", "2026-06-00"])(
      "rechaza una fecha de calendario inexistente: %s",
      (fecha) => {
        expect(esFechaCierreVacanteValida(fecha)).toBe(false);
      },
    );

    it("acepta el 29 de febrero de un año bisiesto", () => {
      vi.setSystemTime(new Date("2028-02-01T17:00:00.000Z"));
      expect(esFechaCierreVacanteValida("2028-02-29")).toBe(true);
    });
  });

  describe("RN-VAC-11 de mañana a 90 días (DEC-032)", () => {
    it("acepta mañana y el día 90; rechaza hoy y el día 91", () => {
      expect(getMaximaFechaCierreVacanteString()).toBe("2026-09-13");
      expect(esFechaCierreVacanteValida("2026-06-16")).toBe(true);
      expect(esFechaCierreVacanteValida("2026-09-13")).toBe(true);
      expect(esFechaCierreVacanteValida("2026-06-15")).toBe(false);
      expect(esFechaCierreVacanteValida("2026-09-14")).toBe(false);
    });

    it("cuenta los 90 días desde hoy en Chetumal, no en UTC", () => {
      vi.setSystemTime(new Date("2026-11-04T01:00:00.000Z")); // 3 nov, 20:00 en Chetumal; 4 nov en UTC
      expect(getMaximaFechaCierreVacanteString()).toBe("2027-02-01");
      expect(esFechaCierreVacanteValida("2027-02-01")).toBe(true);
      expect(esFechaCierreVacanteValida("2027-02-02")).toBe(false);
    });

    it("el texto de ayuda dice el rango y la fecha máxima", () => {
      expect(textoRangoFechaCierre()).toBe("De mañana a 90 días (hasta el 13 de septiembre).");
    });
  });

  describe("textoCierrePostulaciones", () => {
    it("RN-VAC-04 indica la fecha, las 23:59 y la hora oficial", () => {
      expect(textoCierrePostulaciones("2026-11-10")).toBe(
        "Recibe postulaciones hasta el 10 de noviembre, 23:59 (hora de Chetumal)",
      );
      expect(textoCierrePostulaciones("2027-01-01")).toBe(
        "Recibe postulaciones hasta el 1 de enero, 23:59 (hora de Chetumal)",
      );
    });
  });
});
