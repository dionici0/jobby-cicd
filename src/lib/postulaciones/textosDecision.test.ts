import { describe, expect, it } from "vitest";
import { EstadoCuenta, EstatusPostulacion } from "@prisma/client";
import { MENSAJES_PREDETERMINADOS, confirmacionDecision, mensajeObligatorio, tituloDecision } from "./textosDecision";
import { puedeVerContacto } from "./contactoSeleccionado";

const NOMBRES_INTERNOS = /ENVIADA|VISTA|EN_REVISION|ACEPTADA|RECHAZADA|CANCELADA/;

describe("textos de las decisiones (RN-POS-08, RN-POS-11)", () => {
    it("RN-POS-11 el mensaje solo es obligatorio al seleccionar", () => {
        expect(mensajeObligatorio(EstatusPostulacion.ACEPTADA)).toBe(true);
        expect(mensajeObligatorio(EstatusPostulacion.EN_REVISION)).toBe(false);
        expect(mensajeObligatorio(EstatusPostulacion.RECHAZADA)).toBe(false);
    });

    it("RN-POS-11 los textos predeterminados son los del spec", () => {
        expect(MENSAJES_PREDETERMINADOS.EN_REVISION).toBe("La empresa está revisando tu postulación");
        expect(MENSAJES_PREDETERMINADOS.RECHAZADA).toBe("Gracias por tu interés. En esta ocasión la empresa decidió continuar con otros candidatos");
    });

    it.each(Object.values(EstatusPostulacion))("HZ-54 ni el título ni la confirmación muestran el nombre interno de %s", (estatus) => {
        expect(tituloDecision(estatus)).not.toMatch(NOMBRES_INTERNOS);
        expect(confirmacionDecision(estatus)).not.toMatch(NOMBRES_INTERNOS);
    });
});

describe("contacto del seleccionado (RN-POS-15)", () => {
    it("RN-POS-15 la empresa dueña lo ve solo con la candidatura seleccionada y la cuenta activa", () => {
        const base = { esEmpresaDuena: true, empresaVeCandidatos: true, estatus: EstatusPostulacion.ACEPTADA, estadoCuenta: EstadoCuenta.ACTIVA };
        expect(puedeVerContacto(base)).toBe(true);
        for (const estatus of ["ENVIADA", "VISTA", "EN_REVISION", "RECHAZADA", "CANCELADA"] as const) {
            expect(puedeVerContacto({ ...base, estatus })).toBe(false);
        }
        for (const estadoCuenta of [EstadoCuenta.DESACTIVADA, EstadoCuenta.BAJA_SOLICITADA, null]) {
            expect(puedeVerContacto({ ...base, estadoCuenta })).toBe(false);
        }
        expect(puedeVerContacto({ ...base, esEmpresaDuena: false })).toBe(false);
        // RN-EMP-07 (DEC-026): una empresa que no ve a sus candidatos (suspendida) tampoco
        expect(puedeVerContacto({ ...base, empresaVeCandidatos: false })).toBe(false);
    });
});
