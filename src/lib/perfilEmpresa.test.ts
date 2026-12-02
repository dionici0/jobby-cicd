import { describe, expect, it } from "vitest";
import { EstatusEmpresa } from "@prisma/client";
import { calcularProgresoEmpresa, faltantesDelExpediente, faltantesParaAprobar, type EmpresaParaProgreso } from "./perfilEmpresa";

const empresaCompleta: EmpresaParaProgreso = {
    razon_social: "Empresa de Prueba S.A. de C.V.",
    rfc: "EPT010101AAA",
    estado: "Quintana Roo",
    municipio: "Othón P. Blanco",
    contactoAutorizado: true,
    descripcion: "Descripción de la empresa.",
    logo_url: "data:image/png;base64,logo",
    fotos_empresa: ["data:image/png;base64,foto"],
};

describe("calcularProgresoEmpresa", () => {
    it("no permite completar el progreso sin una constancia fiscal", () => {
        const resultado = calcularProgresoEmpresa({
            ...empresaCompleta,
            estatus_verificacion: EstatusEmpresa.SIN_ENVIAR,
        });

        expect(resultado.progreso).toBe(90);
        expect(resultado.faltantes).toContain("Constancia fiscal en PDF (+10%)");
    });

    it("considera completo el expediente cuando ya se adjuntó la constancia", () => {
        const resultado = calcularProgresoEmpresa({
            ...empresaCompleta,
            constanciaFiscalLista: true,
            estatus_verificacion: EstatusEmpresa.SIN_ENVIAR,
        });

        expect(resultado.progreso).toBe(100);
        expect(resultado.faltantes).toEqual([]);
    });

    it("no completa el expediente si falta la declaración de autorización del contacto", () => {
        const resultado = calcularProgresoEmpresa({
            ...empresaCompleta,
            contactoAutorizado: false,
            constanciaFiscalLista: true,
            estatus_verificacion: EstatusEmpresa.SIN_ENVIAR,
        });

        expect(resultado.progreso).toBe(90);
        expect(resultado.faltantes).toContain("Autorización para gestionar vacantes (+10%)");
    });

    it("mantiene completos los perfiles aprobados previos a este requisito", () => {
        const resultado = calcularProgresoEmpresa({
            ...empresaCompleta,
            estatus_verificacion: EstatusEmpresa.APROBADA,
        });

        expect(resultado.progreso).toBe(100);
        expect(resultado.faltantesAlerta).toEqual([]);
    });
});

describe("requisitos para aprobar (RN-EMP-03, DEC-028)", () => {
    it("RN-EMP-03 una empresa nueva arranca en 5 %: la ubicación solo cuenta si la eligió (HZ-51)", () => {
        const nueva = { razon_social: null, rfc: null, estado: null, municipio: null, descripcion: null, logo_url: null, fotos_empresa: [] };
        const resultado = calcularProgresoEmpresa(nueva);
        expect(resultado.progreso).toBe(5);
        expect(resultado.faltantes).toContain("Ubicación (+10%)");
    });

    it("RN-EMP-03 aprobar exige lo mismo que enviar y la CSF validada", () => {
        expect(faltantesParaAprobar(empresaCompleta, true)).toEqual([]);
        expect(faltantesParaAprobar(empresaCompleta, false)).toEqual(["Constancia fiscal validada"]);
        expect(faltantesParaAprobar({ ...empresaCompleta, logo_url: null, descripcion: "", fotos_empresa: [], estado: null }, true))
            .toEqual(["Ubicación", "Descripción de la empresa", "Logo de la empresa", "Fotos de instalaciones"]);
    });

    it("RN-EMP-03 sin el contacto autorizado tampoco se aprueba, aunque la empresa estuviera aprobada antes", () => {
        expect(faltantesParaAprobar({ ...empresaCompleta, contactoAutorizado: false }, true)).toEqual(["Autorización del contacto"]);
    });
});

describe("el «!» del admin (DEC-091)", () => {
    it("DEC-091 a una completa no le falta nada; la constancia no cuenta (tiene su propia revisión)", () => {
        expect(faltantesDelExpediente(empresaCompleta)).toEqual([]);
    });

    it("DEC-091 en una aprobada no da por hecho el contacto autorizado: dice lo que le falta, como al enviar", () => {
        const aprobadaIncompleta = { ...empresaCompleta, estatus_verificacion: "APROBADA" as const, contactoAutorizado: false, logo_url: null };
        expect(faltantesDelExpediente(aprobadaIncompleta)).toEqual(["Autorización del contacto", "Logo de la empresa"]);
        // La barra de la empresa sí la da por hecha, porque ya fue aprobada
        expect(calcularProgresoEmpresa(aprobadaIncompleta).faltantesAlerta).toEqual(["Logo de la empresa"]);
    });
});
