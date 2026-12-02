import { describe, expect, it } from "vitest";
import { EstadoCuenta, EstatusEmpresa } from "@prisma/client";
import { SELECT_EMPRESA_HISTORIAL, empresaEnHistorial, empresaEnHistorialParaApp } from "./empresaEnHistorial";

const empresa = {
    id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png",
    estatus_verificacion: EstatusEmpresa.APROBADA, usuario: { estadoCuenta: EstadoCuenta.ACTIVA },
};

describe("empresa en el historial (RN-GEN-05)", () => {
    it("RN-GEN-05 lee solo lo que el historial muestra y lo que decide si se muestra", () => {
        expect(SELECT_EMPRESA_HISTORIAL).toEqual({
            id: true, nombre_comercial: true, logo_url: true,
            estatus_verificacion: true, usuario: { select: { estadoCuenta: true } },
        });
    });

    it("RN-GEN-05 una empresa activa y aprobada conserva nombre y logo", () => {
        expect(empresaEnHistorial(empresa)).toEqual({
            id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png",
            estatus_verificacion: EstatusEmpresa.APROBADA, disponible: true,
        });
    });

    it.each([
        { caso: "desactivada", cambios: { usuario: { estadoCuenta: EstadoCuenta.DESACTIVADA } } },
        { caso: "con baja solicitada", cambios: { usuario: { estadoCuenta: EstadoCuenta.BAJA_SOLICITADA } } },
        { caso: "suspendida", cambios: { estatus_verificacion: EstatusEmpresa.SUSPENDIDA } },
        { caso: "sin cuenta", cambios: { usuario: null } },
    ])("RN-GEN-05 una empresa $caso aparece como Usuario no disponible, sin logo", ({ cambios }) => {
        expect(empresaEnHistorial({ ...empresa, ...cambios })).toMatchObject({
            id: 4, nombre_comercial: "Usuario no disponible", logo_url: null, disponible: false,
        });
    });

    it("RN-GEN-05 la app recibe la misma máscara, sin el estatus de verificación", () => {
        expect(empresaEnHistorialParaApp({ ...empresa, usuario: { estadoCuenta: EstadoCuenta.DESACTIVADA } })).toEqual({
            id: 4, nombre_comercial: "Usuario no disponible", logo_url: null, disponible: false,
        });
        expect(empresaEnHistorialParaApp(empresa)).toEqual({
            id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png", disponible: true,
        });
    });

    it("HZ-133 en la web, un logo guardado en base64 va por su dirección; la app lo sigue recibiendo tal cual", () => {
        const guardado = `data:image/png;base64,${Buffer.from("logo").toString("base64")}`;
        expect(empresaEnHistorial({ ...empresa, logo_url: guardado }).logo_url).toMatch(/^\/api\/imagenes\/empresa\/[^/]+\/logo\?v=/);
        expect(empresaEnHistorialParaApp({ ...empresa, logo_url: guardado }).logo_url).toBe(guardado);
    });
});
