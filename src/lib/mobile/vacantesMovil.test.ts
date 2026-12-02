import { describe, expect, it } from "vitest";
import { EstadoCuenta, EstatusEmpresa, EstatusVacante } from "@prisma/client";
import { aTarjetaVacanteMovil, publicadaRelativa, recibePostulaciones, type VacanteLeidaMovil } from "./vacantesMovil";

// 1 de diciembre de 2026 a las 10:00 de Chetumal (UTC-5)
const AHORA = new Date("2026-12-01T15:00:00.000Z");

function vacante(extra: Partial<VacanteLeidaMovil> = {}): VacanteLeidaMovil {
    return {
        id: 7, titulo: "Barista", descripcion: "Café de especialidad", modalidad: "PRESENCIAL", tipo_contrato: "MEDIO_TIEMPO",
        horario: null, municipio: "Bacalar", estado: "Quintana Roo", sueldo_min: 6000, sueldo_max: 8000,
        habilidades_req: [], idiomas_req: [], fecha_limite: new Date("2026-12-15T00:00:00.000Z"),
        estatus: EstatusVacante.ABIERTA, procesoConcluidoAt: null, createdAt: new Date("2026-11-29T18:00:00.000Z"),
        empresa: { id: 2, nombre_comercial: "Café Bacalar", logo_url: "data:image/png;base64,AAAA", estatus_verificacion: EstatusEmpresa.APROBADA, usuario: { estadoCuenta: EstadoCuenta.ACTIVA } },
        ...extra,
    } as VacanteLeidaMovil;
}

describe("vacantes en la app (DEC-095)", () => {
    it("HZ-118 «publicada» cuenta días de Chetumal: hoy, ayer, hace N días o la fecha", () => {
        expect(publicadaRelativa(new Date("2026-12-01T06:00:00.000Z"), AHORA)).toBe("Hoy");
        // 30 de noviembre a las 22:00 de Chetumal, aunque en UTC ya sea 1 de diciembre
        expect(publicadaRelativa(new Date("2026-12-01T03:00:00.000Z"), AHORA)).toBe("Ayer");
        expect(publicadaRelativa(new Date("2026-11-28T15:00:00.000Z"), AHORA)).toBe("Hace 3 días");
        expect(publicadaRelativa(new Date("2026-10-01T15:00:00.000Z"), AHORA)).toMatch(/1 oct 2026/);
    });

    it("HZ-133 RN-GEN-04 la tarjeta lleva el id ofuscado, el logo por su dirección y la fecha límite guardada", () => {
        const tarjeta = aTarjetaVacanteMovil(vacante(), true, AHORA);
        expect(tarjeta.hash).not.toBe("7");
        expect(tarjeta.logo).toMatch(/^\/api\/imagenes\/empresa\/[^/]+\/logo\?v=/);
        expect(tarjeta).toMatchObject({ empresaNombre: "Café Bacalar", modalidad: "Presencial", contrato: "Medio tiempo", sueldo: "$6,000 - $8,000", ubicacion: "Bacalar, Quintana Roo", yaPostulado: true });
        expect(tarjeta.cierre).toMatch(/15 dic 2026/);
    });

    it("RN-GEN-05 una empresa que ya no se muestra sale como «Usuario no disponible», sin logo", () => {
        const base = vacante();
        const tarjeta = aTarjetaVacanteMovil(vacante({ empresa: { ...base.empresa, usuario: { estadoCuenta: EstadoCuenta.DESACTIVADA } } }), false, AHORA);
        expect(tarjeta.empresaNombre).toBe("Usuario no disponible");
        expect(tarjeta.logo).toBeNull();
    });

    it("RN-VAC-02 recibe postulaciones solo abierta, vigente, con la empresa visible y sin proceso concluido", () => {
        const base = vacante();
        expect(recibePostulaciones(base, AHORA)).toBe(true);
        expect(recibePostulaciones(vacante({ estatus: EstatusVacante.PAUSADA }), AHORA)).toBe(false);
        expect(recibePostulaciones(vacante({ fecha_limite: new Date("2026-11-30T00:00:00.000Z") }), AHORA)).toBe(false);
        expect(recibePostulaciones(vacante({ procesoConcluidoAt: AHORA }), AHORA)).toBe(false);
        expect(recibePostulaciones(vacante({ empresa: { ...base.empresa, estatus_verificacion: EstatusEmpresa.SUSPENDIDA } }), AHORA)).toBe(false);
    });
});
