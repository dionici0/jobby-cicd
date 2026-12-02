import { describe, expect, it } from "vitest";
import { EstatusPostulacion } from "@prisma/client";
import {
    MOTIVO_BAJA_ESTUDIANTE, MOTIVO_CUENTA_DESACTIVADA, canceladaConLaCuenta, esCandidaturaVisibleParaEmpresa,
    estadoBotonPostular, validarMensajePostulacion,
} from "./reglasPostulacion";

const HOY = new Date("2026-09-25T12:00:00.000Z");

describe("estadoBotonPostular (RN-POS-03, RN-POS-04, HZ-66)", () => {
    const DENTRO_DE_LA_GRACIA = new Date(HOY.getTime() + 60_000);
    const FUERA_DE_LA_GRACIA = new Date(HOY.getTime() - 60_000);
    const postulacion = (estatus: EstatusPostulacion, editableHasta: Date, motivoResolucion: string | null = null) =>
        ({ estatus, editableHasta, motivoResolucion });

    it("RN-POS-03 sin postulación deja postular", () => {
        expect(estadoBotonPostular(null, HOY)).toBe("PUEDE_POSTULAR");
    });

    it("HZ-66 lo que el estudiante canceló dentro de sus 5 minutos se puede volver a enviar", () => {
        expect(estadoBotonPostular(postulacion(EstatusPostulacion.CANCELADA, DENTRO_DE_LA_GRACIA), HOY)).toBe("PUEDE_POSTULAR");
    });

    it("RN-POS-04 pasada la gracia, lo cancelado ya no se vuelve a enviar", () => {
        expect(estadoBotonPostular(postulacion(EstatusPostulacion.CANCELADA, FUERA_DE_LA_GRACIA), HOY)).toBe("CANCELADA");
    });

    it("RN-POS-04 la gracia termina justo en editableHasta, como en la acción de postular", () => {
        expect(estadoBotonPostular(postulacion(EstatusPostulacion.CANCELADA, HOY), HOY)).toBe("CANCELADA");
    });

    it.each([MOTIVO_BAJA_ESTUDIANTE, MOTIVO_CUENTA_DESACTIVADA])(
        "RN-POS-03 lo cancelado con la cuenta (%s) no se vuelve a enviar, aunque siga en la gracia",
        (motivo) => {
            expect(estadoBotonPostular(postulacion(EstatusPostulacion.CANCELADA, DENTRO_DE_LA_GRACIA, motivo), HOY))
                .toBe("CANCELADA_CON_LA_CUENTA");
        },
    );

    it.each([
        EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION,
        EstatusPostulacion.ACEPTADA, EstatusPostulacion.RECHAZADA,
    ])("RN-POS-03 una postulación %s se muestra como enviada", (estatus) => {
        expect(estadoBotonPostular(postulacion(estatus, DENTRO_DE_LA_GRACIA), HOY)).toBe("YA_POSTULADO");
        expect(estadoBotonPostular(postulacion(estatus, FUERA_DE_LA_GRACIA), HOY)).toBe("YA_POSTULADO");
    });
});

describe("esCandidaturaVisibleParaEmpresa", () => {
    const graciaVencida = new Date(HOY.getTime() - 60 * 1000);
    const enGracia = new Date(HOY.getTime() + 60 * 1000);

    it("oculta canceladas aunque haya vencido la gracia", () => {
        expect(esCandidaturaVisibleParaEmpresa({ estatus: EstatusPostulacion.CANCELADA, editableHasta: graciaVencida }, HOY)).toBe(false);
    });

    it("oculta candidaturas dentro del periodo de gracia", () => {
        expect(esCandidaturaVisibleParaEmpresa({ estatus: EstatusPostulacion.ENVIADA, editableHasta: enGracia }, HOY)).toBe(false);
    });

    it.each([
        EstatusPostulacion.ENVIADA,
        EstatusPostulacion.VISTA,
        EstatusPostulacion.EN_REVISION,
        EstatusPostulacion.ACEPTADA,
        EstatusPostulacion.RECHAZADA,
    ])("muestra %s con gracia vencida", (estatus) => {
        expect(esCandidaturaVisibleParaEmpresa({ estatus, editableHasta: graciaVencida }, HOY)).toBe(true);
    });

    it("RN-CTA-12 muestra la cancelada por la baja del estudiante si la empresa ya la tenía", () => {
        expect(esCandidaturaVisibleParaEmpresa({
            estatus: EstatusPostulacion.CANCELADA, editableHasta: graciaVencida, motivoResolucion: MOTIVO_BAJA_ESTUDIANTE, canceladaAt: HOY,
        }, HOY)).toBe(true);
    });

    it("RN-CTA-12 RN-POS-04 la cancelada por la baja dentro de la gracia sigue oculta: la empresa nunca la vio", () => {
        const creada = new Date(HOY.getTime() - 60 * 1000);
        expect(esCandidaturaVisibleParaEmpresa({
            estatus: EstatusPostulacion.CANCELADA, editableHasta: new Date(creada.getTime() + 5 * 60 * 1000),
            motivoResolucion: MOTIVO_BAJA_ESTUDIANTE, canceladaAt: creada,
        }, new Date(HOY.getTime() + 10 * 60 * 1000))).toBe(false);
    });

    it("RN-CTA-12 la cancelada por otro motivo sigue oculta", () => {
        expect(esCandidaturaVisibleParaEmpresa({
            estatus: EstatusPostulacion.CANCELADA, editableHasta: graciaVencida, motivoResolucion: MOTIVO_CUENTA_DESACTIVADA, canceladaAt: HOY,
        }, HOY)).toBe(false);
    });
});

describe("canceladaConLaCuenta (RN-POS-03)", () => {
    it.each([MOTIVO_BAJA_ESTUDIANTE, MOTIVO_CUENTA_DESACTIVADA])("RN-POS-03 la cancelada con la cuenta (%s) no se vuelve a enviar", (motivoResolucion) => {
        expect(canceladaConLaCuenta({ estatus: EstatusPostulacion.CANCELADA, motivoResolucion })).toBe(true);
    });

    it("RN-POS-03 la que el estudiante canceló en su gracia sí se puede reactivar", () => {
        expect(canceladaConLaCuenta({ estatus: EstatusPostulacion.CANCELADA, motivoResolucion: null })).toBe(false);
        expect(canceladaConLaCuenta({ estatus: EstatusPostulacion.ENVIADA, motivoResolucion: MOTIVO_BAJA_ESTUDIANTE })).toBe(false);
    });
});

describe("validarMensajePostulacion", () => {
    it("rechaza vacíos y no strings", () => {
        expect(validarMensajePostulacion("").ok).toBe(false);
        expect(validarMensajePostulacion("   ").ok).toBe(false);
        expect(validarMensajePostulacion(undefined).ok).toBe(false);
        expect(validarMensajePostulacion(123).ok).toBe(false);
    });

    it("acepta mensajes dentro del límite", () => {
        const resultado = validarMensajePostulacion("  hola  ");
        expect(resultado.ok).toBe(true);
        if (resultado.ok) expect(resultado.limpio).toBe("hola");
    });

    it("rechaza mensajes demasiado largos", () => {
        const mensaje = "a".repeat(1001);
        const resultado = validarMensajePostulacion(mensaje);
        expect(resultado.ok).toBe(false);
    });
});
