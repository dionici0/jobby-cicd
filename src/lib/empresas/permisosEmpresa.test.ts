import { describe, expect, it } from "vitest";
import { EstatusEmpresa, EstatusPostulacion } from "@prisma/client";
import {
    AVISO_EMPRESA_EN_CORRECCIONES, AVISO_EMPRESA_SUSPENDIDA, avisoEstadoEmpresa, avisoVacantesEmpresa, motivoSinPermiso,
    permisosEmpresa, plazoSuspension, yaFueAprobada,
} from "./permisosEmpresa";

const YA_APROBADA = new Date("2026-01-10T15:00:00.000Z");
const en = (estatus_verificacion: EstatusEmpresa, primeraAprobacionAt: Date | null = YA_APROBADA) => ({ estatus_verificacion, primeraAprobacionAt });

describe("permisosEmpresa (RN-EMP-01, RN-EMP-07, RN-POS-06)", () => {
    it("RN-EMP-07 sigue la tabla acordada para una empresa que ya fue aprobada (DEC-019, DEC-026, DEC-029)", () => {
        expect(permisosEmpresa(en("APROBADA"))).toEqual({
            gestionarVacantes: true, verCandidatos: true, avanzarCandidatos: true, cerrarVacante: true, seleccionar: true,
            interactuarEnComunidad: true,
        });
        expect(permisosEmpresa(en("REQUIERE_CAMBIOS"))).toEqual({
            gestionarVacantes: false, verCandidatos: true, avanzarCandidatos: true, cerrarVacante: true, seleccionar: false,
            interactuarEnComunidad: true,
        });
        expect(permisosEmpresa(en("PENDIENTE"))).toEqual({
            gestionarVacantes: false, verCandidatos: true, avanzarCandidatos: false, cerrarVacante: false, seleccionar: false,
            interactuarEnComunidad: true,
        });
        expect(permisosEmpresa(en("SUSPENDIDA"))).toEqual({
            gestionarVacantes: false, verCandidatos: false, avanzarCandidatos: false, cerrarVacante: false, seleccionar: false,
            interactuarEnComunidad: false,
        });
    });

    it.each(["SIN_ENVIAR", "PENDIENTE", "REQUIERE_CAMBIOS", "RECHAZADA"] as const)(
        "RN-EMP-07 una empresa %s que nunca fue aprobada no tiene candidatos", (estatus) => {
            const permisos = permisosEmpresa(en(estatus, null));
            expect(permisos.verCandidatos || permisos.avanzarCandidatos || permisos.cerrarVacante || permisos.seleccionar).toBe(false);
            expect(permisos.gestionarVacantes).toBe(false);
        });

    it("RN-EMP-01 crear, reabrir, extender, editar y eliminar vacantes exige empresa aprobada", () => {
        for (const estatus of Object.values(EstatusEmpresa)) {
            expect(permisosEmpresa(en(estatus)).gestionarVacantes).toBe(estatus === "APROBADA");
        }
    });

    it("DEC-047 una aprobada cuenta como ya aprobada aunque la fecha falte", () => {
        expect(yaFueAprobada(en("APROBADA", null))).toBe(true);
        expect(yaFueAprobada(en("PENDIENTE", null))).toBe(false);
    });

    it("RN-POS-06 el error dice qué puede hacer en cada estado (textos provisionales)", () => {
        expect(motivoSinPermiso(en("SUSPENDIDA"), "ver")).toMatch(/^Tu cuenta está suspendida/);
        expect(motivoSinPermiso(en("PENDIENTE"), "avanzar")).toBe("Mientras la escuela revisa tu solicitud solo puedes consultar a tus candidatos.");
        expect(motivoSinPermiso(en("REQUIERE_CAMBIOS"), "seleccionar")).toMatch(/pero no seleccionar/);
        expect(motivoSinPermiso(en("RECHAZADA", null), "ver")).toBe("Solo las empresas verificadas pueden gestionar candidatos.");
    });
});

describe("aviso neutro al estudiante (RN-EMP-17)", () => {
    it.each(["ENVIADA", "VISTA", "EN_REVISION"] as const)("RN-EMP-17 una postulación %s ve el aviso según el estado de la empresa", (estatusPostulacion) => {
        const aviso = (estatusEmpresa: EstatusEmpresa) => avisoEstadoEmpresa({ estatusEmpresa, cuentaActiva: true, estatusPostulacion });
        expect(aviso("REQUIERE_CAMBIOS")).toBe(AVISO_EMPRESA_EN_CORRECCIONES);
        // DEC-029: en revisión tras reenviar sus correcciones, el mismo aviso
        expect(aviso("PENDIENTE")).toBe(AVISO_EMPRESA_EN_CORRECCIONES);
        expect(aviso("SUSPENDIDA")).toBe(AVISO_EMPRESA_SUSPENDIDA);
        expect(aviso("APROBADA")).toBeNull();
    });

    it("RN-EMP-17 los textos son los del spec y nunca llevan un motivo", () => {
        expect(AVISO_EMPRESA_EN_CORRECCIONES).toBe("La empresa está actualizando su información con la UT. Por ahora la vacante no recibe postulaciones; tu postulación sigue activa.");
        expect(AVISO_EMPRESA_SUSPENDIDA).toBe("La empresa no está disponible por ahora. Si no se resuelve en 30 días, tu postulación se cerrará y te avisaremos.");
    });

    it.each(["ACEPTADA", "RECHAZADA", "CANCELADA"] as const)("RN-EMP-17 una postulación %s ya tiene respuesta: sin aviso", (estatusPostulacion) => {
        expect(avisoEstadoEmpresa({ estatusEmpresa: "SUSPENDIDA", cuentaActiva: true, estatusPostulacion })).toBeNull();
    });

    it("RN-CTA-11 si la cuenta de la empresa está desactivada, manda la desactivación: sin aviso", () => {
        expect(avisoEstadoEmpresa({ estatusEmpresa: "SUSPENDIDA", cuentaActiva: false, estatusPostulacion: EstatusPostulacion.ENVIADA })).toBeNull();
    });
});

describe("avisos de la empresa (HZ-54)", () => {
    it("HZ-54 «Mis Vacantes» dice lo que pasa en cada estado y ya no dice «siendo revisada» a la suspendida", () => {
        expect(avisoVacantesEmpresa(en("APROBADA"))).toBeNull();
        expect(avisoVacantesEmpresa(en("SUSPENDIDA"))?.texto).toMatch(/no puedes ver a tus candidatos. Si la suspensión no se levanta en 30 días/);
        // B9 de la revisión: pasado el día 30, «Mis Vacantes» dice lo mismo que el panel
        const suspendidaAt = new Date("2026-11-02T04:30:00.000Z");
        expect(avisoVacantesEmpresa({ ...en("SUSPENDIDA"), suspendidaAt }, new Date("2026-12-02T15:00:00.000Z"))?.texto)
            .toMatch(/La suspensión cumplió 30 días: tus vacantes se cierran/);
        expect(avisoVacantesEmpresa(en("REQUIERE_CAMBIOS"))?.texto).toMatch(/rechazarlos o cerrar una vacante, pero no seleccionar/);
        expect(avisoVacantesEmpresa(en("REQUIERE_CAMBIOS", null))?.texto).toMatch(/Podrás publicar vacantes/);
        expect(avisoVacantesEmpresa(en("PENDIENTE"))?.texto).toMatch(/solo puedes consultar a tus candidatos/);
        expect(avisoVacantesEmpresa(en("RECHAZADA", null))?.texto).toMatch(/Centro de ayuda/);
        for (const estatus of Object.values(EstatusEmpresa)) {
            expect(avisoVacantesEmpresa(en(estatus))?.texto ?? "").not.toMatch(/siendo revisada/);
        }
    });

    it("RN-EMP-09 el panel de la suspendida dice el día del cierre y, pasado, que ya se cerraron (DEC-061)", () => {
        // Suspendida el 1 de noviembre a las 23:30 de Chetumal (2 de noviembre en UTC)
        const suspendidaAt = new Date("2026-11-02T04:30:00.000Z");
        expect(plazoSuspension(suspendidaAt, new Date("2026-11-20T12:00:00.000Z"))).toBe(
            "Si la suspensión sigue el 1 de diciembre de 2026, ese día se cerrarán tus vacantes y Joby avisará a cada candidato en proceso.");
        expect(plazoSuspension(suspendidaAt, new Date("2026-12-01T15:00:00.000Z"))).toBe("La suspensión cumplió 30 días: tus vacantes se cierran y Joby avisa a cada candidato en proceso.");
        expect(plazoSuspension(null)).toMatch(/^Si la suspensión no se levanta en 30 días/);
    });
});
