import { describe, expect, it } from "vitest";
import { enlaceBandeja, enlaceResponder, filtroConsultas, leerFiltrosConsultas, ordenConsultas } from "./bandejaConsultas";

describe("RN-NOT-10 bandeja de consultas (DEC-056)", () => {
    it("RN-NOT-10 abre en «Pendientes»; solo «atendidas» cambia de pestaña y la página nunca es menor que 1", () => {
        expect(leerFiltrosConsultas(undefined)).toEqual({ estado: "pendientes", pagina: 1 });
        expect(leerFiltrosConsultas({ estado: "atendidas", page: "3" })).toEqual({ estado: "atendidas", pagina: 3 });
        expect(leerFiltrosConsultas({ estado: "otra", page: "-2" })).toEqual({ estado: "pendientes", pagina: 1 });
        expect(leerFiltrosConsultas({ page: "abc" })).toEqual({ estado: "pendientes", pagina: 1 });
    });

    it("RN-NOT-10 pendientes de la más antigua a la más reciente; atendidas, la última atendida primero", () => {
        expect(filtroConsultas("pendientes")).toEqual({ atendidaAt: null });
        expect(filtroConsultas("atendidas")).toEqual({ atendidaAt: { not: null } });
        expect(ordenConsultas("pendientes")).toEqual([{ createdAt: "asc" }, { id: "asc" }]);
        expect(ordenConsultas("atendidas")).toEqual([{ atendidaAt: "desc" }, { id: "desc" }]);
    });

    it("RN-NOT-10 «Responder por correo» abre el correo dirigido a quien escribió, con asunto", () => {
        expect(enlaceResponder("ana.lopez@gmail.com")).toBe("mailto:ana.lopez@gmail.com?subject=Tu%20consulta%20en%20Joby");
        // Un correo raro no puede agregar otros campos al enlace
        expect(enlaceResponder("a&cc=otro@x.com@y.com")).toBe("mailto:a%26cc%3Dotro@x.com@y.com?subject=Tu%20consulta%20en%20Joby");
    });

    it("los enlaces de la bandeja solo llevan lo que cambia", () => {
        expect(enlaceBandeja("pendientes")).toBe("/admin/consultas");
        expect(enlaceBandeja("pendientes", 2)).toBe("/admin/consultas?page=2");
        expect(enlaceBandeja("atendidas")).toBe("/admin/consultas?estado=atendidas");
        expect(enlaceBandeja("atendidas", 3)).toBe("/admin/consultas?estado=atendidas&page=3");
    });
});
