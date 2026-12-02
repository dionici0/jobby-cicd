import { describe, expect, it } from "vitest";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";
import { consultaCatalogo, filtroCatalogoVacantes, leerFiltrosCatalogo } from "./catalogo";

describe("catálogo de vacantes compartido por /vacantes y /m/vacantes (DEC-095)", () => {
    it("lee los filtros de la URL e ignora valores desconocidos y páginas inválidas", () => {
        expect(leerFiltrosCatalogo({ q: "  dev  ", modalidad: "REMOTO", tipo_contrato: "ESTADIA", page: "3" }))
            .toEqual({ q: "dev", modalidad: "REMOTO", tipoContrato: "ESTADIA", pagina: 3 });
        expect(leerFiltrosCatalogo({ modalidad: "LUNAR", tipo_contrato: "FREELANCE", page: "-2" }))
            .toEqual({ q: "", modalidad: undefined, tipoContrato: undefined, pagina: 1 });
        expect(leerFiltrosCatalogo({ page: "abc" }).pagina).toBe(1);
    });

    it("RN-VAC-04 RN-GEN-05 la visibilidad va primero y la búsqueda y los filtros no la pisan", () => {
        const where = filtroCatalogoVacantes({ q: "dev", modalidad: "HIBRIDO", tipoContrato: "MEDIO_TIEMPO", pagina: 1 });
        const condiciones = where.AND as object[];
        expect(condiciones[0]).toMatchObject({ estatus: "ABIERTA", empresa: EMPRESA_VISIBLE });
        expect(condiciones).toHaveLength(4);
        expect(condiciones).toContainEqual({ modalidad: "HIBRIDO" });
        expect(condiciones).toContainEqual({ tipo_contrato: "MEDIO_TIEMPO" });
    });

    it("sin búsqueda ni filtros, solo la visibilidad", () => {
        expect(filtroCatalogoVacantes({ q: "", pagina: 1 }).AND).toHaveLength(1);
    });

    it("arma la consulta de la URL con los filtros activos y sin `page` en la primera página", () => {
        const filtros = { q: "café", modalidad: "REMOTO" as const, tipoContrato: undefined, pagina: 2 };
        expect(consultaCatalogo(filtros)).toBe("?q=caf%C3%A9&modalidad=REMOTO&page=2");
        expect(consultaCatalogo(filtros, 1)).toBe("?q=caf%C3%A9&modalidad=REMOTO");
        expect(consultaCatalogo({ q: "", pagina: 1 })).toBe("");
    });
});
