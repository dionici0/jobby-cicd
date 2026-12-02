import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { EstadoCuenta, EstatusVacante } from "@prisma/client";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";
import {
  esVisibleParaEstudiantes,
  esEditableCompleta,
  filtroFechaLimiteVigente,
  filtroVacanteVisibleParaEstudiantes,
  prioridadOrdenEstatus,
  etiquetaEstatusVacante,
  ordenarVacantesPorEstatus,
} from "./vacanteEstatus";

// Caracterización de la lógica de estatus/visibilidad de vacantes.
// Reloj fijo al 15 de junio de 2026 a las 12:00 de Chetumal; las fechas límite se guardan a las 00:00Z.
const fecha = (dia: string) => new Date(`${dia}T00:00:00.000Z`);

describe("vacanteEstatus", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T17:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("RN-VAC-04 esVisibleParaEstudiantes en hora de Chetumal", () => {
    const abierta = (fecha_limite: Date) => ({
      estatus: EstatusVacante.ABIERTA,
      fecha_limite,
      empresa: { estatus_verificacion: "APROBADA" },
    });

    it.each([
      ["00:00Z", new Date("2026-11-10T00:00:00.000Z")],
      ["05:00Z", new Date("2026-11-10T05:00:00.000Z")],
    ])("con la fecha guardada a las %s, se ve desde las 19:00 del día anterior hasta las 23:59", (_variante, limite) => {
      vi.setSystemTime(new Date("2026-11-10T00:00:00.000Z")); // 9 nov, 19:00 en Chetumal
      expect(esVisibleParaEstudiantes(abierta(limite))).toBe(true);
      vi.setSystemTime(new Date("2026-11-11T04:59:00.000Z")); // 10 nov, 23:59
      expect(esVisibleParaEstudiantes(abierta(limite))).toBe(true);
      vi.setSystemTime(new Date("2026-11-11T05:00:00.000Z")); // 11 nov, 00:00
      expect(esVisibleParaEstudiantes(abierta(limite))).toBe(false);
    });

    it("esEditableCompleta usa la misma regla", () => {
      const pausada = { estatus: EstatusVacante.PAUSADA, fecha_limite: fecha("2026-11-10") };
      expect(esEditableCompleta(pausada, new Date("2026-11-11T04:59:00.000Z"))).toBe(true);
      expect(esEditableCompleta(pausada, new Date("2026-11-11T05:00:00.000Z"))).toBe(false);
    });
  });

  describe("RN-VAC-04 filtroFechaLimiteVigente", () => {
    it("acepta sin fecha límite o con fecha desde hoy en Chetumal (00:00Z de esa fecha)", () => {
      expect(filtroFechaLimiteVigente(new Date("2026-11-11T04:59:00.000Z"))).toEqual({
        OR: [{ fecha_limite: null }, { fecha_limite: { gte: fecha("2026-11-10") } }],
      });
      expect(filtroFechaLimiteVigente(new Date("2026-11-11T05:00:00.000Z"))).toEqual({
        OR: [{ fecha_limite: null }, { fecha_limite: { gte: fecha("2026-11-11") } }],
      });
    });

    it("a las 19:00 de Chetumal todavía cuenta el día de Chetumal, no el de UTC", () => {
      vi.setSystemTime(new Date("2026-11-10T00:00:00.000Z")); // 9 nov, 19:00 en Chetumal
      expect(filtroFechaLimiteVigente()).toEqual({
        OR: [{ fecha_limite: null }, { fecha_limite: { gte: fecha("2026-11-09") } }],
      });
    });
  });

  describe("esVisibleParaEstudiantes", () => {
    it("visible: ABIERTA, empresa aprobada y fecha vigente", () => {
      expect(
        esVisibleParaEstudiantes({
          estatus: EstatusVacante.ABIERTA,
          fecha_limite: fecha("2026-06-20"),
          empresa: { estatus_verificacion: "APROBADA" },
        }),
      ).toBe(true);
    });

    it("no visible: empresa no aprobada", () => {
      expect(
        esVisibleParaEstudiantes({
          estatus: EstatusVacante.ABIERTA,
          fecha_limite: fecha("2026-06-20"),
          empresa: { estatus_verificacion: "PENDIENTE" },
        }),
      ).toBe(false);
    });

    it("no visible: estatus distinto de ABIERTA", () => {
      expect(
        esVisibleParaEstudiantes({
          estatus: EstatusVacante.PAUSADA,
          fecha_limite: fecha("2026-06-20"),
          empresa: { estatus_verificacion: "APROBADA" },
        }),
      ).toBe(false);
    });

    it("no visible: fecha límite vencida", () => {
      expect(
        esVisibleParaEstudiantes({
          estatus: EstatusVacante.ABIERTA,
          fecha_limite: fecha("2026-06-01"),
          empresa: { estatus_verificacion: "APROBADA" },
        }),
      ).toBe(false);
    });

    it("visible: ABIERTA sin empresa y sin fecha límite", () => {
      expect(
        esVisibleParaEstudiantes({
          estatus: EstatusVacante.ABIERTA,
          fecha_limite: null,
        }),
      ).toBe(true);
    });
  });

  describe("RN-GEN-05 vacantes de empresas que no se muestran", () => {
    const abiertaDe = (estadoCuenta: EstadoCuenta) => ({
      estatus: EstatusVacante.ABIERTA,
      fecha_limite: fecha("2026-06-20"),
      empresa: { estatus_verificacion: "APROBADA", usuario: { estadoCuenta } },
    });

    it.each([EstadoCuenta.DESACTIVADA, EstadoCuenta.BAJA_SOLICITADA, EstadoCuenta.PENDIENTE])(
      "RN-GEN-05: no visible si la cuenta de la empresa está %s",
      (estado) => {
        expect(esVisibleParaEstudiantes(abiertaDe(estado))).toBe(false);
      },
    );

    it("RN-GEN-05: visible si la empresa aprobada tiene la cuenta activa", () => {
      expect(esVisibleParaEstudiantes(abiertaDe(EstadoCuenta.ACTIVA))).toBe(true);
    });

    it("RN-GEN-05: un usuario leído sin estadoCuenta no decide (compatibilidad con quien no lo lee)", () => {
      expect(
        esVisibleParaEstudiantes({
          estatus: EstatusVacante.ABIERTA,
          fecha_limite: null,
          empresa: { estatus_verificacion: "APROBADA", usuario: { id: 1 } },
        }),
      ).toBe(true);
    });

    it("RN-GEN-05: filtroVacanteVisibleParaEstudiantes exige ABIERTA, vigente y empresa aprobada con cuenta activa", () => {
      const ahora = new Date("2026-11-11T04:59:00.000Z");
      expect(filtroVacanteVisibleParaEstudiantes(ahora)).toEqual({
        estatus: EstatusVacante.ABIERTA,
        empresa: EMPRESA_VISIBLE,
        AND: [filtroFechaLimiteVigente(ahora)],
      });
      expect(EMPRESA_VISIBLE).toEqual({
        usuario: { estadoCuenta: EstadoCuenta.ACTIVA },
        estatus_verificacion: "APROBADA",
      });
    });
  });

  describe("esEditableCompleta", () => {
    it("no editable si está VENCIDA", () => {
      expect(
        esEditableCompleta({ estatus: EstatusVacante.VENCIDA, fecha_limite: fecha("2026-06-20") }),
      ).toBe(false);
    });

    it("no editable si está CERRADA", () => {
      expect(
        esEditableCompleta({ estatus: EstatusVacante.CERRADA, fecha_limite: fecha("2026-06-20") }),
      ).toBe(false);
    });

    it("editable si está ABIERTA y vigente", () => {
      expect(
        esEditableCompleta({ estatus: EstatusVacante.ABIERTA, fecha_limite: fecha("2026-06-20") }),
      ).toBe(true);
    });

    it("editable si está PAUSADA y vigente", () => {
      expect(
        esEditableCompleta({ estatus: EstatusVacante.PAUSADA, fecha_limite: fecha("2026-06-20") }),
      ).toBe(true);
    });

    it("no editable si está ABIERTA pero vencida", () => {
      expect(
        esEditableCompleta({ estatus: EstatusVacante.ABIERTA, fecha_limite: fecha("2026-06-01") }),
      ).toBe(false);
    });
  });

  describe("prioridadOrdenEstatus", () => {
    it("ordena ABIERTA < PAUSADA < VENCIDA < CERRADA", () => {
      expect(prioridadOrdenEstatus(EstatusVacante.ABIERTA)).toBe(0);
      expect(prioridadOrdenEstatus(EstatusVacante.PAUSADA)).toBe(1);
      expect(prioridadOrdenEstatus(EstatusVacante.VENCIDA)).toBe(2);
      expect(prioridadOrdenEstatus(EstatusVacante.CERRADA)).toBe(3);
    });
  });

  describe("etiquetaEstatusVacante", () => {
    it("traduce cada estatus a su etiqueta en español", () => {
      expect(etiquetaEstatusVacante(EstatusVacante.ABIERTA)).toBe("Abierta");
      expect(etiquetaEstatusVacante(EstatusVacante.PAUSADA)).toBe("Pausada");
      expect(etiquetaEstatusVacante(EstatusVacante.VENCIDA)).toBe("Vencida");
      expect(etiquetaEstatusVacante(EstatusVacante.CERRADA)).toBe("Cerrada");
    });

    it("devuelve el valor tal cual para un estatus desconocido", () => {
      expect(etiquetaEstatusVacante("OTRO")).toBe("OTRO");
    });
  });

  describe("ordenarVacantesPorEstatus", () => {
    it("ordena por prioridad de estatus y luego por createdAt descendente", () => {
      const vacantes = [
        { estatus: EstatusVacante.CERRADA, createdAt: new Date(2026, 0, 1) },
        { estatus: EstatusVacante.ABIERTA, createdAt: new Date(2026, 0, 1) },
        { estatus: EstatusVacante.ABIERTA, createdAt: new Date(2026, 0, 5) },
      ];
      const ordenadas = ordenarVacantesPorEstatus(vacantes);
      expect(ordenadas.map((v) => v.estatus)).toEqual([
        EstatusVacante.ABIERTA,
        EstatusVacante.ABIERTA,
        EstatusVacante.CERRADA,
      ]);
      // Entre las dos ABIERTA, primero la más reciente.
      expect(ordenadas[0].createdAt).toEqual(new Date(2026, 0, 5));
    });

    it("no muta el arreglo original", () => {
      const vacantes = [
        { estatus: EstatusVacante.CERRADA, createdAt: new Date(2026, 0, 1) },
        { estatus: EstatusVacante.ABIERTA, createdAt: new Date(2026, 0, 2) },
      ];
      const copia = [...vacantes];
      ordenarVacantesPorEstatus(vacantes);
      expect(vacantes).toEqual(copia);
    });
  });
});
