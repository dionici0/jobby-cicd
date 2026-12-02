import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  parseSueldo,
  fechaLimiteParaFormulario,
  vacanteFormSchema,
} from "./vacanteForm";

describe("parseSueldo", () => {
  it("convierte un texto numérico a número", () => {
    expect(parseSueldo("1500")).toBe(1500);
    expect(parseSueldo("12.5")).toBe(12.5);
    expect(parseSueldo("0")).toBe(0);
  });

  it("devuelve null para vacío, espacios o undefined", () => {
    expect(parseSueldo("")).toBeNull();
    expect(parseSueldo("   ")).toBeNull();
    expect(parseSueldo(undefined)).toBeNull();
  });

  it("devuelve null para un texto no numérico", () => {
    expect(parseSueldo("abc")).toBeNull();
  });
});

describe("fechaLimiteParaFormulario", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T17:00:00.000Z")); // 15 jun, 12:00 en Chetumal
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["00:00Z (Vercel)", "2026-06-16T00:00:00.000Z"],
    ["05:00Z (equipo en Chetumal)", "2026-06-16T05:00:00.000Z"],
  ])("RN-VAC-04 lee la fecha límite guardada a las %s como la misma fecha de calendario", (_variante, guardada) => {
    expect(fechaLimiteParaFormulario(new Date(guardada))).toBe("2026-06-16");
    expect(fechaLimiteParaFormulario(guardada)).toBe("2026-06-16");
  });

  it("usa la fecha mínima (mañana) para null/undefined/vacío", () => {
    expect(fechaLimiteParaFormulario(null)).toBe("2026-06-16");
    expect(fechaLimiteParaFormulario(undefined)).toBe("2026-06-16");
    expect(fechaLimiteParaFormulario("")).toBe("2026-06-16");
  });

  it("usa la fecha mínima para una entrada inválida", () => {
    expect(fechaLimiteParaFormulario("no-es-fecha")).toBe("2026-06-16");
  });
});

describe("vacanteFormSchema", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T17:00:00.000Z")); // 15 jun, 12:00 en Chetumal
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const base = {
    titulo: "Desarrollador Backend Junior",
    descripcion: "Buscamos una persona con ganas de aprender y crecer.",
    tipo_contrato: "MEDIO_TIEMPO",
    modalidad: "REMOTO",
    estado: "Quintana Roo",
    municipio: "Chetumal",
    sueldo_min: "10000",
    sueldo_max: "15000",
    fecha_limite: "2026-06-20",
  };

  it("acepta una vacante válida", () => {
    expect(vacanteFormSchema.safeParse(base).success).toBe(true);
  });

  it("rechaza un título demasiado corto", () => {
    expect(vacanteFormSchema.safeParse({ ...base, titulo: "abc" }).success).toBe(false);
  });

  it("DEC-025 la vacante ya no tiene número de plazas", () => {
    expect(Object.keys(vacanteFormSchema.shape)).not.toContain("numPosiciones");
  });

  it("rechaza una fecha de cierre en el pasado", () => {
    expect(vacanteFormSchema.safeParse({ ...base, fecha_limite: "2026-06-10" }).success).toBe(false);
  });

  it("RN-GEN-04 a las 20:00 de Chetumal acepta mañana como fecha de cierre", () => {
    vi.setSystemTime(new Date("2026-06-16T01:00:00.000Z")); // 15 jun, 20:00 en Chetumal; 16 jun en UTC
    expect(vacanteFormSchema.safeParse({ ...base, fecha_limite: "2026-06-16" }).success).toBe(true);
    expect(vacanteFormSchema.safeParse({ ...base, fecha_limite: "2026-06-15" }).success).toBe(false);
  });

  it("rechaza una fecha de calendario inexistente", () => {
    expect(vacanteFormSchema.safeParse({ ...base, fecha_limite: "2026-02-30" }).success).toBe(false);
  });

  it.each(["", "   ", undefined])("acepta sueldo vacío como sin sueldo: %s", (sueldo) => {
    const resultado = vacanteFormSchema.safeParse({ ...base, sueldo_min: sueldo, sueldo_max: sueldo });
    expect(resultado.success).toBe(true);
  });

  it.each(["abc", "-5", "12.5", "1e3"])("rechaza un sueldo inválido: %s", (sueldo_min) => {
    expect(vacanteFormSchema.safeParse({ ...base, sueldo_min }).success).toBe(false);
  });

  it("rechaza un mínimo mayor que el máximo", () => {
    const resultado = vacanteFormSchema.safeParse({ ...base, sueldo_min: "15000", sueldo_max: "10000" });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0]?.path).toEqual(["sueldo_max"]);
    }
  });

  it("acepta sueldos coherentes e iguales", () => {
    expect(vacanteFormSchema.safeParse({ ...base, sueldo_min: "10000", sueldo_max: "10000" }).success).toBe(true);
  });
});
