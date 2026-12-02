import { describe, expect, it } from "vitest";
import { EstatusEmpresa } from "@prisma/client";
import {
    TRANSICIONES_PERMITIDAS,
    accionesAdminEmpresa,
    empresaEditaPerfilPublico,
    empresaEditable,
    esTransicionValida,
    exigePerfilPublicoCompleto,
} from "./transicionesEmpresa";

describe("transicionesEmpresa", () => {
    const estados = Object.values(EstatusEmpresa);
    const actores = ["EMPRESA", "ADMIN"] as const;
    // RN-EMP-04 (DEC-016, DEC-022, DEC-047, DEC-063): ninguna reactivación deja a la empresa en revisión
    const matrizAcordada = [
        "EMPRESA:SIN_ENVIAR:PENDIENTE",
        "EMPRESA:REQUIERE_CAMBIOS:PENDIENTE",
        "ADMIN:PENDIENTE:REQUIERE_CAMBIOS",
        "ADMIN:PENDIENTE:APROBADA",
        "ADMIN:PENDIENTE:RECHAZADA",
        "ADMIN:APROBADA:REQUIERE_CAMBIOS",
        "ADMIN:APROBADA:SUSPENDIDA",
        "ADMIN:REQUIERE_CAMBIOS:SUSPENDIDA",
        "ADMIN:SUSPENDIDA:APROBADA",
        "ADMIN:SUSPENDIDA:REQUIERE_CAMBIOS",
        "ADMIN:RECHAZADA:REQUIERE_CAMBIOS",
    ];

    it.each(actores)("RN-EMP-04 comprueba toda la matriz para %s", (actor) => {
        for (const desde of estados) {
            for (const hacia of estados) {
                expect(esTransicionValida(desde, hacia, actor)).toBe(
                    matrizAcordada.includes(`${actor}:${desde}:${hacia}`),
                );
            }
        }
    });

    it("RN-EMP-04 rechaza transiciones no permitidas", () => {
        expect(esTransicionValida("SIN_ENVIAR", "APROBADA", "EMPRESA")).toBe(false);
        expect(esTransicionValida("PENDIENTE", "APROBADA", "EMPRESA")).toBe(false);
        expect(esTransicionValida("RECHAZADA", "APROBADA", "ADMIN")).toBe(false);
        // DEC-016: ninguna reactivación deja a la empresa en revisión, donde no podría subir otra CSF
        expect(esTransicionValida("RECHAZADA", "PENDIENTE", "ADMIN")).toBe(false);
        expect(esTransicionValida("SUSPENDIDA", "PENDIENTE", "ADMIN")).toBe(false);
        // DEC-047: no se rechaza fuera de revisión ni se suspende en revisión
        expect(esTransicionValida("REQUIERE_CAMBIOS", "RECHAZADA", "ADMIN")).toBe(false);
        expect(esTransicionValida("PENDIENTE", "SUSPENDIDA", "ADMIN")).toBe(false);
    });

    it("RN-EMP-13 en revisión la empresa no edita; sí antes de enviar y en correcciones (DEC-016)", () => {
        expect(empresaEditable(EstatusEmpresa.SIN_ENVIAR)).toBe(true);
        expect(empresaEditable(EstatusEmpresa.REQUIERE_CAMBIOS)).toBe(true);
        expect(empresaEditable(EstatusEmpresa.PENDIENTE)).toBe(false);
        expect(empresaEditaPerfilPublico(EstatusEmpresa.PENDIENTE)).toBe(false);
        expect(empresaEditable(EstatusEmpresa.APROBADA)).toBe(false);
        expect(empresaEditable(EstatusEmpresa.RECHAZADA)).toBe(false);
        expect(empresaEditable(EstatusEmpresa.SUSPENDIDA)).toBe(false);
    });

    it("RN-EMP-11 la aprobada edita su perfil público, pero no sus datos de verificación (DEC-017)", () => {
        expect(estados.filter(empresaEditaPerfilPublico)).toEqual(["SIN_ENVIAR", "REQUIERE_CAMBIOS", "APROBADA"]);
        expect(empresaEditable(EstatusEmpresa.APROBADA)).toBe(false);
        expect(empresaEditaPerfilPublico(EstatusEmpresa.RECHAZADA)).toBe(false);
        expect(empresaEditaPerfilPublico(EstatusEmpresa.SUSPENDIDA)).toBe(false);
    });

    it("RN-EMP-11 solo a la aprobada se le exigen logo, descripción y una foto (DEC-017, DEC-070)", () => {
        expect(estados.filter(exigePerfilPublicoCompleto)).toEqual(["APROBADA"]);
    });

    it("RN-EMP-04 incluye exactamente once transiciones acordadas", () => {
        expect(TRANSICIONES_PERMITIDAS).toHaveLength(11);
    });
});

describe("accionesAdminEmpresa (RN-ADM-03, DEC-047, DEC-063)", () => {
    const empresa = (estatus: EstatusEmpresa, cambios: Partial<{ primeraAprobacionAt: Date | null; estatusAntesDeSuspension: EstatusEmpresa | null }> = {}) => ({
        estatus_verificacion: estatus, primeraAprobacionAt: null, estatusAntesDeSuspension: null, ...cambios,
    });
    const nada = { pedirCorreccion: false, rechazar: false, aprobar: false, pedirCambiosAprobada: false, suspender: false, reactivarHacia: null };

    it("RN-ADM-03 en revisión: pedir correcciones, rechazar y aprobar; sin enviar: nada", () => {
        expect(accionesAdminEmpresa(empresa("PENDIENTE"))).toEqual({ ...nada, pedirCorreccion: true, rechazar: true, aprobar: true });
        // DEC-047: una en revisión que ya fue aprobada tampoco se suspende directo
        expect(accionesAdminEmpresa(empresa("PENDIENTE", { primeraAprobacionAt: new Date() })).suspender).toBe(false);
        expect(accionesAdminEmpresa(empresa("SIN_ENVIAR"))).toEqual(nada);
    });

    it("RN-EMP-19 DEC-084 a una empresa en revisión que ya fue aprobada no se le rechaza: tiene vacantes y candidatos", () => {
        expect(accionesAdminEmpresa(empresa("PENDIENTE", { primeraAprobacionAt: new Date() }))).toEqual({ ...nada, pedirCorreccion: true, aprobar: true });
    });

    it("RN-ADM-03 aprobada: pedir nuevos cambios y suspender", () => {
        expect(accionesAdminEmpresa(empresa("APROBADA", { primeraAprobacionAt: new Date() }))).toEqual({ ...nada, pedirCambiosAprobada: true, suspender: true });
    });

    it("RN-ADM-03 en correcciones solo se suspende si ya había sido aprobada (DEC-047)", () => {
        expect(accionesAdminEmpresa(empresa("REQUIERE_CAMBIOS"))).toEqual(nada);
        expect(accionesAdminEmpresa(empresa("REQUIERE_CAMBIOS", { primeraAprobacionAt: new Date() }))).toEqual({ ...nada, suspender: true });
    });

    it("RN-EMP-10 la suspendida vuelve a su estado de origen; la rechazada, a correcciones (DEC-022, DEC-063)", () => {
        expect(accionesAdminEmpresa(empresa("SUSPENDIDA", { estatusAntesDeSuspension: "APROBADA" })).reactivarHacia).toBe("APROBADA");
        expect(accionesAdminEmpresa(empresa("SUSPENDIDA", { estatusAntesDeSuspension: "REQUIERE_CAMBIOS" })).reactivarHacia).toBe("REQUIERE_CAMBIOS");
        // Datos anteriores sin origen guardado: antes solo se suspendía desde APROBADA
        expect(accionesAdminEmpresa(empresa("SUSPENDIDA")).reactivarHacia).toBe("APROBADA");
        expect(accionesAdminEmpresa(empresa("RECHAZADA"))).toEqual({ ...nada, reactivarHacia: "REQUIERE_CAMBIOS" });
    });
});
