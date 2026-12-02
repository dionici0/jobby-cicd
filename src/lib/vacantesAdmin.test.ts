import { describe, expect, it } from "vitest";
import { EstatusVacante } from "@prisma/client";
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { ESTADO_CATALOGO, aFilaVacanteAdmin, filtroVacantesAdmin, leerFiltrosVacantesAdmin } from "./vacantesAdmin";

const ahora = new Date("2026-11-17T18:00:00Z");

describe("filtroVacantesAdmin (RN-ADM-06)", () => {
    it("RN-ADM-06 sin filtros trae las vacantes de todas las empresas", () => {
        expect(filtroVacantesAdmin({}, ahora)).toEqual({});
    });

    it("RN-ADM-06 filtra por empresa y por estado a la vez", () => {
        expect(filtroVacantesAdmin({ empresaId: 4, estado: EstatusVacante.PAUSADA }, ahora)).toEqual({
            AND: [{ empresaId: 4 }, { estatus: EstatusVacante.PAUSADA }],
        });
    });

    it("RN-ADM-06 «Visibles en el catálogo» usa la misma función que el catálogo y la tarjeta (DEC-046)", () => {
        expect(filtroVacantesAdmin({ estado: ESTADO_CATALOGO }, ahora)).toEqual({ AND: [filtroVacanteVisibleParaEstudiantes(ahora)] });
    });
});

describe("búsqueda por texto (RN-ADM-06, PM 2026-11-29)", () => {
    it("RN-ADM-06 busca en el título o en el nombre de la empresa, sin distinguir mayúsculas", () => {
        expect(filtroVacantesAdmin({ q: "barista" }, ahora)).toEqual({ AND: [{ OR: [
            { titulo: { contains: "barista", mode: "insensitive" } },
            { empresa: { nombre_comercial: { contains: "barista", mode: "insensitive" } } },
        ] }] });
    });

    it("RN-ADM-06 se combina con la empresa y el estado", () => {
        const filtro = filtroVacantesAdmin({ empresaId: 4, estado: EstatusVacante.ABIERTA, q: "cocina" }, ahora);
        expect(filtro.AND).toHaveLength(3);
    });

    it("RN-ADM-06 lee el texto sin espacios de más, con 100 caracteres como máximo; lo vacío o repetido no filtra", () => {
        expect(leerFiltrosVacantesAdmin({ q: "  Café Bacalar  " }).q).toBe("Café Bacalar");
        expect(leerFiltrosVacantesAdmin({ q: "x".repeat(150) }).q).toHaveLength(100);
        expect(leerFiltrosVacantesAdmin({ q: "   " }).q).toBeUndefined();
        // ?q=a&q=b llega como lista: no truena
        expect(leerFiltrosVacantesAdmin({ q: ["a", "b"] }).q).toBeUndefined();
    });
});

describe("leerFiltrosVacantesAdmin", () => {
    it("lee empresa, estado y página válidos", () => {
        expect(leerFiltrosVacantesAdmin({ empresa: "4", estado: "VENCIDA", page: "3" })).toEqual({ empresaId: 4, estado: "VENCIDA", pagina: 3 });
        expect(leerFiltrosVacantesAdmin({ estado: ESTADO_CATALOGO })).toMatchObject({ estado: ESTADO_CATALOGO, pagina: 1 });
    });

    it("ignora lo que no es válido", () => {
        expect(leerFiltrosVacantesAdmin({ empresa: "abc", estado: "BORRADA", page: "-2" })).toEqual({ empresaId: undefined, estado: undefined, pagina: 1 });
        expect(leerFiltrosVacantesAdmin({ empresa: "99999999999999999999", page: "Infinity" })).toEqual({ empresaId: undefined, estado: undefined, pagina: 1 });
        expect(leerFiltrosVacantesAdmin(undefined)).toEqual({ empresaId: undefined, estado: undefined, pagina: 1 });
    });
});

describe("aFilaVacanteAdmin (RN-VAC-12)", () => {
    const fila = {
        id: 3, titulo: "Prácticas", estatus: EstatusVacante.VENCIDA, fecha_limite: new Date("2026-11-10T00:00:00Z"),
        createdAt: new Date("2026-10-01T15:00:00Z"), procesoConcluidoAt: null, causaConclusion: null,
        empresa: { id: 4, nombre_comercial: "Empresa Uno" }, _count: { postulaciones: 2 },
    };

    it("RN-VAC-12 una vacante sin concluir se puede retirar, aunque esté vencida (PM, 2026-11-17)", () => {
        expect(aFilaVacanteAdmin(fila, new Map())).toMatchObject({
            id: 3, etiquetaEstatus: "Vencida", empresa: { id: 4, nombre: "Empresa Uno" }, pendientes: 2, retirable: true, retiro: null,
        });
    });

    it("RN-VAC-12 una vacante concluida no se puede retirar; si la retiró la escuela, lleva el motivo", () => {
        const retirada = { ...fila, estatus: EstatusVacante.CERRADA, procesoConcluidoAt: ahora, causaConclusion: "RETIRADA_ESCUELA" };
        expect(aFilaVacanteAdmin(retirada, new Map([[3, "Pedía un pago"]]))).toMatchObject({ retirable: false, retiro: { motivo: "Pedía un pago" } });
        const cerrada = { ...retirada, causaConclusion: "CANCELADA_EMPRESA" };
        expect(aFilaVacanteAdmin(cerrada, new Map())).toMatchObject({ retirable: false, retiro: null });
    });
});
