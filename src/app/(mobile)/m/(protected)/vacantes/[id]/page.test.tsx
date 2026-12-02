// DEC-095: el detalle de una vacante en la app. Se ve si recibe postulaciones o si ya se postuló; postular usa el modal
// de la web y, antes, avisa lo que le falta al perfil (RN-POS-02).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { encodeId } from "@/lib/hash";

const mocks = vi.hoisted(() => ({
    usuario: vi.fn(),
    vacante: vi.fn(),
    postulacion: vi.fn(),
    notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }),
}));

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { findUnique: mocks.vacante }, postulacion: { findUnique: mocks.postulacion } } }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound, redirect: vi.fn(() => { throw new Error("REDIRECT"); }) }));
vi.mock("@/components/mobile/MobileHeader", () => ({ MobileHeader: () => null }));
vi.mock("@/components/mobile/vacantes/BotonPostularMovil", () => ({ BotonPostularMovil: () => <button>BOTON_POSTULAR</button> }));

import VacanteMovilPage from "./page";

const PERFIL_COMPLETO = { id: 10, estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "Hola", habilidades: ["React"], cvArchivoId: 3 };
const vacante = (extra: object = {}) => ({
    id: 7, titulo: "Barista", descripcion: "Café", modalidad: "PRESENCIAL", tipo_contrato: "MEDIO_TIEMPO", horario: "9 a 15", municipio: null,
    estado: null, sueldo_min: null, sueldo_max: null, habilidades_req: ["Atención"], idiomas_req: [], fecha_limite: null, estatus: "ABIERTA",
    procesoConcluidoAt: null, createdAt: new Date(),
    empresa: { id: 2, nombre_comercial: "Café Bacalar", logo_url: null, estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "ACTIVA" } },
    ...extra,
});
const pagina = async (id = encodeId(7)) => renderToStaticMarkup(await VacanteMovilPage({ params: Promise.resolve({ id }) }));

beforeEach(() => {
    vi.clearAllMocks();
    mocks.usuario.mockResolvedValue({ id: 1, estudiante: PERFIL_COMPLETO });
    mocks.vacante.mockResolvedValue(vacante());
    mocks.postulacion.mockResolvedValue(null);
});

describe("/m/vacantes/[id] (DEC-095)", () => {
    it("RN-VAC-02 una vacante que no recibe postulaciones y a la que no se postuló da «no encontrado»", async () => {
        mocks.vacante.mockResolvedValue(vacante({ estatus: "CERRADA" }));
        await expect(pagina()).rejects.toThrow("NOT_FOUND");
    });

    it("un id que no se puede leer o una vacante que no existe da «no encontrado»", async () => {
        await expect(pagina("@@@")).rejects.toThrow("NOT_FOUND");
        mocks.vacante.mockResolvedValue(null);
        await expect(pagina()).rejects.toThrow("NOT_FOUND");
    });

    it("con el perfil completo muestra el botón de postular", async () => {
        const html = await pagina();
        expect(html).toContain("BOTON_POSTULAR");
        expect(html).toContain("Barista");
        expect(html).toContain("Atención");
    });

    it("RN-POS-02 si al perfil le falta algo, lo dice y lleva a completarlo en la web, sin botón de postular", async () => {
        mocks.usuario.mockResolvedValue({ id: 1, estudiante: { ...PERFIL_COMPLETO, bio: "", cvArchivoId: null } });
        const html = await pagina();
        expect(html).toContain("Para postular te falta: biografía y CV.");
        // La edición está en la web y se abre en el navegador, como en «Mi perfil» de la app
        expect(html).toMatch(/href="http[^"]*\/perfil\/editar\/paso-1" target="_blank"/);
        expect(html).not.toContain("BOTON_POSTULAR");
    });

    it("si ya se postuló, enlaza a su postulación aunque la vacante ya no reciba postulaciones", async () => {
        mocks.vacante.mockResolvedValue(vacante({ estatus: "CERRADA" }));
        mocks.postulacion.mockResolvedValue({ id: 33 });
        const html = await pagina();
        expect(html).toContain(`href="/m/postulaciones/${encodeId(33)}"`);
        expect(html).toContain("Esta vacante ya no recibe postulaciones.");
        expect(html).not.toContain("BOTON_POSTULAR");
    });
});
