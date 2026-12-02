import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ experiencias: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { experienciaEstudiante: { findMany: mocks.experiencias } } }));

import {
    aplicarRetoques, experienciaParaCV, experienciasDelCV, retoquesDelEditor, retoquesGuardados, type ExperienciaCV,
} from "./experienciasMagicCV";

const INICIO = new Date("2025-01-15T00:00:00Z");
const FIN = new Date("2025-08-15T00:00:00Z");
const fila = (cambios: Record<string, unknown> = {}) => ({
    id: 7, puestoFuncion: "Auxiliar de cocina", empresaNombreExterno: null, empresa: { nombre_comercial: "Hotel Caribe" },
    fechaInicio: INICIO, fechaFin: FIN, esActual: false,
    actividades: "- Preparar la línea fría\n• Inventario semanal\n\n", aportacionLogro: "Bajé la merma 10%",
    ...cambios,
});
const delPerfil = (cambios: Record<string, unknown> = {}): ExperienciaCV => experienciaParaCV(fila(cambios));
/** Lo que manda el editor: la experiencia como la ve, con lo que el estudiante cambió. */
const enviada = (cambios: Partial<ExperienciaCV> = {}) => ({ ...delPerfil(), ...cambios });

beforeEach(() => vi.resetAllMocks());

describe("Magic Resume con las experiencias de «Mi Perfil» (HZ-124)", () => {
    it("HZ-124 toma puesto, empresa, fechas y una viñeta por renglón de las actividades y del logro", () => {
        expect(delPerfil()).toEqual({
            id: 7, puesto: "Auxiliar de cocina", empresa: "Hotel Caribe",
            logros: ["Preparar la línea fría", "Inventario semanal", "Bajé la merma 10%"],
            fechaInicio: INICIO, fechaFin: FIN,
        });
    });

    it("HZ-124 la empresa escrita a mano manda sobre la registrada, y el trabajo actual no tiene fecha de fin", () => {
        expect(delPerfil({ empresaNombreExterno: "Taller Pech", empresa: null, esActual: true })).toMatchObject({ empresa: "Taller Pech", fechaFin: null });
    });

    it("HZ-124 lee solo las del perfil (como la copia al postular), de la más reciente a la más vieja", async () => {
        mocks.experiencias.mockResolvedValue([fila()]);
        await experienciasDelCV(3, null);
        expect(mocks.experiencias).toHaveBeenCalledWith(expect.objectContaining({
            where: { estudianteId: 3, postulacionId: null }, orderBy: [{ fechaInicio: "desc" }, { id: "desc" }],
        }));
    });

    it("HZ-124 sin cambios no se guarda ningún retoque, aunque el editor mande todas las experiencias", () => {
        expect(retoquesDelEditor([enviada()], [delPerfil()], {})).toEqual({});
    });

    it("HZ-124 se guarda solo el campo que cambió, y el CV lo muestra sin tocar el perfil", () => {
        const retoques = retoquesDelEditor([enviada({ puesto: "Cocinero de línea" })], [delPerfil()], {});
        expect(Object.keys(retoques["7"])).toEqual(["puesto"]);

        const [cv] = aplicarRetoques([delPerfil()], { retoquesExperiencias: retoques });
        expect(cv).toMatchObject({ puesto: "Cocinero de línea", empresa: "Hotel Caribe", logros: delPerfil().logros });
    });

    it("HZ-124 si después cambia ese campo en «Mi Perfil», el CV muestra lo nuevo del perfil", () => {
        const retoques = retoquesDelEditor([enviada({ puesto: "Cocinero de línea", logros: ["Línea fría"] })], [delPerfil()], {});
        const perfilNuevo = delPerfil({ puestoFuncion: "Jefe de partida" });

        const [cv] = aplicarRetoques([perfilNuevo], { retoquesExperiencias: retoques });
        // El puesto ya no es el que retocó; las viñetas del perfil no cambiaron, así que su retoque sigue
        expect(cv).toMatchObject({ puesto: "Jefe de partida", logros: ["Línea fría"] });
    });

    it("HZ-124 volver a dejarla como en el perfil borra el retoque", () => {
        const previos = retoquesDelEditor([enviada({ puesto: "Cocinero de línea" })], [delPerfil()], {});
        expect(retoquesDelEditor([enviada()], [delPerfil()], previos)).toEqual({});
    });

    it("HZ-124 las actividades largas sin retocar no se recortan: el CV muestra el perfil completo", () => {
        const larga = "x".repeat(3000);
        const perfil = delPerfil({ actividades: larga });
        const retoques = retoquesDelEditor([{ ...perfil }], [perfil], {});
        expect(retoques).toEqual({});
        expect(aplicarRetoques([perfil], { retoquesExperiencias: retoques })[0].logros[0]).toHaveLength(3000);
    });

    it("HZ-121 solo se guardan retoques de experiencias de su perfil; los de las que ya borró se olvidan", () => {
        const previos = retoquesDelEditor([enviada({ puesto: "Antes" }), { ...enviada({ puesto: "Borrada" }), id: 8 }], [delPerfil(), { ...delPerfil(), id: 8 }], {});
        const retoques = retoquesDelEditor(
            [{ ...enviada({ puesto: "De otro" }), id: 999 }, { id: 7, puesto: 5 }],
            [delPerfil()], previos,
        );
        expect(Object.keys(retoques)).toEqual(["7"]);
        expect(aplicarRetoques([delPerfil()], { retoquesExperiencias: retoques })[0].puesto).toBe("Antes");
    });

    it("lo guardado con otra forma se ignora", () => {
        expect(retoquesGuardados(null)).toEqual({});
        expect(retoquesGuardados({ retoquesExperiencias: [] })).toEqual({});
        expect(retoquesGuardados({ retoquesExperiencias: { "7": { puesto: "sin huella" }, "8": { logros: { valor: [1], desde: "a" } } } })).toEqual({});
    });
});
