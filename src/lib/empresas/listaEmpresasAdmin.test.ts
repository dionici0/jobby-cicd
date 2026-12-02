import { describe, expect, it } from "vitest";
import {
    diasEsperando, filtroPestanaEmpresas, leerPagina, leerPestana, ordenEmpresas, PESTANAS_EMPRESAS, textoEspera,
} from "./listaEmpresasAdmin";

describe("lista de empresas del panel (HZ-18, RN-ADM-10)", () => {
    it("HZ-18 una pestaña desconocida no rompe la página: muestra «Todas»", () => {
        expect(leerPestana("OTRA")).toBe("TODAS");
        expect(leerPestana(undefined)).toBe("TODAS");
        expect(leerPestana(["PENDIENTE"])).toBe("TODAS");
        expect(leerPestana("PENDIENTE")).toBe("PENDIENTE");
    });

    it("HZ-18 hay pestaña para las empresas que no han enviado su solicitud", () => {
        expect(PESTANAS_EMPRESAS.map((pestana) => pestana.value)).toContain("SIN_ENVIAR");
        expect(leerPestana("SIN_ENVIAR")).toBe("SIN_ENVIAR");
    });

    it("RN-ADM-05 las desactivadas tienen su pestaña y no salen en las de su estado; «Todas» no filtra", () => {
        expect(leerPestana("DESACTIVADAS")).toBe("DESACTIVADAS");
        expect(filtroPestanaEmpresas("DESACTIVADAS")).toEqual({ usuario: { estadoCuenta: "DESACTIVADA" } });
        expect(filtroPestanaEmpresas("APROBADA")).toEqual({
            estatus_verificacion: "APROBADA", usuario: { estadoCuenta: { not: "DESACTIVADA" } },
        });
        expect(filtroPestanaEmpresas("TODAS")).toEqual({});
    });

    it("HZ-18 la página viene de la URL y una inválida es la primera", () => {
        expect(leerPagina("3")).toBe(3);
        for (const valor of [undefined, "0", "-2", "1.5", "abc"]) expect(leerPagina(valor)).toBe(1);
    });

    it("RN-ADM-10 «Pendientes» va de la solicitud que más espera a la más reciente; las demás, por la última edición", () => {
        expect(ordenEmpresas("PENDIENTE")).toEqual([{ solicitudEnviadaAt: { sort: "asc", nulls: "first" } }, { id: "asc" }]);
        expect(ordenEmpresas("APROBADA")).toEqual([{ updatedAt: "desc" }, { id: "desc" }]);
    });

    it("RN-ADM-10 cuenta los días de calendario de Chetumal desde el envío (DEC-061)", () => {
        // Enviada el 20 de noviembre a las 23:30 de Chetumal (04:30 UTC del 21)
        const enviada = new Date("2026-11-21T04:30:00Z");
        expect(diasEsperando(enviada, new Date("2026-11-21T05:30:00Z"))).toBe(1);
        expect(diasEsperando(enviada, new Date("2026-11-21T04:45:00Z"))).toBe(0);
        expect(diasEsperando(enviada, new Date("2026-11-24T18:00:00Z"))).toBe(4);
    });

    it("RN-ADM-10 dice cuánto lleva sin prometer plazo", () => {
        expect(textoEspera(0)).toBe("Enviada hoy");
        expect(textoEspera(1)).toBe("Lleva 1 día");
        expect(textoEspera(5)).toBe("Lleva 5 días");
    });
});
