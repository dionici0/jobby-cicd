import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactNode } from "react";

const mocks = vi.hoisted(() => ({ session: vi.fn(), usuario: vi.fn(), empresas: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.usuario }, empresa: { findMany: mocks.empresas } } }));
vi.mock("next/navigation", () => ({ redirect: (ruta: string): never => { throw new Error(`REDIRECT:${ruta}`); } }));
vi.mock("@/actions/experiencias/gestion", () => ({ obtenerMisExperienciasAction: vi.fn().mockResolvedValue([]) }));
vi.mock("@/actions/experiencias/acreditaciones", () => ({ obtenerEstadiasYPostulacionesAceptadasAction: vi.fn().mockResolvedValue([]) }));
vi.mock("@/app/perfil/components/ListaProyectos", () => ({ default: () => null }));
vi.mock("@/app/perfil/components/ListaEducacion", () => ({ default: () => null }));
vi.mock("@/app/perfil/components/AvatarEditor", () => ({ default: () => null }));
vi.mock("@/app/perfil/components/GestionCV", () => ({ default: () => null }));
vi.mock("@/app/perfil/components/CompartirPerfil", () => ({ default: () => null }));
vi.mock("@/components/perfil/SeccionExperiencias", () => ({ SeccionExperiencias: () => null }));
vi.mock("@/components/perfil/AvisoVacantePendiente", () => ({ default: () => null }));

import PerfilPage from "./page";
import { SeccionExperiencias } from "@/components/perfil/SeccionExperiencias";

/** Las props de cada elemento del árbol que devuelve la página (sin pintarlo). */
function todasLasProps(nodo: ReactNode): Record<string, unknown>[] {
    if (Array.isArray(nodo)) return nodo.flatMap(todasLasProps);
    if (!isValidElement<{ children?: ReactNode }>(nodo)) return [];
    return [{ ...(nodo.props as Record<string, unknown>), __tipo: nodo.type }, ...todasLasProps(nodo.props.children)];
}

const estudianteCompleto = {
    id: 42, nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "Ruiz", foto_perfil_url: null, bio: "Hola",
    estado: "Quintana Roo", municipio: "Othón P. Blanco", habilidades: ["Excel"], idiomas: [], cvArchivoId: null,
    enlaces: null, reubicacion: "NO_DISPONIBLE", tipos_contrato: [], perfil_publico: false, compartir_experiencia: true,
    compartir_proyectos: true, compartir_habilidades: true, compartir_idiomas: true, compartir_educacion: true,
    compartir_cv: false, universidad: { nombre: "UT Chetumal" }, carrera: { nombre: "Gastronomía" }, experiencias: [], proyectos: [], educacion_extra: [],
};

beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.mockResolvedValue({ userId: 9 });
    mocks.usuario.mockResolvedValue(null);
    mocks.empresas.mockResolvedValue([]);
});

describe("PerfilPage (RN-GEN-05)", () => {
    it("RN-GEN-05 solo ofrece elegir empresas con la cuenta activa y aprobadas", async () => {
        await PerfilPage();
        expect(mocks.empresas).toHaveBeenCalledWith({
            where: { usuario: { estadoCuenta: "ACTIVA" }, estatus_verificacion: "APROBADA" },
            select: { id: true, nombre_comercial: true },
            orderBy: { nombre_comercial: "asc" },
        });
    });
});


describe("PerfilPage con el interruptor de acreditaciones (DEC-090)", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    const etiquetas = (props: Record<string, unknown>[]) => props.map((p) => p.label).filter(Boolean);

    it("DEC-090 apagadas (por defecto) no aparece el contador «Insignias» y la sección no muestra las insignias", async () => {
        vi.stubEnv("INTERRUPTOR_ACREDITACIONES", undefined);
        mocks.usuario.mockResolvedValue({ id: 9, estudiante: estudianteCompleto });

        const props = todasLasProps(await PerfilPage());

        expect(etiquetas(props)).toEqual(["Trayectoria", "Habilidades", "Idiomas"]);
        expect(props.find((p) => p.__tipo === SeccionExperiencias)).toMatchObject({ acreditacionesDisponibles: false });
    });

    it("DEC-090 encendidas aparecen los cuatro contadores", async () => {
        vi.stubEnv("INTERRUPTOR_ACREDITACIONES", "true");
        mocks.usuario.mockResolvedValue({ id: 9, estudiante: estudianteCompleto });

        const props = todasLasProps(await PerfilPage());

        expect(etiquetas(props)).toEqual(["Trayectoria", "Insignias", "Habilidades", "Idiomas"]);
        expect(props.find((p) => p.__tipo === SeccionExperiencias)).toMatchObject({ acreditacionesDisponibles: true });
    });
});
