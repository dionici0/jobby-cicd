import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusEmpresa, EstatusPostulacion, RolUsuario } from "@prisma/client";
import type { SnapshotPerfilV2 } from "@/lib/postulaciones/snapshot";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    findUsuario: vi.fn(),
    findPostulacion: vi.fn(),
    findEstudiante: vi.fn(),
    transaction: vi.fn(),
    updatePostulacion: vi.fn(),
    crearEvento: vi.fn(),
    decodeId: vi.fn(),
    bar: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        user: { findUnique: mocks.findUsuario },
        postulacion: { findFirst: mocks.findPostulacion, update: mocks.updatePostulacion },
        // RN-POS-15: solo para el contacto del seleccionado
        estudiante: { findUnique: mocks.findEstudiante },
        postulacionEvento: { create: mocks.crearEvento },
        $transaction: mocks.transaction,
    },
}));
vi.mock("next/navigation", () => ({
    redirect: (ruta: string): never => { throw new Error(`REDIRECT:${ruta}`); },
    notFound: (): never => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/lib/utils/hash", () => ({ decodeId: mocks.decodeId, encodeId: (id: number) => `hash-${id}` }));
vi.mock("@/components/empresa/ExpedienteDecisionBar", () => ({ default: mocks.bar }));

import PerfilSnapshotPage from "./page";

// Los interruptores que apaga una prueba no deben quedar apagados para las siguientes
afterEach(() => {
    vi.unstubAllEnvs();
});

/** RN-POS-05: el expediente abre el CV por su dirección, con el id ofuscado de la postulación. */
const URL_CV = "/api/cv/postulacion/hash-10";

const AHORA = new Date("2026-10-03T12:00:00.000Z");
type Entidad = { id: number; usuarioId: number };
type EstadoCuentaFixture = "PENDIENTE" | "ACTIVA" | "BAJA_SOLICITADA" | "DESACTIVADA";
interface CuentaFixture {
    id: number;
    correo: string;
    rol: RolUsuario;
    estadoCuenta: EstadoCuentaFixture;
    verifiedAt: Date | null;
    deletedAt: Date | null;
    empresa: (Entidad & { estatus_verificacion: EstatusEmpresa; primeraAprobacionAt: Date | null }) | null;
    estudiante: Entidad | null;
    admin: Entidad | null;
}

function cuentaFixture(rol: RolUsuario = RolUsuario.EMPRESA): CuentaFixture {
    return {
        id: 7, correo: "cuenta@example.test", rol, estadoCuenta: "ACTIVA" as const, verifiedAt: AHORA, deletedAt: null,
        empresa: rol === RolUsuario.EMPRESA ? { id: 4, usuarioId: 7, estatus_verificacion: EstatusEmpresa.APROBADA, primeraAprobacionAt: AHORA } : null,
        estudiante: rol === RolUsuario.ESTUDIANTE ? { id: 3, usuarioId: 7 } : null,
        admin: rol === RolUsuario.ADMIN ? { id: 2, usuarioId: 7 } : null,
    };
}

function perfilFixture(): SnapshotPerfilV2 {
    return {
        version: 2, fechaCaptura: "2026-09-01T12:00:00.000Z",
        identidad: {
            nombre: "Nombre historico", apellidoPaterno: "Apellido historico", apellidoMaterno: null,
            matricula: "HISTORICA", foto_perfil_url: null, estado: null, municipio: "",
            reubicacion: "NO_DISPONIBLE", tipos_contrato: [], universidad: "Universidad historica",
            universidadSiglas: "UH", carrera: "Carrera historica",
        },
        bio: null, habilidades: [], idiomas: [], experiencias: [], proyectos: [], educacion_extra: [], enlaces: null,
        seccionesCompartidas: {
            compartir_experiencia: true, compartir_proyectos: true, compartir_habilidades: true,
            compartir_idiomas: true, compartir_educacion: true,
        },
    };
}

function postulacionFixture(): {
    id: number; vacanteId: number; estudianteId: number; empresaId: number;
    estatus: EstatusPostulacion; version: number;
    editableHasta: Date; createdAt: Date;
    canceladaAt?: Date | null; motivoResolucion?: string | null;
    perfil_snapshot: unknown; vacante_snapshot: {
        titulo: string; descripcion: string; tipo_contrato: string; modalidad: string;
        estado: null; municipio: null; horario: null; sueldo_min: null; sueldo_max: null;
        empresaNombre: string; empresaLogo: null;
    };
    cvArchivoId: number | null;
    vacante: {
        procesoConcluidoAt: Date | null;
        empresa: { estatus_verificacion: EstatusEmpresa; usuario: { estadoCuenta: EstadoCuentaFixture } };
    };
    estudiante: {
        usuario: { estadoCuenta: EstadoCuentaFixture };
        nombre: string; apellidoPaterno: string; bio: string;
        habilidades: string[]; idiomas: string[]; cvArchivoId: number;
        experiencias: Array<{ puesto: string }>; proyectos: Array<{ nombre: string }>;
        educacion_extra: Array<{ titulo: string }>;
    };
} {
    return {
        id: 10, vacanteId: 5, estudianteId: 3, empresaId: 4,
        estatus: EstatusPostulacion.ENVIADA, version: 7,
        editableHasta: AHORA, createdAt: new Date("2026-09-01T12:00:00.000Z"),
        perfil_snapshot: perfilFixture() as unknown,
        vacante_snapshot: {
            titulo: "Vacante historica", descripcion: "", tipo_contrato: "ESTADIA", modalidad: "REMOTO",
            estado: null, municipio: null, horario: null, sueldo_min: null, sueldo_max: null,
            empresaNombre: "Empresa historica", empresaLogo: null,
        },
        cvArchivoId: 55,
        vacante: {
            procesoConcluidoAt: null,
            empresa: { estatus_verificacion: EstatusEmpresa.APROBADA, usuario: { estadoCuenta: "ACTIVA" } },
        },
        estudiante: {
            usuario: { estadoCuenta: "ACTIVA" },
            nombre: "NOMBRE_ACTUAL", apellidoPaterno: "APELLIDO_ACTUAL", bio: "BIO_ACTUAL",
            habilidades: ["HABILIDAD_ACTUAL"], idiomas: ["IDIOMA_ACTUAL"], cvArchivoId: 66,
            experiencias: [{ puesto: "EXPERIENCIA_ACTUAL" }], proyectos: [{ nombre: "PROYECTO_ACTUAL" }],
            educacion_extra: [{ titulo: "EDUCACION_ACTUAL" }],
        },
    };
}

interface ConsultaSnapshot {
    where: {
        id: number;
        vacante?: { empresaId: number };
        estudianteId?: number;
        editableHasta?: { lte: Date };
        estatus?: { not: EstatusPostulacion };
    };
    select: Record<string, unknown>;
}

let cuenta: CuentaFixture;
let postulacion: ReturnType<typeof postulacionFixture>;

async function htmlSnapshot() {
    return renderToStaticMarkup(await PerfilSnapshotPage({ params: Promise.resolve({ id: "snapshot-hash" }) }));
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(AHORA);
    cuenta = cuentaFixture();
    postulacion = postulacionFixture();
    mocks.getSession.mockResolvedValue({ userId: 7 });
    mocks.findUsuario.mockImplementation(async () => cuenta);
    mocks.decodeId.mockReturnValue(10);
    mocks.bar.mockReturnValue(null);
    mocks.findPostulacion.mockImplementation(async ({ where }: ConsultaSnapshot) => {
        if (where.id !== postulacion.id) return null;
        if (where.vacante && where.vacante.empresaId !== postulacion.empresaId) return null;
        if (where.estudianteId && where.estudianteId !== postulacion.estudianteId) return null;
        if (where.editableHasta && postulacion.editableHasta > where.editableHasta.lte) return null;
        if (where.estatus && postulacion.estatus === where.estatus.not) return null;
        return postulacion;
    });
});

afterEach(() => { vi.useRealTimers(); });

describe("PerfilSnapshotPage autorizacion sensible", () => {
    it("rechaza hashes invalidos antes de autenticar o leer", async () => {
        mocks.decodeId.mockReturnValue(null);
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        expect(mocks.getSession).not.toHaveBeenCalled();
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
    });

    it("rechaza una sesion inexistente antes de consultar datos", async () => {
        mocks.getSession.mockResolvedValue(null);
        await expect(htmlSnapshot()).rejects.toThrow("REDIRECT:/login");
        expect(mocks.findUsuario).not.toHaveBeenCalled();
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
    });

    it("rechaza una cookie de usuario inexistente", async () => {
        mocks.findUsuario.mockResolvedValue(null);
        await expect(htmlSnapshot()).rejects.toThrow("REDIRECT:/login");
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
    });

    it.each([RolUsuario.EMPRESA, RolUsuario.ESTUDIANTE, RolUsuario.ADMIN])("rechaza cuentas inactivas o eliminadas para %s", async (rol) => {
        cuenta = { ...cuentaFixture(rol), estadoCuenta: "DESACTIVADA" as const };
        await expect(htmlSnapshot()).rejects.toThrow("REDIRECT:/login");
        cuenta = { ...cuentaFixture(rol), deletedAt: AHORA, estadoCuenta: "BAJA_SOLICITADA" as const };
        await expect(htmlSnapshot()).rejects.toThrow("REDIRECT:/login");
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
    });

    it.each([RolUsuario.EMPRESA, RolUsuario.ESTUDIANTE])("exige email verificado para %s antes del snapshot", async (rol) => {
        cuenta = { ...cuentaFixture(rol), verifiedAt: null, estadoCuenta: "PENDIENTE" as const };
        await expect(htmlSnapshot()).rejects.toThrow(/^REDIRECT:\/verificar-correo$/);
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
    });

    it.each([
        ["con su cuenta activa", "ACTIVA" as const],
        ["sin verificar", "PENDIENTE" as const],
    ])("DEC-045 (KAN-47) un admin %s no abre el expediente: la escuela no ve postulaciones", async (_caso, estadoCuenta) => {
        cuenta = { ...cuentaFixture(RolUsuario.ADMIN), estadoCuenta };
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
        expect(mocks.findUsuario).toHaveBeenCalledWith({
            where: { id: 7 },
            select: {
                id: true, correo: true, rol: true, estadoCuenta: true, verifiedAt: true, deletedAt: true,
                estudiante: true, empresa: true, admin: true,
            },
        });
    });

    it.each([RolUsuario.EMPRESA, RolUsuario.ESTUDIANTE, RolUsuario.ADMIN])("no acepta un perfil de otro rol como autorizacion para %s", async (rol) => {
        cuenta = { ...cuentaFixture(rol), empresa: null, estudiante: null, admin: null };
        if (rol === RolUsuario.EMPRESA) cuenta.estudiante = { id: 3, usuarioId: 7 };
        else cuenta.empresa = { id: 4, usuarioId: 7, estatus_verificacion: EstatusEmpresa.APROBADA, primeraAprobacionAt: null };
        if (rol === RolUsuario.ADMIN) cuenta.verifiedAt = null;
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
    });

    it.each([RolUsuario.EMPRESA, RolUsuario.ESTUDIANTE, RolUsuario.ADMIN])("rechaza una entidad ajena al usuario para %s", async (rol) => {
        cuenta = cuentaFixture(rol);
        const entidad = cuenta.empresa ?? cuenta.estudiante ?? cuenta.admin;
        if (!entidad) throw new Error("Fixture sin entidad");
        entidad.usuarioId = 999;
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
    });

    it("filtra propiedad y gracia de empresa en la consulta antes de leer snapshots", async () => {
        postulacion.empresaId = 99;
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        const consulta: ConsultaSnapshot = mocks.findPostulacion.mock.calls[0][0];
        // La cancelación se revisa con la misma regla que "Candidatos" (RN-CTA-12), antes de mostrar nada
        expect(consulta.where).toEqual({ id: 10, vacante: { empresaId: 4 }, editableHasta: { lte: AHORA } });
        // RN-GEN-05: del estudiante y de la empresa solo se lee si se muestran, nunca su perfil vivo.
        expect(consulta.select.estudiante).toEqual({ select: { usuario: { select: { estadoCuenta: true } } } });
        expect(consulta.select.vacante).toEqual({ select: {
            procesoConcluidoAt: true,
            empresa: { select: { estatus_verificacion: true, usuario: { select: { estadoCuenta: true } } } },
        } });
        expect(mocks.bar).not.toHaveBeenCalled();
    });

    it("filtra propiedad del estudiante antes de leer el snapshot", async () => {
        cuenta = cuentaFixture(RolUsuario.ESTUDIANTE);
        postulacion.estudianteId = 99;
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        expect(mocks.findPostulacion.mock.calls[0][0].where).toEqual({ id: 10, estudianteId: 3 });
    });

    it.each(["gracia", "cancelada"])("no entrega a la empresa una postulacion %s", async (caso) => {
        if (caso === "gracia") postulacion.editableHasta = new Date(AHORA.getTime() + 1);
        else postulacion.estatus = EstatusPostulacion.CANCELADA;
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        expect(mocks.bar).not.toHaveBeenCalled();
    });

    it("RN-CTA-12 la empresa abre la postulación cancelada por la baja que ya tenía, sin el expediente si la cuenta no se muestra", async () => {
        postulacion.estatus = EstatusPostulacion.CANCELADA;
        postulacion.motivoResolucion = "BAJA_ESTUDIANTE";
        postulacion.canceladaAt = new Date(postulacion.editableHasta.getTime() + 60_000);
        postulacion.estudiante.usuario.estadoCuenta = "BAJA_SOLICITADA";
        const html = await htmlSnapshot();
        expect(html).toContain("Usuario no disponible");
        expect(html).not.toContain(postulacion.estudiante.nombre);
    });

    it("RN-CTA-12 una cancelada por la baja dentro de la gracia sigue sin entregarse a la empresa", async () => {
        postulacion.estatus = EstatusPostulacion.CANCELADA;
        postulacion.motivoResolucion = "BAJA_ESTUDIANTE";
        postulacion.canceladaAt = new Date(postulacion.editableHasta.getTime() - 60_000);
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
    });

    it("conserva la lectura propia durante gracia o cancelacion para el estudiante", async () => {
        cuenta = cuentaFixture(RolUsuario.ESTUDIANTE);
        postulacion.editableHasta = new Date(AHORA.getTime() + 1);
        postulacion.estatus = EstatusPostulacion.CANCELADA;
        expect(await htmlSnapshot()).toContain("Nombre historico");
        expect(mocks.bar).not.toHaveBeenCalled();
    });

    it.each([
        { estatus: EstatusEmpresa.SIN_ENVIAR, primeraAprobacionAt: null },
        { estatus: EstatusEmpresa.RECHAZADA, primeraAprobacionAt: null },
        { estatus: EstatusEmpresa.SUSPENDIDA, primeraAprobacionAt: AHORA },
    ])("RN-EMP-07 una empresa $estatus no abre el expediente, tampoco escribiendo la dirección (DEC-026)", async ({ estatus, primeraAprobacionAt }) => {
        cuenta = { ...cuentaFixture(), empresa: { id: 4, usuarioId: 7, estatus_verificacion: estatus, primeraAprobacionAt } };
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        expect(mocks.findPostulacion).not.toHaveBeenCalled();
        expect(mocks.bar).not.toHaveBeenCalled();
    });

    it("RN-POS-06 en revisión tras reenviar sus correcciones solo consulta: sin barra de decisión ni «Vista» (DEC-029)", async () => {
        cuenta = { ...cuentaFixture(), empresa: { id: 4, usuarioId: 7, estatus_verificacion: EstatusEmpresa.PENDIENTE, primeraAprobacionAt: AHORA } };
        const html = await htmlSnapshot();
        expect(html).toContain("Nombre historico");
        expect(html).toContain("Mientras la escuela revisa tu solicitud solo puedes consultar a tus candidatos.");
        expect(mocks.bar).not.toHaveBeenCalled();
        expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("RN-POS-06 en correcciones decide y marca «Vista», pero sin «Seleccionar» (DEC-019, PM 2026-11-19)", async () => {
        cuenta = { ...cuentaFixture(), empresa: { id: 4, usuarioId: 7, estatus_verificacion: EstatusEmpresa.REQUIERE_CAMBIOS, primeraAprobacionAt: AHORA } };
        await htmlSnapshot();
        expect(mocks.bar.mock.calls[0][0]).toMatchObject({ registrarPrimeraVista: true, puedeDecidir: true, puedeSeleccionar: false, puedeInvitarAConversar: false });
    });

    it("pasa el estatus/version intactos y opt-in solo a la empresa propietaria APROBADA", async () => {
        await htmlSnapshot();
        expect(mocks.bar.mock.calls[0][0]).toEqual({
            postulacionId: 10, nombreCandidato: "Nombre historico Apellido historico",
            estatusActual: "ENVIADA", versionActual: 7, registrarPrimeraVista: true, puedeDecidir: true,
            puedeSeleccionar: true, puedeInvitarAConversar: true,
        });
    });

    it("RN-GEN-01 con el chat apagado no ofrece «Invitar a Conversar», ni a la empresa aprobada", async () => {
        vi.stubEnv("INTERRUPTOR_CHAT", "");
        await htmlSnapshot();
        expect(mocks.bar.mock.calls[0][0]).toMatchObject({ puedeSeleccionar: true, puedeInvitarAConversar: false });
        vi.unstubAllEnvs();
    });

    it("no muta en render ni prefetch y nunca lee el perfil vivo del candidato", async () => {
        Object.freeze(postulacion);
        const antes = JSON.stringify(postulacion);
        await htmlSnapshot();
        await htmlSnapshot();
        expect(JSON.stringify(postulacion)).toBe(antes);
        expect(mocks.transaction).not.toHaveBeenCalled();
        expect(mocks.updatePostulacion).not.toHaveBeenCalled();
        expect(mocks.crearEvento).not.toHaveBeenCalled();
        expect(mocks.findPostulacion).toHaveBeenCalledTimes(2);
        expect(mocks.findPostulacion.mock.calls[0][0].select).toEqual({
            id: true, vacanteId: true, estudianteId: true, estatus: true, version: true, createdAt: true,
            perfil_snapshot: true, vacante_snapshot: true, cvArchivoId: true,
            editableHasta: true, canceladaAt: true, motivoResolucion: true,
            estudiante: { select: { usuario: { select: { estadoCuenta: true } } } },
            vacante: { select: {
                procesoConcluidoAt: true,
                empresa: { select: { estatus_verificacion: true, usuario: { select: { estadoCuenta: true } } } },
            } },
        });
    });
});

describe("PerfilSnapshotPage integridad historica", () => {
    it("lee conclusion fresca sin bloquear el expediente ni registrar la apertura en render", async () => {
        await htmlSnapshot();
        expect(mocks.bar.mock.calls[0][0].puedeDecidir).toBe(true);
        postulacion.vacante.procesoConcluidoAt = AHORA;
        expect(await htmlSnapshot()).toContain(URL_CV);
        expect(mocks.bar.mock.calls[1][0]).toMatchObject({ puedeDecidir: false, registrarPrimeraVista: true });
        expect(mocks.updatePostulacion).not.toHaveBeenCalled();
        expect(mocks.transaction).not.toHaveBeenCalled();
    });
    it("nunca completa un V2 vacio con bio, habilidades, idiomas o trayectoria actuales", async () => {
        const html = await htmlSnapshot();
        expect(html).toContain("Nombre historico");
        expect(html).toContain("Vacante historica");
        expect(html).toContain(URL_CV);
        expect(html).not.toContain("ACTUAL");
        expect(html).not.toContain("Trayectoria Laboral");
        expect(html).not.toContain("Proyectos Destacados");
        expect(html).not.toContain("Habilidades Técnicas");
        expect(html).not.toContain("data:application/pdf");
    });

    it("muestra solo los campos realmente capturados en V1 y declara los demas no disponibles", async () => {
        postulacion.perfil_snapshot = { bio: "Bio historica V1", habilidades: [], idiomas: [] };
        const html = await htmlSnapshot();
        expect(html).toContain("Bio historica V1");
        expect(html).toContain("Identidad y trayectoria históricas no disponibles");
        expect(html).toContain("Snapshot Histórico V1");
        expect(html).not.toContain("ACTUAL");
        expect(mocks.bar.mock.calls[0][0].nombreCandidato).toBe("Candidato");
    });

    it.each([null, {}, { version: 2, bio: null, habilidades: [], idiomas: [] }])("declara el perfil indisponible sin sustituirlo con datos vivos: %j", async (snapshot) => {
        postulacion.perfil_snapshot = snapshot;
        const html = await htmlSnapshot();
        expect(html).toContain("Perfil histórico no disponible");
        expect(html).toContain("No se muestran datos del perfil actual");
        expect(html).not.toContain("ACTUAL");
        expect(html).not.toContain("Nombre historico");
        expect(html).toContain(URL_CV);
    });
});

describe("PerfilSnapshotPage CV por su dirección (RN-POS-05)", () => {
    it("RN-POS-05 el expediente no incrusta el PDF: la vista previa y la descarga usan la dirección con permiso", async () => {
        const html = await htmlSnapshot();
        expect(html).toContain(`href="${URL_CV}"`);
        expect(html).toContain(`src="${URL_CV}#toolbar=0&amp;navpanes=0"`);
        expect(html).not.toContain("data:application/pdf");
    });

    it("RN-POS-05 sin CV en la postulación avisa que no adjuntó uno", async () => {
        postulacion.cvArchivoId = null;
        const html = await htmlSnapshot();
        expect(html).toContain("Sin Currículum en PDF");
        expect(html).not.toContain(URL_CV);
    });
});

describe("PerfilSnapshotPage cuentas que ya no se muestran (RN-GEN-05)", () => {
    it.each(["DESACTIVADA", "BAJA_SOLICITADA"] as const)("RN-GEN-05 la empresa ve la postulación de un estudiante %s como Usuario no disponible, sin sus datos", async (estadoCuenta) => {
        postulacion.estudiante.usuario.estadoCuenta = estadoCuenta;
        postulacion.estatus = EstatusPostulacion.ACEPTADA;
        postulacion.perfil_snapshot = { ...perfilFixture(), bio: "Bio historica", habilidades: ["React"] };
        const html = await htmlSnapshot();
        expect(html).toContain("Usuario no disponible");
        expect(html).toContain("Esta cuenta ya no está disponible.");
        expect(html).toContain("Vacante historica");
        expect(html).toContain("Seleccionada");
        // RN-POS-15: con la cuenta dada de baja o desactivada tampoco ve su contacto
        expect(mocks.findEstudiante).not.toHaveBeenCalled();
        expect(html).not.toContain("Nombre historico");
        expect(html).not.toContain("HISTORICA");
        expect(html).not.toContain("Bio historica");
        expect(html).not.toContain("React");
        expect(html).not.toContain(URL_CV);
        expect(html).not.toContain("Sin Currículum en PDF");
        expect(mocks.bar).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 no oculta al estudiante cuando se mira a sí mismo", async () => {
        cuenta = cuentaFixture(RolUsuario.ESTUDIANTE);
        postulacion.estudiante.usuario.estadoCuenta = "DESACTIVADA";
        const html = await htmlSnapshot();
        expect(html).toContain("Nombre historico");
        expect(html).not.toContain("Usuario no disponible");
    });

    it.each([
        { caso: "desactivada", empresa: { estatus_verificacion: EstatusEmpresa.APROBADA, usuario: { estadoCuenta: "DESACTIVADA" as const } } },
        { caso: "suspendida", empresa: { estatus_verificacion: EstatusEmpresa.SUSPENDIDA, usuario: { estadoCuenta: "ACTIVA" as const } } },
    ])("RN-GEN-05 el estudiante ve a una empresa $caso como Usuario no disponible", async ({ empresa }) => {
        cuenta = cuentaFixture(RolUsuario.ESTUDIANTE);
        postulacion.vacante.empresa = empresa;
        const html = await htmlSnapshot();
        expect(html).toContain("Usuario no disponible");
        expect(html).not.toContain("Empresa historica");
        expect(html).toContain("Nombre historico");
    });

    it("RN-GEN-05 el estudiante ve el nombre de una empresa que se muestra", async () => {
        cuenta = cuentaFixture(RolUsuario.ESTUDIANTE);
        const html = await htmlSnapshot();
        expect(html).toContain("Empresa historica");
        expect(html).not.toContain("Usuario no disponible");
    });
});

describe("PerfilSnapshotPage contacto del seleccionado (RN-POS-15)", () => {
    beforeEach(() => {
        mocks.findEstudiante.mockResolvedValue({ telefono: "+501 612 3456", usuario: { correo: "ana@example.test" } });
    });

    it("RN-POS-15 la empresa ve el correo de la cuenta y el teléfono del candidato que seleccionó, leídos de su cuenta", async () => {
        postulacion.estatus = EstatusPostulacion.ACEPTADA;
        const html = await htmlSnapshot();
        expect(mocks.findEstudiante).toHaveBeenCalledWith({
            where: { id: 3 }, select: { telefono: true, usuario: { select: { correo: true } } },
        });
        expect(html).toContain("ana@example.test");
        expect(html).toContain("mailto:ana@example.test");
        expect(html).toContain("+501 612 3456");
        expect(html).toContain("tel:+5016123456");
    });

    it("RN-POS-15 si no registró teléfono, lo dice", async () => {
        postulacion.estatus = EstatusPostulacion.ACEPTADA;
        mocks.findEstudiante.mockResolvedValue({ telefono: null, usuario: { correo: "ana@example.test" } });
        expect(await htmlSnapshot()).toContain("No registró teléfono");
    });

    it.each(["ENVIADA", "VISTA", "EN_REVISION", "RECHAZADA"] as const)("RN-POS-15 antes de seleccionar (%s) no ve el contacto ni lo consulta", async (estatus) => {
        postulacion.estatus = estatus;
        const html = await htmlSnapshot();
        expect(mocks.findEstudiante).not.toHaveBeenCalled();
        expect(html).not.toContain("ana@example.test");
    });

    it("RN-POS-15 solo la empresa lo ve, no el estudiante", async () => {
        cuenta = cuentaFixture(RolUsuario.ESTUDIANTE);
        postulacion.estatus = EstatusPostulacion.ACEPTADA;
        await htmlSnapshot();
        expect(mocks.findEstudiante).not.toHaveBeenCalled();
    });

    it("RN-POS-15 DEC-026 una empresa suspendida no ve el contacto del que seleccionó", async () => {
        cuenta = { ...cuentaFixture(), empresa: { id: 4, usuarioId: 7, estatus_verificacion: EstatusEmpresa.SUSPENDIDA, primeraAprobacionAt: AHORA } };
        postulacion.estatus = EstatusPostulacion.ACEPTADA;
        await expect(htmlSnapshot()).rejects.toThrow("NOT_FOUND");
        expect(mocks.findEstudiante).not.toHaveBeenCalled();
    });

    it.each([EstatusEmpresa.REQUIERE_CAMBIOS, EstatusEmpresa.PENDIENTE])("RN-POS-15 RN-EMP-07 en %s, si ya fue aprobada, sigue viendo el contacto del que seleccionó", async (estatus) => {
        cuenta = { ...cuentaFixture(), empresa: { id: 4, usuarioId: 7, estatus_verificacion: estatus, primeraAprobacionAt: AHORA } };
        postulacion.estatus = EstatusPostulacion.ACEPTADA;
        await htmlSnapshot();
        expect(mocks.findEstudiante).toHaveBeenCalledTimes(1);
    });

    it("HZ-64 junto al sobre ya no aparece la matrícula", async () => {
        const html = await htmlSnapshot();
        expect(html).toContain("Nombre historico");
        expect(html).not.toContain("HISTORICA");
    });
});
