// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
    getSession: vi.fn(), usuario: vi.fn(), estudiante: vi.fn(), actualizar: vi.fn(), completo: vi.fn(),
}));
vi.mock("@/lib/session", () => ({ getSession: m.getSession }));
vi.mock("@/lib/prisma", () => ({
    prisma: { user: { findUnique: m.usuario }, estudiante: { findUnique: m.estudiante, update: m.actualizar } },
}));
vi.mock("@/lib/syncPerfilEstudiante", () => ({ marcarPerfilCompletoSiAplica: m.completo }));

import { GET, PATCH } from "./route";

const ESTUDIANTE = {
    id: 30, nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: null, matricula: "2300012345", periodo_academico: 4,
    foto_perfil_url: null, estatus_academico: "ACTIVO", carrera: { id: 2, nombre: "Software" },
    universidad: { id: 1, nombre: "UT Chetumal", siglas: "UTCH", tipo_periodo: "CUATRIMESTRAL" },
    estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "Hola", habilidades: ["React"], idiomas: ["Inglés"],
    reubicacion: "NO", tipos_contrato: [], perfil_completado_at: null, cvArchivoId: 55,
};

const pedir = (metodo: "GET" | "PATCH", cuerpo?: unknown, crudo?: string) => new Request("http://localhost/api/v1/perfil", {
    method: metodo, headers: { authorization: "Bearer t", "content-type": "application/json" },
    body: crudo ?? (cuerpo === undefined ? undefined : JSON.stringify(cuerpo)),
});

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    m.getSession.mockResolvedValue({ userId: 3 });
    m.usuario.mockResolvedValue({ id: 3, correo: "ana@utchetumal.edu.mx", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", estudiante: { id: 30 } });
    m.estudiante.mockResolvedValue(ESTUDIANTE);
    m.actualizar.mockImplementation(async ({ data }) => ({ id: 30, ...data }));
    m.completo.mockResolvedValue(false);
});

describe("GET /api/v1/perfil (f502330, adaptado)", () => {
    it("devuelve los datos académicos y del perfil; del CV solo si existe", async () => {
        const respuesta = await GET(pedir("GET"));
        expect(respuesta.status).toBe(200);
        const { data } = await respuesta.json();
        expect(data).toMatchObject({
            id: 30, usuarioId: 3, correo: "ana@utchetumal.edu.mx", nombreCompleto: "Ana Pérez", matricula: "2300012345",
            periodo_academico_texto: "4° cuatrimestre", carrera: { id: 2, nombre: "Software" }, municipio: "Othón P. Blanco",
            tieneCV: true, tieneFoto: false, foto_perfil_url: null,
        });
        expect(data).not.toHaveProperty("cvArchivoId");

        m.estudiante.mockResolvedValue({ ...ESTUDIANTE, cvArchivoId: null });
        expect((await (await GET(pedir("GET"))).json()).data.tieneCV).toBe(false);
    });

    it("sin sesión responde 401 sin consultar la base", async () => {
        m.getSession.mockResolvedValue(null);
        expect((await GET(pedir("GET"))).status).toBe(401);
        expect(m.usuario).not.toHaveBeenCalled();
    });

    it.each([
        ["una empresa", { rol: "EMPRESA", estadoCuenta: "ACTIVA", estudiante: null }],
        ["un estudiante con la cuenta desactivada (DEC-014)", { rol: "ESTUDIANTE", estadoCuenta: "DESACTIVADA", estudiante: { id: 30 } }],
        ["un estudiante con la baja solicitada", { rol: "ESTUDIANTE", estadoCuenta: "BAJA_SOLICITADA", estudiante: { id: 30 } }],
        ["un estudiante que no ha verificado su correo", { rol: "ESTUDIANTE", estadoCuenta: "PENDIENTE", estudiante: { id: 30 } }],
    ])("%s recibe 403", async (_caso, cuenta) => {
        m.usuario.mockResolvedValue({ id: 3, correo: "x@y.test", ...cuenta });
        expect((await GET(pedir("GET"))).status).toBe(403);
        expect(m.estudiante).not.toHaveBeenCalled();
    });
});

describe("PATCH /api/v1/perfil (f502330, adaptado)", () => {
    it("actualiza solo lo que llega, con las reglas de la web, y revisa si el perfil quedó completo", async () => {
        const respuesta = await PATCH(pedir("PATCH", {
            bio: "  Desarrolladora  ", habilidades: ["react", " REACT ", " typescript ", ""], idiomas: ["Inglés - B2", "Francés - Nativo"],
            estado: "Quintana Roo", municipio: "Bacalar",
        }));
        expect(respuesta.status).toBe(200);
        expect(m.actualizar).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 30 },
            data: {
                // DEC-089 (HZ-123): la forma del catálogo, sin repetidas
                bio: "Desarrolladora", habilidades: ["React", "TypeScript"], idiomas: ["Inglés - B2", "Francés - Nativo"],
                estado: "Quintana Roo", municipio: "Bacalar",
            },
        }));
        expect(m.completo).toHaveBeenCalledWith(30);
    });

    it.each([
        ["una biografía de más de 500 caracteres", { bio: "x".repeat(501) }, "La biografía puede tener hasta 500 caracteres."],
        ["las habilidades vacías (DEC-039)", { habilidades: ["  ", ""] }, "Ingresa al menos una habilidad."],
        ["más de 15 habilidades (DEC-089)", { habilidades: Array.from({ length: 16 }, (_, i) => `H${i}`) }, "Puedes guardar hasta 15 habilidades."],
        ["un idioma fuera del catálogo", { idiomas: ["Klingon - B2"] }, "Idioma no válido: «Klingon - B2». Usa el formato «Inglés - B2»."],
        ["un idioma repetido", { idiomas: ["Inglés - B2", "Inglés - C1"] }, "Ya agregaste Inglés."],
        ["el estado sin el municipio", { estado: "Yucatán" }, "El estado y el municipio se cambian juntos."],
        ["un municipio de otro estado", { estado: "Yucatán", municipio: "Bacalar" }, "El municipio no es de ese estado."],
        ["un campo que no se puede cambiar desde la app", { matricula: "999" }, "Esto no se puede cambiar desde la app: matricula."],
        ["un tipo equivocado", { habilidades: "React" }, "Las habilidades deben ser una lista de textos."],
    ])("rechaza %s sin escribir, con un mensaje en español", async (_caso, cuerpo, error) => {
        const respuesta = await PATCH(pedir("PATCH", cuerpo));
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({ error });
        expect(m.actualizar).not.toHaveBeenCalled();
    });

    it("rechaza un cuerpo que no es JSON", async () => {
        expect((await PATCH(pedir("PATCH", undefined, "{no es json"))).status).toBe(400);
        expect(m.actualizar).not.toHaveBeenCalled();
    });

    it("una empresa no puede actualizar un perfil", async () => {
        m.usuario.mockResolvedValue({ id: 3, correo: "x@y.test", rol: "EMPRESA", estadoCuenta: "ACTIVA", estudiante: null });
        expect((await PATCH(pedir("PATCH", { bio: "x" }))).status).toBe(403);
        expect(m.actualizar).not.toHaveBeenCalled();
    });
});
