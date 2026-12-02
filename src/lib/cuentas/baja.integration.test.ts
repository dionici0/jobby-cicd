// @vitest-environment node
// La baja del estudiante y su borrado a los 15 días, contra PostgreSQL de verdad (RN-CTA-12, RN-CTA-19,
// RN-POS-03, HZ-37, HZ-65). Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local
// (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
import bcrypt from "bcryptjs";
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = vi.hoisted(() => {
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    const vacio = { url: undefined as string | undefined, client: undefined as PrismaClient | undefined, sesion: null as null | { userId: number } };
    if (!elegida) return vacio;
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "5");
    return { ...vacio, url: url.toString() };
});

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => runtime.sesion), createSession: vi.fn() }));
vi.mock("@/lib/auth/requireUser", () => ({
    getUsuarioAutenticado: vi.fn(async () => runtime.sesion && runtime.client!.user.findUnique({
        where: { id: runtime.sesion.userId }, include: { estudiante: true, empresa: true, admin: true },
    })),
}));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn(async () => ({ success: true })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined, delete: vi.fn() })), headers: vi.fn(async () => ({ get: () => null })) }));

import { suspenderCuentaEstudiante } from "@/actions/perfil/cuenta";
import { reactivarPostulacionAction } from "@/actions/postulaciones";
import { AVISO_CANCELADA_CON_LA_CUENTA } from "@/lib/reglasPostulacion";
import { borrarCuentasProgramadas } from "@/lib/tareaDiaria/cuentasProgramadas";
import { hoyEnChetumal } from "@/lib/fechasChetumal";

const PREFIJO = "kan34-baja";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;
const CLAVE = "Clave12345";

describe.skipIf(!runtime.url)("baja del estudiante y borrado a los 15 días en PostgreSQL", () => {
    const db = () => runtime.client!;
    const hace = (minutos: number) => new Date(Date.now() - minutos * 60 * 1000);
    let universidadId = 0;
    let carreraId = 0;
    const ids = {} as Record<string, number>;

    async function limpiar() {
        await db().reporte.deleteMany({ where: { claveDeduplicacion: { startsWith: PREFIJO } } });
        await db().passwordResetToken.deleteMany({ where: { email: { contains: PREFIJO } } });
        await db().publicacion.deleteMany({ where: { contenido: { startsWith: PREFIJO } } });
        await db().conversacion.deleteMany({ where: { vacante: { titulo: { startsWith: PREFIJO } } } });
        await db().postulacion.deleteMany({ where: { vacante: { titulo: { startsWith: PREFIJO } } } });
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    beforeAll(async () => {
        await limpiar();
        universidadId = (await db().universidad.create({ data: { nombre: `U ${PREFIJO}`, siglas: PREFIJO, tipo_periodo: "C" } })).id;
        carreraId = (await db().carrera.create({ data: { nombre: `C ${PREFIJO}` } })).id;

        const ana = await db().user.create({ data: {
            correo: correo("ana"), password_hash: await bcrypt.hash(CLAVE, 4), rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre: "Ana", apellidoPaterno: "Baja", matricula: "KAN3400001",
                tipos_contrato: [], habilidades: ["SQL"], idiomas: [],
            } },
        }, include: { estudiante: true } });
        const empresa = await db().user.create({ data: {
            correo: correo("empresa"), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA", verifiedAt: new Date(),
            empresa: { create: {
                nombre_comercial: "Acme Baja", nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                fotos_empresa: [], estatus_verificacion: "APROBADA",
            } },
        }, include: { empresa: true } });
        ids.ana = ana.id;
        ids.estudiante = ana.estudiante!.id;
        // RN-POS-05 (DEC-042): un solo archivo de CV, el del perfil, que referencian sus postulaciones
        const cv = await db().archivoCV.create({ data: {
            estudianteId: ids.estudiante, hash: "a".repeat(64), contenido: new Uint8Array(Buffer.from("%PDF-1.4 Ana")), tamano: 12,
        } });
        await db().estudiante.update({ where: { id: ids.estudiante }, data: { cvArchivoId: cv.id } });
        ids.cv = cv.id;
        ids.empresaUsuario = empresa.id;

        const vacante = (titulo: string) => db().vacante.create({ data: {
            empresaId: empresa.empresa!.id, titulo: `${PREFIJO} ${titulo}`, descripcion: "Prueba", tipo_contrato: "ESTADIA",
            modalidad: "PRESENCIAL", habilidades_req: [], idiomas_req: [], estatus: "ABIERTA",
        } });
        const postular = async (titulo: string, estatus: "ENVIADA" | "EN_REVISION" | "ACEPTADA" | "RECHAZADA", editableHasta: Date) => {
            const v = await vacante(titulo);
            const p = await db().postulacion.create({ data: {
                estudianteId: ids.estudiante, vacanteId: v.id, estatus, editableHasta,
                cvArchivoId: ids.cv, perfil_snapshot: { version: 2, identidad: { nombre: "Ana" } },
            } });
            ids[titulo] = p.id;
            return { v, p };
        };
        await postular("enviada", "ENVIADA", hace(60));
        await postular("revision", "EN_REVISION", hace(60));
        const { v: vSeleccion, p: pSeleccion } = await postular("seleccionada", "ACEPTADA", hace(60));
        await db().asignacionPlaza.create({ data: {
            vacanteId: vSeleccion.id, postulacionId: pSeleccion.id, estatus: "RESERVADA", expiraAt: new Date(Date.now() + 86400000),
        } });
        // Otra seleccionada que ya había declinado su oferta: su asignación es historial
        const { v: vDeclinada, p: pDeclinada } = await postular("declinada", "ACEPTADA", hace(60));
        await db().asignacionPlaza.create({ data: {
            vacanteId: vDeclinada.id, postulacionId: pDeclinada.id, estatus: "DECLINADA", expiraAt: hace(10), respondidaAt: hace(20),
        } });
        await postular("rechazada", "RECHAZADA", hace(60));
        await postular("gracia", "ENVIADA", new Date(Date.now() + 3 * 60 * 1000));

        // Chat con la empresa por la postulación seleccionada, con un documento compartido
        const perfilAna = await db().perfilComunidad.create({ data: { estudianteId: ids.estudiante, presenciaSocialActiva: true } });
        const perfilEmpresa = await db().perfilComunidad.create({ data: { empresaId: empresa.empresa!.id, presenciaSocialActiva: true } });
        const solicitud = await db().solicitudContacto.create({ data: {
            emisorPerfilId: perfilEmpresa.id, receptorPerfilId: perfilAna.id, contexto: "POSTULACION", postulacionId: pSeleccion.id,
            vacanteId: vSeleccion.id, mensaje: "Hola", estatus: "ACEPTADA", expiraAt: new Date(Date.now() + 86400000),
        } });
        const conversacion = await db().conversacion.create({ data: {
            solicitudId: solicitud.id, contexto: "POSTULACION", postulacionId: pSeleccion.id, vacanteId: vSeleccion.id, estatus: "ACTIVA",
            participantes: { create: [{ perfilId: perfilEmpresa.id }, { perfilId: perfilAna.id }] },
        } });
        const documento = await db().documentoEstudiante.create({ data: {
            estudianteId: ids.estudiante, tipo: "CV", titulo: "Mi CV", archivoUrl: "data:application/pdf;base64,QQ==",
            archivoNombre: "cv.pdf", archivoMime: "application/pdf", archivoPesoBytes: 1,
        } });
        const permiso = await db().permisoDocumento.create({ data: {
            documentoId: documento.id, conversacionId: conversacion.id, otorgadoPorPerfilId: perfilAna.id, beneficiarioPerfilId: perfilEmpresa.id,
        } });
        await db().mensaje.createMany({ data: [
            { conversacionId: conversacion.id, emisorPerfilId: perfilEmpresa.id, emisorUsuarioId: empresa.id, secuencia: 1, claveIdempotencia: `${PREFIJO}-1`, cuerpo: "¿Puedes el lunes?" },
            { conversacionId: conversacion.id, emisorPerfilId: perfilAna.id, emisorUsuarioId: ana.id, secuencia: 2, claveIdempotencia: `${PREFIJO}-2`, cuerpo: "Sí, ahí estaré", documentoPermisoId: permiso.id },
        ] });

        // Comunidad: su publicación, su comentario en la de la empresa y reportes hacia los dos lados
        const suya = await db().publicacion.create({ data: { autorPerfilId: perfilAna.id, creadoPorUsuarioId: ana.id, contenido: `${PREFIJO} de Ana` } });
        const deEmpresa = await db().publicacion.create({ data: {
            autorPerfilId: perfilEmpresa.id, creadoPorUsuarioId: empresa.id, empresaId: empresa.empresa!.id, contenido: `${PREFIJO} de Acme`,
        } });
        const comentario = await db().comentarioPublicacion.create({ data: {
            publicacionId: deEmpresa.id, autorPerfilId: perfilAna.id, autorUsuarioId: ana.id, contenido: "¡Felicidades!",
        } });
        await db().reporte.create({ data: {
            tipoDestino: "PUBLICACION", tipo: "SPAM", publicacionId: deEmpresa.id, claveDeduplicacion: `${PREFIJO}-hecho`,
            denunciantePerfilId: perfilAna.id, denuncianteUsuarioId: ana.id,
        } });
        await db().reporte.create({ data: {
            tipoDestino: "PERFIL_ESTUDIANTE", tipo: "SPAM", perfilReportadoId: perfilAna.id, claveDeduplicacion: `${PREFIJO}-recibido`,
            denunciantePerfilId: perfilEmpresa.id, denuncianteUsuarioId: empresa.id,
            evidencia: { create: { contenidoTexto: "Estudiante: Ana Baja. Carrera: TI", metadatosSnapshot: { estudianteId: ids.estudiante } } },
        } });
        await db().reporte.create({ data: {
            tipoDestino: "PUBLICACION", tipo: "SPAM", publicacionId: suya.id, claveDeduplicacion: `${PREFIJO}-su-publicacion`,
            denunciantePerfilId: perfilEmpresa.id, denuncianteUsuarioId: empresa.id,
            evidencia: { create: { contenidoTexto: `${PREFIJO} de Ana`, metadatosSnapshot: { autorNombre: "Ana Baja", version: 1 } } },
        } });
        // Su testimonio de una estadía, reportado por la empresa
        const experiencia = await db().experienciaEstudiante.create({ data: {
            estudianteId: ids.estudiante, perfilId: perfilAna.id, empresaId: empresa.empresa!.id, puestoFuncion: "Soporte", fechaInicio: hace(60 * 24 * 90),
        } });
        const testimonio = await db().testimonioEmpresa.create({ data: {
            empresaId: empresa.empresa!.id, estudianteId: ids.estudiante, experienciaId: experiencia.id,
            calidadAprendizaje: 4, apoyoTutorEmpresarial: 4, ambienteLaboral: 4, cumplimientoApoyos: 4,
        } });
        await db().reporte.create({ data: {
            tipoDestino: "TESTIMONIO_EMPRESA", tipo: "SPAM", testimonioId: testimonio.id, claveDeduplicacion: `${PREFIJO}-testimonio`,
            denunciantePerfilId: perfilEmpresa.id, denuncianteUsuarioId: empresa.id,
        } });
        // Reacciona y comparte la publicación de la empresa
        await db().reaccionPublicacion.create({ data: { publicacionId: deEmpresa.id, perfilId: perfilAna.id } });
        await db().compartidoPublicacion.create({ data: { publicacionId: deEmpresa.id, actorPerfilId: perfilAna.id, plataforma: "LINK_COPIADO" } });
        await db().publicacion.update({ where: { id: deEmpresa.id }, data: { conteoReacciones: 1, conteoCompartidos: 1 } });
        await db().seguimiento.create({ data: { seguidorPerfilId: perfilAna.id, seguidoPerfilId: perfilEmpresa.id } });
        // Su enlace de recuperación y un correo suyo en cola
        await db().passwordResetToken.create({ data: { email: correo("ana"), tokenHash: `${PREFIJO}-hash`, expiresAt: new Date(Date.now() + 60000) } });
        await db().outboxEvento.create({ data: {
            tipo: "CAMBIO_ESTATUS", destinatarioEmail: correo("ana"), destinatarioNombre: "Ana Baja", asunto: "Prueba", titulo: "Prueba",
            mensaje: "Hola Ana", claveDeduplicacion: `${PREFIJO}-outbox-ana`, estado: "ENVIADO",
        } });
        Object.assign(ids, {
            conversacion: conversacion.id, documento: documento.id, permiso: permiso.id, suya: suya.id, comentario: comentario.id,
            perfilEmpresa: perfilEmpresa.id, solicitud: solicitud.id, deEmpresa: deEmpresa.id, testimonio: testimonio.id,
        });
    });

    afterAll(async () => {
        await limpiar();
        await db().carrera.deleteMany({ where: { nombre: `C ${PREFIJO}` } });
        await db().universidad.deleteMany({ where: { siglas: PREFIJO } });
        await db().$disconnect();
    });

    it("RN-CTA-12 la baja cancela lo que estaba en proceso, conserva lo terminado y avisa a la empresa del seleccionado", async () => {
        runtime.sesion = { userId: ids.ana };
        expect(await suspenderCuentaEstudiante({ passwordActual: CLAVE })).toEqual({ success: true });

        const estatus = async (clave: string) => db().postulacion.findUniqueOrThrow({ where: { id: ids[clave] } });
        for (const clave of ["enviada", "revision", "gracia"]) {
            expect(await estatus(clave)).toMatchObject({ estatus: "CANCELADA", motivoResolucion: "BAJA_ESTUDIANTE" });
        }
        expect((await estatus("seleccionada")).estatus).toBe("ACEPTADA");
        expect((await estatus("declinada")).estatus).toBe("ACEPTADA");
        expect((await estatus("rechazada")).estatus).toBe("RECHAZADA");
        expect(await db().postulacion.count({ where: { estudianteId: ids.estudiante } })).toBe(6);

        // DEC-024 (KAN-41): ya no hay plazas que liberar; las asignaciones antiguas se quedan como historial
        expect((await db().asignacionPlaza.findUniqueOrThrow({ where: { postulacionId: ids.seleccionada } })).estatus).toBe("RESERVADA");
        expect((await db().asignacionPlaza.findUniqueOrThrow({ where: { postulacionId: ids.declinada } })).estatus).toBe("DECLINADA");
        // Un aviso a la empresa por cada selección, en su campana y sin el nombre. Sin plazas, ya no se mira si
        // una asignación antigua estaba declinada
        const avisos = await db().notificacion.findMany({ where: { usuarioId: ids.empresaUsuario } });
        expect(avisos.map((a) => a.titulo)).toEqual(["Una persona seleccionada ya no está disponible", "Una persona seleccionada ya no está disponible"]);
        expect(avisos[0].mensaje).toContain("ya no está disponible en Joby");
        expect(avisos[0].mensaje).not.toContain("Ana");
        // RN-NOT-03: a la empresa no le llega correo por esto
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: correo("empresa") } })).toBe(0);
        expect((await db().user.findUniqueOrThrow({ where: { id: ids.ana } })).estadoCuenta).toBe("BAJA_SOLICITADA");
    });

    it("RN-POS-03 RN-CTA-19 al reactivar la cuenta, la postulación cancelada con la baja no se reactiva aunque siga en su gracia", async () => {
        await db().user.update({ where: { id: ids.ana }, data: { estadoCuenta: "ACTIVA", deletedAt: null, scheduledDeletionAt: null } });
        expect(await reactivarPostulacionAction(ids.gracia)).toEqual({ error: AVISO_CANCELADA_CON_LA_CUENTA });
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: ids.gracia } })).estatus).toBe("CANCELADA");
        // Vuelve a pedir su baja para la prueba del borrado
        await db().user.update({ where: { id: ids.ana }, data: { estadoCuenta: "BAJA_SOLICITADA", deletedAt: new Date() } });
    });

    it("RN-CTA-19 HZ-37 HZ-65 a los 15 días se borra la cuenta aunque tenga chat, documentos, publicaciones, un testimonio reportado y reacciones", async () => {
        await db().user.update({ where: { id: ids.ana }, data: { scheduledDeletionAt: hace(60 * 48) } });
        const hoy = hoyEnChetumal();
        const resultado = await borrarCuentasProgramadas({ hoy, presupuesto: { agotado: () => false } });
        expect(resultado.fallidos).toBe(0);
        expect(await db().user.findUnique({ where: { id: ids.ana } })).toBeNull();
        expect(await db().estudiante.findUnique({ where: { id: ids.estudiante } })).toBeNull();
        expect(await db().documentoEstudiante.findUnique({ where: { id: ids.documento } })).toBeNull();
        expect(await db().permisoDocumento.findUnique({ where: { id: ids.permiso } })).toBeNull();
        // Su testimonio se borra con la cuenta; el reporte sobre él se conserva
        expect(await db().testimonioEmpresa.findUnique({ where: { id: ids.testimonio } })).toBeNull();
        expect(await db().reporte.findUniqueOrThrow({ where: { claveDeduplicacion: `${PREFIJO}-testimonio` } })).toMatchObject({ testimonioId: null });
        // Sus reacciones y compartidos se borran y los contadores bajan
        expect(await db().publicacion.findUniqueOrThrow({ where: { id: ids.deEmpresa } })).toMatchObject({ conteoReacciones: 0, conteoCompartidos: 0 });
        // Su correo ya no queda en la cola ni en un enlace de recuperación
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: correo("ana") } })).toBe(0);
        expect(await db().passwordResetToken.count({ where: { email: correo("ana") } })).toBe(0);
    });

    it("RN-CTA-12 las postulaciones se conservan sin estudiante, sin copia del perfil y sin CV", async () => {
        const conservadas = await db().postulacion.findMany({
            where: { id: { in: ["enviada", "revision", "seleccionada", "declinada", "rechazada", "gracia"].map((c) => ids[c]) } },
        });
        expect(conservadas).toHaveLength(6);
        for (const p of conservadas) {
            expect(p).toMatchObject({ estudianteId: null, cvArchivoId: null, perfil_snapshot: null });
        }
        // RN-CTA-19: el archivo del CV se borra con la cuenta
        expect(await db().archivoCV.count({ where: { id: ids.cv } })).toBe(0);
    });

    it("RN-CTA-19 la conversación, los mensajes, su publicación, su comentario y los reportes se conservan sin autor (PM, 2026-11-05)", async () => {
        const conversacion = await db().conversacion.findUniqueOrThrow({ where: { id: ids.conversacion }, include: { participantes: true, mensajes: { orderBy: { secuencia: "asc" } } } });
        expect(conversacion.participantes.map((p) => p.perfilId)).toEqual([ids.perfilEmpresa]);
        expect(conversacion.mensajes.map((m) => [m.cuerpo, m.emisorPerfilId === null, m.documentoPermisoId])).toEqual([
            ["¿Puedes el lunes?", false, null],
            ["Sí, ahí estaré", true, null],
        ]);
        expect(await db().solicitudContacto.findUniqueOrThrow({ where: { id: ids.solicitud } })).toMatchObject({
            receptorPerfilId: null, mensaje: "Invitación de chat a un estudiante que se dio de baja.",
        });
        expect(await db().publicacion.findUniqueOrThrow({ where: { id: ids.suya } })).toMatchObject({ autorPerfilId: null, creadoPorUsuarioId: null });
        expect(await db().comentarioPublicacion.findUniqueOrThrow({ where: { id: ids.comentario } })).toMatchObject({ autorPerfilId: null, autorUsuarioId: null });
        expect(await db().reporte.findUniqueOrThrow({ where: { claveDeduplicacion: `${PREFIJO}-hecho` } })).toMatchObject({ denunciantePerfilId: null, denuncianteUsuarioId: null });
        const recibido = await db().reporte.findUniqueOrThrow({ where: { claveDeduplicacion: `${PREFIJO}-recibido` }, include: { evidencia: true } });
        expect(recibido).toMatchObject({ perfilReportadoId: null, evidencia: { contenidoTexto: "Estudiante dado de baja", metadatosSnapshot: {} } });
        // La evidencia de su publicación reportada conserva el texto, pero no su nombre
        const deSuPublicacion = await db().reporteEvidencia.findFirstOrThrow({ where: { reporte: { claveDeduplicacion: `${PREFIJO}-su-publicacion` } } });
        expect(deSuPublicacion).toMatchObject({ contenidoTexto: `${PREFIJO} de Ana`, metadatosSnapshot: { autorNombre: "Estudiante dado de baja", version: 1 } });
    });
});
