import { isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EstadoCuenta, EstatusEmpresa, EstatusPostulacion, RolUsuario } from "@prisma/client";
import { ESTUDIANTE_VISIBLE, PERFIL_VISIBLE } from "@/lib/cuentas/visibilidad";
import { encodeId } from "@/lib/hash";
import { MOTIVO_CUENTA_DESACTIVADA } from "@/lib/reglasPostulacion";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    findEmpresa: vi.fn(),
    findUsuario: vi.fn(),
    findPerfil: vi.fn(),
    findPerfilVisitante: vi.fn(),
    crearPerfil: vi.fn(),
    contarSeguimientos: vi.fn(),
    findSeguimiento: vi.fn(),
    findPublicaciones: vi.fn(),
    findExperiencias: vi.fn(),
    findExperiencia: vi.fn(),
    findVacante: vi.fn(),
    findPostulacion: vi.fn(),
    testimonios: vi.fn(),
    leerIntencion: vi.fn(),
    PostularButton: vi.fn(() => null),
    ShareButton: vi.fn(() => null),
    BotonSeguirEmpresa: vi.fn(() => null),
    ModalReportar: vi.fn(() => null),
    SeccionTestimonios: vi.fn(() => null),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        empresa: { findUnique: mocks.findEmpresa },
        user: { findUnique: mocks.findUsuario },
        perfilComunidad: { findUnique: mocks.findPerfil, findFirst: mocks.findPerfilVisitante, create: mocks.crearPerfil },
        seguimiento: { count: mocks.contarSeguimientos, findUnique: mocks.findSeguimiento },
        publicacion: { findMany: mocks.findPublicaciones },
        experienciaEstudiante: { findMany: mocks.findExperiencias, findFirst: mocks.findExperiencia },
        vacante: { findUnique: mocks.findVacante, findFirst: mocks.findVacante },
        postulacion: { findUnique: mocks.findPostulacion },
    },
}));
vi.mock("next/navigation", () => ({
    notFound: (): never => { throw new Error("NOT_FOUND"); },
    redirect: (ruta: string): never => { throw new Error(`REDIRECT:${ruta}`); },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("@/lib/intentPostulacion", () => ({
    leerIntencionPostular: mocks.leerIntencion,
    intencionEsDe: (intencion: { usuarioId?: number }, usuarioId: number) => !intencion.usuarioId || intencion.usuarioId === usuarioId,
}));
vi.mock("@/actions/empresas/testimonios", () => ({ obtenerTestimoniosEmpresaAction: mocks.testimonios }));
vi.mock("@/components/ShareButton", () => ({ default: mocks.ShareButton }));
vi.mock("@/components/PostularButton", () => ({ default: mocks.PostularButton }));
vi.mock("@/components/GallerySection", () => ({ default: () => null }));
vi.mock("@/components/comunidad/BotonSeguirEmpresa", () => ({ default: mocks.BotonSeguirEmpresa }));
vi.mock("@/components/comunidad/ModalReportar", () => ({ default: mocks.ModalReportar }));
vi.mock("@/components/comunidad/PublicacionCard", () => ({ default: () => null }));
vi.mock("@/components/empresa/SeccionTestimoniosEmpresa", () => ({ default: mocks.SeccionTestimonios }));

import EmpresaPublicPage, { generateMetadata } from "./page";
import EmpresaNoDisponible, { AVISO_VISTA_PREVIA_ADMIN, AVISO_VISTA_PREVIA_EMPRESA } from "@/components/empresa/EmpresaNoDisponible";

// Los interruptores que apaga una prueba no deben quedar apagados para las siguientes
afterEach(() => {
    vi.unstubAllEnvs();
});

const EMPRESA_ID = 4;
const USUARIO_EMPRESA_ID = 9;
const PERFIL_EMPRESA_ID = 21;

function empresaFixture(estatus_verificacion: EstatusEmpresa, estadoCuenta: EstadoCuenta) {
    return {
        id: EMPRESA_ID,
        usuarioId: USUARIO_EMPRESA_ID,
        nombre_comercial: "Empresa Uno",
        descripcion: "Descripción",
        logo_url: null,
        banner_url: null,
        sitio_web: null,
        municipio: null,
        estado: null,
        enlaces: {},
        fotos_empresa: [],
        estatus_verificacion,
        usuario: { estadoCuenta },
        vacantes: [],
    };
}

function abrirPerfil(vacante?: number) {
    return EmpresaPublicPage({
        params: Promise.resolve({ id: encodeId(EMPRESA_ID) }),
        searchParams: Promise.resolve(vacante ? { vacante: encodeId(vacante) } : {}),
    });
}

/** Si algún texto del árbol que devuelve la página contiene `texto`. */
function contieneTexto(nodo: ReactNode, texto: string): boolean {
    if (typeof nodo === "string") return nodo.includes(texto);
    if (Array.isArray(nodo)) return nodo.some((hijo) => contieneTexto(hijo, texto));
    if (!isValidElement<{ children?: ReactNode }>(nodo)) return false;
    return contieneTexto(nodo.props.children, texto);
}

/** Las props con las que la página pinta el componente `tipo`, buscándolo en el árbol que devuelve. */
function propsDe(nodo: ReactNode, tipo: unknown): Record<string, unknown> | null {
    if (Array.isArray(nodo)) {
        for (const hijo of nodo) {
            const encontrado = propsDe(hijo, tipo);
            if (encontrado) return encontrado;
        }
        return null;
    }
    if (!isValidElement<{ children?: ReactNode }>(nodo)) return null;
    if (nodo.type === tipo) return nodo.props as Record<string, unknown>;
    return propsDe(nodo.props.children, tipo);
}

const propsDelBotonPostular = (nodo: ReactNode) => propsDe(nodo, mocks.PostularButton);

/** El `href` del primer enlace (o elemento con `href`) cuyo texto contiene `texto`. */
function enlaceCon(nodo: ReactNode, texto: string): string | null {
    if (Array.isArray(nodo)) {
        for (const hijo of nodo) {
            const encontrado = enlaceCon(hijo, texto);
            if (encontrado) return encontrado;
        }
        return null;
    }
    if (!isValidElement<{ children?: ReactNode; href?: string }>(nodo)) return null;
    if (nodo.props.href && contieneTexto(nodo.props.children, texto)) return nodo.props.href;
    return enlaceCon(nodo.props.children, texto);
}

describe("/perfil-publico-empresa/[id]", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue(null);
        mocks.findUsuario.mockResolvedValue({ id: USUARIO_EMPRESA_ID, rol: RolUsuario.EMPRESA, estudiante: null, empresa: null });
        mocks.findPerfil.mockResolvedValue({ id: PERFIL_EMPRESA_ID });
        mocks.findPerfilVisitante.mockResolvedValue(null);
        mocks.contarSeguimientos.mockResolvedValue(0);
        mocks.findPublicaciones.mockResolvedValue([]);
        mocks.findExperiencias.mockResolvedValue([]);
        mocks.findVacante.mockResolvedValue(null);
        mocks.leerIntencion.mockResolvedValue(null);
        mocks.testimonios.mockResolvedValue({ success: true, testimonios: [], estadisticas: null });
    });

    it("RN-GEN-05: lee el estado de la cuenta y la verificación de la empresa", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));

        await abrirPerfil();

        const { select } = mocks.findEmpresa.mock.calls[0][0];
        expect(select).toMatchObject({
            usuarioId: true,
            estatus_verificacion: true,
            usuario: { select: { estadoCuenta: true } },
        });
    });

    it.each([
        ["con la cuenta desactivada", EstatusEmpresa.APROBADA, EstadoCuenta.DESACTIVADA],
        ["con la baja solicitada", EstatusEmpresa.APROBADA, EstadoCuenta.BAJA_SOLICITADA],
        ["sin aprobar", EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA],
        ["rechazada", EstatusEmpresa.RECHAZADA, EstadoCuenta.ACTIVA],
        ["suspendida", EstatusEmpresa.SUSPENDIDA, EstadoCuenta.ACTIVA],
        ["en correcciones", EstatusEmpresa.REQUIERE_CAMBIOS, EstadoCuenta.ACTIVA],
    ])("RN-EMP-14 una empresa %s muestra «Esta empresa no está disponible por ahora», sin sus datos", async (_caso, estatus, estadoCuenta) => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(estatus, estadoCuenta));

        const pagina = await abrirPerfil();

        // No el 404 genérico (DEC-027): una página propia que no recibe nada de la empresa
        expect(isValidElement(pagina) && pagina.type).toBe(EmpresaNoDisponible);
        expect(isValidElement(pagina) && pagina.props).toEqual({});
        expect(mocks.findVacante).not.toHaveBeenCalled(); // no la confunde con el id de una vacante
        expect(mocks.crearPerfil).not.toHaveBeenCalled();
        expect(mocks.findPublicaciones).not.toHaveBeenCalled();
        expect(mocks.findExperiencias).not.toHaveBeenCalled();
        expect(mocks.testimonios).not.toHaveBeenCalled();
    });

    it("RN-EMP-14 la propia empresa sin aprobar ve su perfil como vista previa, sin compartir, seguir ni reportar", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: USUARIO_EMPRESA_ID });

        const pagina = await abrirPerfil();

        expect(contieneTexto(pagina, AVISO_VISTA_PREVIA_EMPRESA)).toBe(true);
        expect(contieneTexto(pagina, "Empresa Verificada")).toBe(false);
        expect(propsDe(pagina, mocks.ShareButton)).toBeNull();
        expect(propsDe(pagina, mocks.BotonSeguirEmpresa)).toBeNull();
        expect(propsDe(pagina, mocks.ModalReportar)).toBeNull();
    });

    it("RN-EMP-14 un admin ve como vista previa el perfil de una empresa sin aprobar", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.SUSPENDIDA, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: 1 });
        mocks.findUsuario.mockResolvedValue({ id: 1, rol: RolUsuario.ADMIN, estadoCuenta: EstadoCuenta.ACTIVA, estudiante: null });

        const pagina = await abrirPerfil();

        expect(contieneTexto(pagina, AVISO_VISTA_PREVIA_ADMIN)).toBe(true);
        expect(contieneTexto(pagina, "Empresa Verificada")).toBe(false);
    });

    it("RN-EMP-14 otra empresa o un estudiante con sesión ven la página de no disponible", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: 50 });
        mocks.findUsuario.mockResolvedValue({ id: 50, rol: RolUsuario.ESTUDIANTE, estadoCuenta: EstadoCuenta.ACTIVA, estudiante: { id: 2 } });

        const pagina = await abrirPerfil();

        expect(isValidElement(pagina) && pagina.type).toBe(EmpresaNoDisponible);
    });

    it("RN-EMP-14 (HZ-46) una empresa aprobada dice «Empresa Verificada» y se comparte, sigue y reporta", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));

        const pagina = await abrirPerfil();

        expect(contieneTexto(pagina, "Empresa Verificada")).toBe(true);
        expect(contieneTexto(pagina, AVISO_VISTA_PREVIA_EMPRESA)).toBe(false);
        expect(propsDe(pagina, mocks.ShareButton)).not.toBeNull();
        expect(propsDe(pagina, mocks.BotonSeguirEmpresa)).toMatchObject({ destinoPerfilId: PERFIL_EMPRESA_ID });
        expect(propsDe(pagina, mocks.ModalReportar)).toMatchObject({ targetId: PERFIL_EMPRESA_ID });
    });

    it("HZ-130 sin sesión se ve cuántos la siguen, pero no hay «Seguir»: el servidor lo rechazaría", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
        mocks.contarSeguimientos.mockResolvedValue(4);

        const pagina = await abrirPerfil();

        expect(propsDe(pagina, mocks.BotonSeguirEmpresa)).toMatchObject({ puedeSeguir: false, inicialConteoSeguidores: 4 });
        expect(mocks.findPerfilVisitante).not.toHaveBeenCalled();
    });

    it.each([
        { caso: "de estudiante", visitante: { rol: RolUsuario.ESTUDIANTE, estudiante: { id: 2 }, empresa: null } },
        { caso: "de otra empresa", visitante: { rol: RolUsuario.EMPRESA, estudiante: null, empresa: { estatus_verificacion: EstatusEmpresa.APROBADA } } },
    ])("HZ-130 con sesión $caso sí sigue aunque todavía no tenga perfil de comunidad (se crea al seguir)", async ({ visitante }) => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: 50 });
        mocks.findUsuario.mockResolvedValue({ id: 50, estadoCuenta: EstadoCuenta.ACTIVA, ...visitante });

        const pagina = await abrirPerfil();

        expect(propsDe(pagina, mocks.BotonSeguirEmpresa)).toMatchObject({ puedeSeguir: true, inicialSiguiendo: false });
        expect(mocks.findSeguimiento).not.toHaveBeenCalled();
    });

    it("HZ-130 con su perfil de comunidad sabe si ya la seguía", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: 50 });
        mocks.findUsuario.mockResolvedValue({ id: 50, rol: RolUsuario.ESTUDIANTE, estadoCuenta: EstadoCuenta.ACTIVA, estudiante: { id: 2 }, empresa: null });
        mocks.findPerfilVisitante.mockResolvedValue({ id: 77 });
        mocks.findSeguimiento.mockResolvedValue({ id: 3 });

        const pagina = await abrirPerfil();

        expect(mocks.findPerfilVisitante).toHaveBeenCalledWith({
            where: { OR: [{ estudiante: { usuarioId: 50 } }, { empresa: { usuarioId: 50 } }] }, select: { id: true },
        });
        expect(propsDe(pagina, mocks.BotonSeguirEmpresa)).toMatchObject({ puedeSeguir: true, inicialSiguiendo: true });
    });

    it("HZ-127 sin sesión, un solo acceso «Ver todas las vacantes» al catálogo público, y se comparte el perfil de la empresa", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));

        const pagina = await abrirPerfil();

        expect(contieneTexto(pagina, "Explorar vacantes")).toBe(true);
        expect(contieneTexto(pagina, "Búsqueda Rápida")).toBe(false);
        expect(contieneTexto(pagina, "Ir a mi panel")).toBe(false);
        expect(enlaceCon(pagina, "Ver todas las vacantes")).toBe("/vacantes");
        expect(propsDe(pagina, mocks.ShareButton)).toMatchObject({
            title: "Empresa Uno", text: "¡Mira las vacantes de Empresa Uno en Joby!", subtitulo: "Vacantes en Joby",
            url: `http://localhost:3000/e/${encodeId(EMPRESA_ID)}`,
        });
    });

    it("HZ-127 el estudiante tiene un solo acceso a su búsqueda; la empresa, a su panel", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: 50 });
        mocks.findUsuario.mockResolvedValue({ id: 50, rol: RolUsuario.ESTUDIANTE, estadoCuenta: EstadoCuenta.ACTIVA, estudiante: null, empresa: null });
        const deEstudiante = await abrirPerfil();
        expect(enlaceCon(deEstudiante, "Ver todas las vacantes")).toBe("/inicio");
        expect(contieneTexto(deEstudiante, "Ir a mi panel")).toBe(false);

        mocks.findUsuario.mockResolvedValue({ id: 50, rol: RolUsuario.EMPRESA, estadoCuenta: EstadoCuenta.ACTIVA, estudiante: null, empresa: null });
        const deEmpresa = await abrirPerfil();
        expect(enlaceCon(deEmpresa, "Ir a mi panel")).toBe("/empresa/inicio");
        expect(contieneTexto(deEmpresa, "Ver todas las vacantes")).toBe(false);
    });

    it("HZ-127 con una vacante abierta se comparte la vacante; con un ?vacante= que no existe, el perfil", async () => {
        const vacante = { id: 77, titulo: "Barista", descripcion: "Café", tipo_contrato: "MEDIO_TIEMPO", modalidad: "PRESENCIAL",
            municipio: null, sueldo_min: null, sueldo_max: null, horario: null, estatus: "ABIERTA", fecha_limite: null, createdAt: new Date() };
        mocks.findEmpresa.mockResolvedValue({ ...empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA), vacantes: [vacante] });
        const conVacante = await abrirPerfil(77);
        expect(propsDe(conVacante, mocks.ShareButton)).toMatchObject({
            title: "Barista", subtitulo: "Empresa Uno", url: `http://localhost:3000/e/${encodeId(EMPRESA_ID)}?vacante=${encodeId(77)}`,
        });

        const sinVacante = await abrirPerfil(999);
        expect(propsDe(sinVacante, mocks.ShareButton)).toMatchObject({ title: "Empresa Uno", url: `http://localhost:3000/e/${encodeId(EMPRESA_ID)}` });
    });

    it("RN-EMP-14 (HZ-48) abrir el perfil no crea el perfil de comunidad; sin él no hay «Seguir» ni «Reportar»", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
        mocks.findPerfil.mockResolvedValue(null);

        const pagina = await abrirPerfil();

        expect(mocks.crearPerfil).not.toHaveBeenCalled();
        expect(mocks.contarSeguimientos).not.toHaveBeenCalled();
        expect(propsDe(pagina, mocks.BotonSeguirEmpresa)).toBeNull();
        expect(propsDe(pagina, mocks.ModalReportar)).toBeNull();
        expect(propsDe(pagina, mocks.ShareButton)).not.toBeNull();
    });

    it("RN-GEN-01 con la comunidad apagada no consulta ni muestra «Seguir», «Reportar» ni sus publicaciones", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");

        const pagina = await abrirPerfil();

        expect(mocks.findPerfil).not.toHaveBeenCalled();
        expect(mocks.contarSeguimientos).not.toHaveBeenCalled();
        expect(mocks.findPublicaciones).not.toHaveBeenCalled();
        expect(propsDe(pagina, mocks.BotonSeguirEmpresa)).toBeNull();
        expect(propsDe(pagina, mocks.ModalReportar)).toBeNull();
        expect(propsDe(pagina, mocks.ShareButton)).not.toBeNull();
        vi.unstubAllEnvs();
    });

    it("RN-EMP-14 (HZ-46) sus publicaciones llevan el estado real de la empresa", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: USUARIO_EMPRESA_ID });
        mocks.findPublicaciones.mockResolvedValue([{
            id: 1, contenido: "Hola", audiencia: "PUBLICA", createdAt: new Date(), vacante: null, _count: { reacciones: 0 }, reacciones: false,
        }]);

        const pagina = await abrirPerfil();

        const tarjeta = propsDe(pagina, (await import("@/components/comunidad/PublicacionCard")).default);
        expect(tarjeta?.publicacion).toMatchObject({ empresa: { estatus_verificacion: EstatusEmpresa.PENDIENTE }, esMio: true });
    });

    it("HZ-63 (provisional) sin sesión solo aparecen estudiantes que compartieron su perfil", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));

        await abrirPerfil();

        const { where } = mocks.findExperiencias.mock.calls[0][0];
        expect(where.estudiante).toEqual({ ...ESTUDIANTE_VISIBLE, perfil_publico: true });
    });

    const empresaVisitante = (estatus_verificacion: EstatusEmpresa) => ({
        id: 50, rol: RolUsuario.EMPRESA, estadoCuenta: EstadoCuenta.ACTIVA, estudiante: null,
        empresa: { estatus_verificacion, usuario: { estadoCuenta: EstadoCuenta.ACTIVA } },
    });
    it.each([
        { caso: "una empresa aprobada", visitante: empresaVisitante(EstatusEmpresa.APROBADA), todos: true },
        { caso: "un estudiante activo", visitante: { id: 50, rol: RolUsuario.ESTUDIANTE, estadoCuenta: EstadoCuenta.ACTIVA, estudiante: { id: 2 }, empresa: null }, todos: true },
        { caso: "un admin activo", visitante: { id: 50, rol: RolUsuario.ADMIN, estadoCuenta: EstadoCuenta.ACTIVA, estudiante: null, empresa: null }, todos: true },
        { caso: "una empresa recién registrada, sin revisar", visitante: empresaVisitante(EstatusEmpresa.SIN_ENVIAR), todos: false },
        { caso: "una empresa suspendida", visitante: empresaVisitante(EstatusEmpresa.SUSPENDIDA), todos: false },
        { caso: "un estudiante sin verificar su correo", visitante: { id: 50, rol: RolUsuario.ESTUDIANTE, estadoCuenta: EstadoCuenta.PENDIENTE, estudiante: { id: 2 }, empresa: null }, todos: false },
    ])("HZ-63 (provisional) con la sesión de $caso, ¿ve a todos los que compartieron en el muro? $todos", async ({ visitante, todos }) => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: 50 });
        mocks.findUsuario.mockResolvedValue(visitante);

        await abrirPerfil();

        const { where } = mocks.findExperiencias.mock.calls[0][0];
        expect(where.estudiante).toEqual(todos ? ESTUDIANTE_VISIBLE : { ...ESTUDIANTE_VISIBLE, perfil_publico: true });
    });

    it("RN-EMP-14 solo se listan experiencias confirmadas, porque la tarjeta dice «Confirmada»", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));

        await abrirPerfil();

        const { where } = mocks.findExperiencias.mock.calls[0][0];
        expect(where.estatusConfirmacion).toEqual({ in: ["CONFIRMADA_EMPRESA", "CONFIRMADA_INSTITUCION", "ACREDITACION_AUTOMATICA"] });
    });

    it("RN-EMP-14 un admin con la cuenta desactivada no ve la vista previa", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: 1 });
        mocks.findUsuario.mockResolvedValue({ id: 1, rol: RolUsuario.ADMIN, estadoCuenta: EstadoCuenta.DESACTIVADA, estudiante: null, empresa: null });

        const pagina = await abrirPerfil();

        expect(isValidElement(pagina) && pagina.type).toBe(EmpresaNoDisponible);
    });

    it("RN-EMP-14 en la vista previa sus publicaciones no se reportan ni se comparten", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: USUARIO_EMPRESA_ID });
        mocks.findPublicaciones.mockResolvedValue([{
            id: 1, contenido: "Hola", audiencia: "PUBLICA", createdAt: new Date(), vacante: null, _count: { reacciones: 0 }, reacciones: false,
        }]);

        const pagina = await abrirPerfil();

        const tarjeta = propsDe(pagina, (await import("@/components/comunidad/PublicacionCard")).default);
        expect(tarjeta?.soloLectura).toBe(true);
    });

    it("DEC-090 con las acreditaciones apagadas (por defecto) no consulta ni muestra las experiencias compartidas", async () => {
        vi.stubEnv("INTERRUPTOR_ACREDITACIONES", undefined);
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", "true");
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
        mocks.getSession.mockResolvedValue({ userId: 7 });
        mocks.findUsuario.mockResolvedValue({ id: 7, rol: RolUsuario.ESTUDIANTE, estudiante: { id: 42 }, empresa: null });

        const pagina = await abrirPerfil();

        expect(mocks.findExperiencias).not.toHaveBeenCalled();
        // Evaluar pide una estadía acreditada: tampoco se busca
        expect(mocks.findExperiencia).not.toHaveBeenCalled();
        expect(contieneTexto(pagina, "Experiencias y Prácticas Compartidas")).toBe(false);
    });

    it("DEC-085 con el interruptor de testimonios apagado (por defecto) no se consultan ni se muestran", async () => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", undefined);
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));

        const pagina = await abrirPerfil();

        expect(mocks.testimonios).not.toHaveBeenCalled();
        expect(mocks.findExperiencia).not.toHaveBeenCalled();
        expect(propsDe(pagina, mocks.SeccionTestimonios)).toBeNull();
    });

    it("DEC-085 con el interruptor encendido se muestran los testimonios", async () => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", "true");
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));

        const pagina = await abrirPerfil();

        expect(mocks.testimonios).toHaveBeenCalledWith(EMPRESA_ID);
        expect(propsDe(pagina, mocks.SeccionTestimonios)).toMatchObject({ empresaId: EMPRESA_ID });
    });

    it("RN-GEN-05: seguidores y experiencias compartidas solo cuentan cuentas que se pueden mostrar", async () => {
        mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));

        await abrirPerfil();

        expect(mocks.contarSeguimientos).toHaveBeenCalledWith({
            where: { seguidoPerfilId: PERFIL_EMPRESA_ID, seguidor: PERFIL_VISIBLE },
        });
        const { where } = mocks.findExperiencias.mock.calls[0][0];
        expect(where).toMatchObject({ empresaId: EMPRESA_ID, compartidaEnMuro: true, estudiante: { usuario: ESTUDIANTE_VISIBLE.usuario } });
    });

    describe("botón de la vacante (RN-POS-03, RN-POS-04, HZ-66)", () => {
        const VACANTE_ID = 7;
        const ESTUDIANTE_ID = 30;
        const USUARIO_ESTUDIANTE_ID = 31;

        beforeEach(() => {
            mocks.findEmpresa.mockResolvedValue({
                ...empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA),
                vacantes: [{
                    id: VACANTE_ID, titulo: "Prácticas", descripcion: "Descripción", tipo_contrato: "ESTADIA",
                    modalidad: "PRESENCIAL", municipio: null, sueldo_min: null, sueldo_max: null, horario: null,
                    estatus: "ABIERTA", fecha_limite: null, createdAt: new Date("2026-11-01T12:00:00.000Z"),
                }],
            });
            mocks.getSession.mockResolvedValue({ userId: USUARIO_ESTUDIANTE_ID });
            mocks.findUsuario.mockResolvedValue({
                id: USUARIO_ESTUDIANTE_ID,
                rol: RolUsuario.ESTUDIANTE,
                estudiante: {
                    id: ESTUDIANTE_ID, cvArchivoId: 55, estado: "Quintana Roo", municipio: "Othón P. Blanco",
                    bio: "Estudiante", habilidades: ["React"], foto_perfil_url: null,
                },
            });
        });

        it("HZ-66 lee el estado, el motivo y la gracia de la postulación de ese estudiante en esa vacante", async () => {
            mocks.findPostulacion.mockResolvedValue(null);

            await abrirPerfil(VACANTE_ID);

            expect(mocks.findPostulacion).toHaveBeenCalledWith({
                where: { estudianteId_vacanteId: { estudianteId: ESTUDIANTE_ID, vacanteId: VACANTE_ID } },
                select: { estatus: true, motivoResolucion: true, editableHasta: true },
            });
        });

        const gracia = (minutos: number) => new Date(Date.now() + minutos * 60_000);
        it.each([
            { caso: "sin postulación", postulacion: null, estado: "PUEDE_POSTULAR" },
            { caso: "cancelada con la cuenta", postulacion: { estatus: EstatusPostulacion.CANCELADA, motivoResolucion: MOTIVO_CUENTA_DESACTIVADA, editableHasta: gracia(1) }, estado: "CANCELADA_CON_LA_CUENTA" },
            { caso: "cancelada por el estudiante y fuera de la gracia", postulacion: { estatus: EstatusPostulacion.CANCELADA, motivoResolucion: null, editableHasta: gracia(-1) }, estado: "CANCELADA" },
            { caso: "cancelada por el estudiante dentro de la gracia", postulacion: { estatus: EstatusPostulacion.CANCELADA, motivoResolucion: null, editableHasta: gracia(1) }, estado: "PUEDE_POSTULAR" },
            { caso: "en revisión", postulacion: { estatus: EstatusPostulacion.EN_REVISION, motivoResolucion: null, editableHasta: gracia(-1) }, estado: "YA_POSTULADO" },
        ])("HZ-66 $caso: el botón recibe $estado", async ({ postulacion, estado }) => {
            mocks.findPostulacion.mockResolvedValue(postulacion);

            const pagina = await abrirPerfil(VACANTE_ID);

            expect(propsDelBotonPostular(pagina)).toMatchObject({ vacanteId: VACANTE_ID, estadoPostulacion: estado });
        });

        it("RN-POS-02 sin foto ni experiencia, con lo básico, el perfil está listo para postular", async () => {
            mocks.findPostulacion.mockResolvedValue(null);

            const pagina = await abrirPerfil(VACANTE_ID);

            expect(propsDelBotonPostular(pagina)).toMatchObject({ esPerfilCompleto: true, faltantesPerfil: [] });
        });

        it("RN-POS-02 pasa al botón solo lo que falta, para el aviso «Perfil Incompleto»", async () => {
            mocks.findUsuario.mockResolvedValue({
                id: USUARIO_ESTUDIANTE_ID, rol: RolUsuario.ESTUDIANTE,
                estudiante: { id: ESTUDIANTE_ID, cvArchivoId: null, estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: null, habilidades: ["React"], perfil_completado_at: new Date() },
            });
            mocks.findPostulacion.mockResolvedValue(null);

            const pagina = await abrirPerfil(VACANTE_ID);

            expect(propsDelBotonPostular(pagina)).toMatchObject({ esPerfilCompleto: false, faltantesPerfil: ["Biografía", "CV"] });
        });

        it.each([
            { caso: "si puede postular", postulacion: null, sale: true },
            { caso: "no con una cancelada con la cuenta", postulacion: { estatus: EstatusPostulacion.CANCELADA, motivoResolucion: MOTIVO_CUENTA_DESACTIVADA, editableHasta: gracia(1) }, sale: false },
            { caso: "no con una cancelada fuera de la gracia", postulacion: { estatus: EstatusPostulacion.CANCELADA, motivoResolucion: null, editableHasta: gracia(-1) }, sale: false },
            { caso: "no con una ya enviada", postulacion: { estatus: EstatusPostulacion.ENVIADA, motivoResolucion: null, editableHasta: gracia(1) }, sale: false },
        ])("HZ-66 con la vacante guardada, el aviso «Continúa tu postulación» sale $caso", async ({ postulacion, sale }) => {
            mocks.leerIntencion.mockResolvedValue({ vacanteId: VACANTE_ID, redirect: "/x", usuarioId: USUARIO_ESTUDIANTE_ID });
            mocks.findPostulacion.mockResolvedValue(postulacion);

            const pagina = await abrirPerfil(VACANTE_ID);

            expect(contieneTexto(pagina, "Continúa tu postulación cuando estés listo.")).toBe(sale);
        });
    });

    describe("generateMetadata", () => {
        const pedirMetadata = () => generateMetadata({
            params: Promise.resolve({ id: encodeId(EMPRESA_ID) }),
            searchParams: Promise.resolve({}),
        });

        it.each([
            ["con la cuenta desactivada", EstatusEmpresa.APROBADA, EstadoCuenta.DESACTIVADA],
            ["sin aprobar", EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA],
        ])("RN-EMP-14 ni el título ni la vista previa del enlace muestran a una empresa %s", async (_caso, estatus, estadoCuenta) => {
            mocks.findEmpresa.mockResolvedValue(empresaFixture(estatus, estadoCuenta));

            await expect(pedirMetadata()).resolves.toEqual({ title: "Empresa no disponible | Joby", robots: { index: false } });
        });

        it("RN-EMP-14 un admin activo, que ve la vista previa, sí ve el nombre en la pestaña", async () => {
            mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA));
            mocks.getSession.mockResolvedValue({ userId: 1 });
            mocks.findUsuario.mockResolvedValue({ rol: RolUsuario.ADMIN, estadoCuenta: EstadoCuenta.ACTIVA });
            await expect(pedirMetadata()).resolves.toMatchObject({ title: "Empresa Uno | Perfil Corporativo" });

            mocks.findUsuario.mockResolvedValue({ rol: RolUsuario.EMPRESA, estadoCuenta: EstadoCuenta.ACTIVA });
            await expect(pedirMetadata()).resolves.toEqual({ title: "Empresa no disponible | Joby", robots: { index: false } });
        });

        it("RN-GEN-05: da el nombre de una empresa visible o a su dueño", async () => {
            mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
            await expect(pedirMetadata()).resolves.toMatchObject({ title: "Empresa Uno | Perfil Corporativo" });

            mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA));
            mocks.getSession.mockResolvedValue({ userId: USUARIO_EMPRESA_ID });
            await expect(pedirMetadata()).resolves.toMatchObject({ title: "Empresa Uno | Perfil Corporativo" });
        });

        it("RN-EMP-14 (DEC-072) pide a los buscadores no indexar el perfil, aunque la empresa sea visible", async () => {
            mocks.findEmpresa.mockResolvedValue(empresaFixture(EstatusEmpresa.APROBADA, EstadoCuenta.ACTIVA));
            await expect(pedirMetadata()).resolves.toMatchObject({ robots: { index: false } });

            mocks.findEmpresa.mockResolvedValue(null);
            await expect(pedirMetadata()).resolves.toEqual({ title: "Empresa no encontrada", robots: { index: false } });
        });
    });
});
