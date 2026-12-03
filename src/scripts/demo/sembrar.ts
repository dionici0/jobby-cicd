import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { AutorMensaje, PrismaClient, RolUsuario, type EstatusPostulacion, type Prisma } from "@prisma/client";
import { hoyEnChetumal, sumarDias } from "@/lib/fechasChetumal";
import { fechaLimiteParaGuardar } from "@/lib/vacanteFechaLimite";
import { construirSnapshotPerfil, construirSnapshotVacante } from "@/lib/postulaciones/snapshot";
import { AVISO_SELECCION, MENSAJES_PREDETERMINADOS, TITULO_SELECCION, tituloDecision } from "@/lib/postulaciones/textosDecision";
import { CAUSA_CIERRE_EMPRESA, CAUSA_EMPRESA_DESACTIVADA, armarResolucionCierre } from "@/lib/postulaciones/cierreVacante";
import { huellaConstancia } from "@/lib/empresas/constanciaValidada";
import { avisoDiscrepancia, avisoRechazo, avisoSuspension } from "@/lib/empresas/textosRevision";
import {
    ACCION_CSF_REVISADA, ACCION_EMPRESA_APROBADA, ACCION_EMPRESA_RECHAZADA, ACCION_EMPRESA_SUSPENDIDA, ACCION_SOLICITUD_ENVIADA,
} from "@/lib/empresas/accionesBitacora";
import {
    ACCION_CUENTA_DESACTIVADA, ACCION_VACANTE_VENCIDA, ACTOR_ADMIN, ACTOR_EMPRESA, ACTOR_SISTEMA, OBJETIVO_CUENTA, OBJETIVO_EMPRESA,
    OBJETIVO_ESTUDIANTE, OBJETIVO_PUBLICACION, OBJETIVO_REPORTE, OBJETIVO_VACANTE, nombreDeAdmin,
} from "@/lib/cuentas/bitacora";
import { textosSolicitudEmpresa } from "@/lib/notificaciones/solicitudEmpresa";
import { rutaCasoModeracion } from "@/lib/comunidad/avisosModeracion";
import { DESTINO_EN_FRASE, ETIQUETA_TIPO_REPORTE } from "@/lib/comunidad/medidasModeracion";
import type { CVData } from "@/lib/pdf/PlantillaCV";
import { describirBase } from "../produccion/revision";
import { CARRERAS_POR_ID, type EstudianteDemo } from "./datos/estudiantes";
import type { EmpresaDemo } from "./datos/empresas";
import type { AutorDemo, ComentarioDemo } from "./datos/comunidad";
import { CUENTAS, armarCuentas, correoFinal, type ClaveCuenta, type CuentasDemo } from "./cuentas";
import { avatarEstudiante, fotoEmpresa, logoEmpresa, portadaEmpresa } from "./imagenes";
import { constanciaDemo, cvEnPdf } from "./documentos";
import { archivoCredenciales, cargarEntorno, leerOpciones, revisarDestino } from "./opciones";
import {
    DATOS_DEMO, ESTADO, cierreVacante, hace, lineaEmpresa, perfilCompleto, revisarDatos,
} from "./reglas";

// `npm run demo:sembrar`: siembra los datos de demostración del lote 14 (docs/siembra-demo.md). Todo va en una sola
// transacción: si algo falla, la base queda como estaba. No crea correos en la cola: la siembra no le escribe a nadie.

const RAIZ = path.resolve(__dirname, "..", "..", "..");
const UNIVERSIDAD = { nombre: "Universidad Tecnológica de Chetumal", siglas: "UTCH", tipo_periodo: "CUATRIMESTRE" };
/** Lo que pasó hace más de esto ya se leyó en la campana. */
const DIAS_AVISO_LEIDO = 3;

type Tx = Prisma.TransactionClient;

type RecursosEmpresa = { logo: string | null; fotos: string[]; portada: string | null; csf: string | null };
type RecursosEstudiante = { foto: string | null; cv: Buffer | null };
/** Lo que se dibuja, se genera y se cifra antes de abrir la transacción. */
type Recursos = {
    empresas: Map<string, RecursosEmpresa>;
    estudiantes: Map<string, RecursosEstudiante>;
    /** Las cuentas inventadas tienen una contraseña al azar que nadie conoce. */
    hashSinAcceso: string;
    hashDemo: Map<string, string>;
};

type Contexto = {
    tx: Tx;
    ahora: Date;
    cuentas: CuentasDemo;
    admin: { id: number; usuarioId: number; nombre: string | null };
    carreras: Map<string, number>;
    universidadId: number;
    empresas: Map<string, { id: number; usuarioId: number; perfilId: number | null; nombre: string }>;
    estudiantes: Map<string, { id: number; usuarioId: number; perfilId: number | null; cvArchivoId: number | null }>;
    vacantes: Map<string, { id: number; titulo: string; empresa: string; cierre: Date | null }>;
    avisados: Set<number>;
    recursos: Recursos;
};

function mesesAtras(ahora: Date, meses: number): Date {
    const fecha = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - meses, 1, 12));
    return fecha;
}

/** `n` instantes repartidos entre dos (sin tocar los extremos). */
function repartir(inicio: Date, fin: Date, n: number): Date[] {
    const paso = (fin.getTime() - inicio.getTime()) / (n + 1);
    return Array.from({ length: n }, (_, i) => new Date(inicio.getTime() + paso * (i + 1)));
}

function datosCV(e: EstudianteDemo, correo: string, foto: string | null, ahora: Date): CVData {
    return {
        nombre: e.nombre,
        apellidoPaterno: e.apellidoPaterno,
        apellidoMaterno: e.apellidoMaterno ?? "",
        correo,
        telefono: e.telefono ?? undefined,
        municipio: e.municipio,
        estado: ESTADO,
        carrera: e.carrera,
        habilidades: e.habilidades,
        idiomas: e.idiomas,
        bio: e.bio ?? "",
        foto_perfil_url: foto ?? undefined,
        experiencias: e.experiencias.map((x) => ({
            puesto: x.puesto, empresa: x.empresa, logros: x.logros,
            fechaInicio: mesesAtras(ahora, x.inicioHaceMeses), fechaFin: x.finHaceMeses === null ? null : mesesAtras(ahora, x.finHaceMeses),
        })),
        proyectos: e.proyectos.map((p) => ({
            nombre: p.nombre, puntos_clave: p.puntos_clave,
            fechaInicio: mesesAtras(ahora, p.inicioHaceMeses), fechaFin: p.finHaceMeses === null ? null : mesesAtras(ahora, p.finHaceMeses),
        })),
        educacion_extra: e.educacion,
    };
}

async function prepararRecursos(cuentas: CuentasDemo, ahora: Date): Promise<Recursos> {
    const recursos: Recursos = {
        empresas: new Map(), estudiantes: new Map(),
        hashSinAcceso: await bcrypt.hash(randomBytes(32).toString("base64url"), 10),
        hashDemo: new Map(await Promise.all(CUENTAS.map(async (c) => [c, await bcrypt.hash(cuentas[c].password, 10)] as const))),
    };
    for (const e of DATOS_DEMO.empresas) {
        const fotos = DATOS_DEMO.fotos[e.clave];
        const conPerfil = e.estadoDemo !== "SIN_ENVIAR";
        const linea = lineaEmpresa(e);
        recursos.empresas.set(e.clave, {
            logo: conPerfil ? await logoEmpresa(e.sigla, e.colores) : null,
            fotos: conPerfil && fotos ? await Promise.all(fotos.fotos.map(fotoEmpresa)) : [],
            portada: conPerfil && fotos?.banner ? await portadaEmpresa(fotos.banner) : null,
            csf: linea.solicitud !== null ? await constanciaDemo(e, hace(ahora, linea.solicitud + 2)) : null,
        });
    }
    let indice = 0;
    for (const e of DATOS_DEMO.estudiantes) {
        if (!e.conFotoYCv) {
            recursos.estudiantes.set(e.clave, { foto: null, cv: null });
            continue;
        }
        const foto = await avatarEstudiante(e.nombre, e.apellidoPaterno);
        const cv = await cvEnPdf(datosCV(e, correoFinal(cuentas, e), foto, ahora), indice++);
        recursos.estudiantes.set(e.clave, { foto, cv });
    }
    return recursos;
}

/** Un aviso en la campana; lo viejo ya está leído. */
async function avisar(ctx: Contexto, aviso: {
    usuarioId: number; titulo: string; mensaje: string; enlace: string; cuando: Date;
    tipo?: Prisma.NotificacionCreateInput["tipo"]; datos?: Prisma.InputJsonValue; actorPerfilId?: number | null;
}) {
    const leida = ctx.ahora.getTime() - aviso.cuando.getTime() > DIAS_AVISO_LEIDO * 86_400_000;
    await ctx.tx.notificacion.create({
        data: {
            usuarioId: aviso.usuarioId, tipo: aviso.tipo ?? "GENERAL", titulo: aviso.titulo, mensaje: aviso.mensaje, enlace: aviso.enlace,
            datos: aviso.datos, actorPerfilId: aviso.actorPerfilId ?? null, createdAt: aviso.cuando,
            leidaAt: leida ? new Date(aviso.cuando.getTime() + 2 * 3_600_000) : null,
        },
    });
    ctx.avisados.add(aviso.usuarioId);
}

async function bitacora(ctx: Contexto, entrada: {
    actor: "ADMIN" | "EMPRESA" | "SISTEMA"; accion: string; objetivoTipo: string; objetivoId: number; cuando: Date;
    motivo?: string | null; antes?: Prisma.InputJsonValue; despues?: Prisma.InputJsonValue;
}) {
    const esAdmin = entrada.actor === ACTOR_ADMIN;
    await ctx.tx.bitacoraAdmin.create({
        data: {
            actorTipo: entrada.actor, adminId: esAdmin ? ctx.admin.id : null, actorNombre: esAdmin ? ctx.admin.nombre : null,
            accion: entrada.accion, objetivoTipo: entrada.objetivoTipo, objetivoId: entrada.objetivoId, motivo: entrada.motivo ?? null,
            antes: entrada.antes, despues: entrada.despues, createdAt: entrada.cuando,
        },
    });
}

async function crearUsuario(ctx: Contexto, datos: { correo: string; demo: ClaveCuenta | undefined; rol: RolUsuario; registro: Date }) {
    return ctx.tx.user.create({
        data: {
            correo: datos.correo,
            password_hash: datos.demo ? ctx.recursos.hashDemo.get(datos.demo)! : ctx.recursos.hashSinAcceso,
            rol: datos.rol,
            estadoCuenta: "ACTIVA",
            estadoCuentaAt: datos.registro,
            verifiedAt: new Date(datos.registro.getTime() + 10 * 60_000),
            aceptaTerminos: true,
            terminosAceptadosAt: datos.registro,
            createdAt: datos.registro,
            updatedAt: datos.registro,
        },
    });
}

/**
 * La universidad y las 8 carreras oficiales: sin ellas nadie se registra. Cada carrera lleva el id con el que la ofrece
 * el formulario de registro; si la base ya las tiene con otro, se detiene antes de dejar a alguien en otra carrera.
 */
async function asegurarCatalogo(tx: Tx): Promise<{ universidadId: number; carreras: Map<string, number> }> {
    const universidad = await tx.universidad.findFirst({ where: { siglas: UNIVERSIDAD.siglas } }) ?? await tx.universidad.create({ data: UNIVERSIDAD });
    const carreras = new Map<string, number>();
    for (const [id, nombre] of CARRERAS_POR_ID) {
        const actual = await tx.carrera.findUnique({ where: { id } });
        const conEseNombre = actual ? null : await tx.carrera.findFirst({ where: { nombre } });
        if ((actual && actual.nombre !== nombre) || conEseNombre) {
            throw new Error(`El formulario de registro ofrece «${nombre}» con el id ${id}, pero la base la tiene distinto. Corrige las carreras antes de sembrar.`);
        }
        if (!actual) await tx.carrera.create({ data: { id, nombre } });
        carreras.set(nombre, id);
    }
    // Con ids puestos a mano la secuencia no avanza: se alinea para que una carrera nueva no choque
    await tx.$queryRaw`SELECT setval(pg_get_serial_sequence('"Carrera"', 'id'), (SELECT MAX(id) FROM "Carrera"))`;
    return { universidadId: universidad.id, carreras };
}

/** La persona de la escuela. Si ya existe (un correo de verdad de una siembra anterior), se usa la misma cuenta. */
async function asegurarAdmin(tx: Tx, cuentas: CuentasDemo, hashAdmin: string, ahora: Date): Promise<{ admin: Contexto["admin"]; reutilizada: boolean }> {
    const datos = cuentas.admin;
    const existente = await tx.user.findUnique({ where: { correo: datos.correo }, include: { admin: true } });
    if (existente) {
        if (existente.rol !== "ADMIN" || !existente.admin) throw new Error(`El correo del admin de demostración ya es de otra cuenta (${existente.rol}).`);
        return { admin: { id: existente.admin.id, usuarioId: existente.id, nombre: nombreDeAdmin(existente.admin) }, reutilizada: true };
    }
    const registro = hace(ahora, 90);
    const usuario = await tx.user.create({
        data: {
            correo: datos.correo, password_hash: hashAdmin, rol: "ADMIN", estadoCuenta: "ACTIVA",
            estadoCuentaAt: registro, verifiedAt: registro, createdAt: registro, updatedAt: registro,
            admin: { create: { nombre: datos.nombre, apellidoPaterno: datos.apellidoPaterno, apellidoMaterno: datos.apellidoMaterno, esSuperAdmin: false, createdAt: registro, updatedAt: registro } },
        },
        include: { admin: true },
    });
    return { admin: { id: usuario.admin!.id, usuarioId: usuario.id, nombre: nombreDeAdmin(usuario.admin) }, reutilizada: false };
}

async function crearEmpresa(ctx: Contexto, e: EmpresaDemo, recursos: RecursosEmpresa) {
    const { tx, ahora } = ctx;
    const linea = lineaEmpresa(e);
    const registro = hace(ahora, linea.registro, 3);
    const solicitud = linea.solicitud !== null ? hace(ahora, linea.solicitud, 5) : null;
    const revision = linea.revision !== null ? hace(ahora, linea.revision, 2) : null;
    const suspension = linea.suspension !== null ? hace(ahora, linea.suspension, 4) : null;
    const desactivacion = linea.desactivacion !== null ? hace(ahora, linea.desactivacion, 4) : null;
    const aprobada = linea.aprobacion !== null;
    const aprobacion = revision && aprobada ? new Date(revision.getTime() + 5 * 60_000) : null;
    // La última vez que cambió el expediente (la lista del admin ordena por ella)
    const ultimoCambio = [registro, solicitud, aprobacion ?? revision, suspension].filter((f): f is Date => f !== null).reduce((a, b) => (b > a ? b : a));
    const usuario = await crearUsuario(ctx, { correo: correoFinal(ctx.cuentas, e), demo: e.demo, rol: "EMPRESA", registro });

    const motivoVisible = ["REQUIERE_CAMBIOS", "RECHAZADA", "SUSPENDIDA"].includes(e.estadoDemo) ? e.motivo! : null;
    const empresa = await tx.empresa.create({
        data: {
            usuarioId: usuario.id,
            nombre_comercial: e.nombre_comercial,
            descripcion: e.descripcion,
            logo_url: recursos.logo,
            banner_url: recursos.portada,
            fotos_empresa: recursos.fotos,
            razon_social: e.razon_social,
            rfc: e.rfc,
            estado: e.estado,
            municipio: e.municipio,
            nombre: e.contacto.nombre,
            apellidoPaterno: e.contacto.apellidoPaterno,
            apellidoMaterno: e.contacto.apellidoMaterno,
            cargo_contacto: e.contacto.cargo,
            telefono_contacto: e.contacto.telefono,
            contactoAutorizado: solicitud !== null,
            contactoAutorizadoAt: solicitud,
            estatus_verificacion: e.estadoDemo === "DESACTIVADA" ? "APROBADA" : e.estadoDemo,
            motivo_rechazo: motivoVisible,
            primeraAprobacionAt: aprobada ? revision : null,
            estatusAntesDeSuspension: suspension ? "APROBADA" : null,
            suspendidaAt: suspension,
            solicitudEnviadaAt: solicitud,
            // Lo sembrado ya cuenta como avisado: el resumen diario no lo manda (RN-NOT-02)
            resumenPostulacionesHasta: aprobada ? ahora : null,
            createdAt: registro,
            updatedAt: ultimoCambio,
        },
    });

    let perfilId: number | null = null;
    if (solicitud && recursos.csf) {
        await bitacora(ctx, {
            actor: ACTOR_EMPRESA, accion: ACCION_SOLICITUD_ENVIADA, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id, cuando: solicitud,
            antes: { estatus: "SIN_ENVIAR" }, despues: { estatus: "PENDIENTE" },
        });
        const textos = textosSolicitudEmpresa(e.nombre_comercial, false);
        await avisar(ctx, { usuarioId: ctx.admin.usuarioId, ...textos.campana, enlace: `/admin/empresas/${empresa.id}`, cuando: solicitud });
        const subida = new Date(solicitud.getTime() - 30 * 60_000);
        const csf = recursos.csf;
        const huella = huellaConstancia(csf);
        if (e.estadoDemo === "PENDIENTE") {
            await tx.documentoVerificacionEmpresa.create({ data: { empresaId: empresa.id, archivoBase64: csf, archivoSubidoAt: subida, resultado: "PENDIENTE" } });
        } else if (e.estadoDemo === "RECHAZADA") {
            // Al rechazar, la CSF que nadie revisó se borra (RN-EMP-12)
            await tx.documentoVerificacionEmpresa.create({ data: { empresaId: empresa.id, resultado: "PENDIENTE" } });
            await bitacora(ctx, {
                actor: ACTOR_ADMIN, accion: ACCION_EMPRESA_RECHAZADA, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id, cuando: revision!,
                motivo: e.motivo, antes: { estatus: "PENDIENTE" }, despues: { estatus: "RECHAZADA" },
            });
            await comunicar(ctx, empresa.id, usuario.id, avisoRechazo(e.motivo!), e.motivo!, revision!);
        } else if (e.estadoDemo === "REQUIERE_CAMBIOS") {
            // La constancia no coincide: se borra y la empresa pasa a correcciones (RN-EMP-18)
            await tx.documentoVerificacionEmpresa.create({
                data: { empresaId: empresa.id, archivoSubidoAt: subida, resultado: "CORRECCION_REQUERIDA", revisadaAt: revision, revisadaPorId: ctx.admin.id },
            });
            await bitacora(ctx, {
                actor: ACTOR_ADMIN, accion: ACCION_CSF_REVISADA, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id, cuando: revision!,
                motivo: e.motivo, antes: { estatus: "PENDIENTE" }, despues: { resultado: "CORRECCION_REQUERIDA", estatus: "REQUIERE_CAMBIOS", sha256: huella },
            });
            await comunicar(ctx, empresa.id, usuario.id, avisoDiscrepancia(e.motivo!), e.motivo!, revision!);
        } else {
            // Aprobada (también la suspendida y la desactivada, que lo fueron): CSF validada, aprobación y perfil de comunidad
            await tx.documentoVerificacionEmpresa.create({
                data: {
                    empresaId: empresa.id, resultado: "VALIDADA", archivoSubidoAt: subida, revisadaAt: revision, revisadaPorId: ctx.admin.id,
                    validadaBase64: csf, validadaSubidaAt: subida, validadaRevisadaAt: revision, validadaSha256: huella,
                },
            });
            await bitacora(ctx, {
                actor: ACTOR_ADMIN, accion: ACCION_CSF_REVISADA, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id, cuando: revision!,
                despues: { resultado: "VALIDADA", sha256: huella },
            });
            await bitacora(ctx, {
                actor: ACTOR_ADMIN, accion: ACCION_EMPRESA_APROBADA, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id, cuando: aprobacion!,
                antes: { estatus: "PENDIENTE" }, despues: { estatus: "APROBADA" },
            });
            await avisar(ctx, {
                usuarioId: usuario.id, titulo: "¡Tu empresa ha sido verificada!", enlace: "/empresa/inicio", cuando: aprobacion!,
                mensaje: "Nos complace informarte que tu perfil ha sido aprobado por la administración. Ya puedes comenzar a publicar vacantes y conectar con el talento de la UT Chetumal.",
            });
            const perfil = await tx.perfilComunidad.create({
                data: { empresaId: empresa.id, presenciaSocialActiva: true, permitirPropuestas: true, mostrarEnInternet: true, createdAt: aprobacion!, updatedAt: aprobacion! },
            });
            perfilId = perfil.id;
        }
    }
    if (suspension) {
        await bitacora(ctx, {
            actor: ACTOR_ADMIN, accion: ACCION_EMPRESA_SUSPENDIDA, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id, cuando: suspension,
            motivo: e.motivo, antes: { estatus: "APROBADA" }, despues: { estatus: "SUSPENDIDA" },
        });
        await comunicar(ctx, empresa.id, usuario.id, avisoSuspension(e.motivo!), e.motivo!, suspension);
    }
    if (desactivacion) {
        await tx.user.update({
            where: { id: usuario.id },
            data: { estadoCuenta: "DESACTIVADA", estadoCuentaAt: desactivacion, estadoCuentaMotivo: e.motivo, estadoCuentaPorId: ctx.admin.usuarioId, sesionVersion: 1, updatedAt: desactivacion },
        });
        await bitacora(ctx, {
            actor: ACTOR_ADMIN, accion: ACCION_CUENTA_DESACTIVADA, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id, cuando: desactivacion,
            motivo: e.motivo, antes: { estadoCuenta: "ACTIVA" }, despues: { estadoCuenta: "DESACTIVADA" },
        });
    }
    ctx.empresas.set(e.clave, { id: empresa.id, usuarioId: usuario.id, perfilId, nombre: e.nombre_comercial });
}

/** El motivo queda en el historial de la empresa y en su campana (el correo no se manda: es historia). */
async function comunicar(ctx: Contexto, empresaId: number, usuarioId: number, aviso: ReturnType<typeof avisoRechazo>, motivo: string, cuando: Date) {
    await ctx.tx.historialComunicacion.create({
        data: { empresaId, adminId: ctx.admin.id, adminNombre: ctx.admin.nombre, asunto: aviso.historial.asunto, mensaje: motivo, tipo: aviso.historial.tipo, createdAt: cuando },
    });
    await avisar(ctx, { usuarioId, titulo: aviso.correo.titulo, mensaje: aviso.correo.mensaje, enlace: "/empresa/inicio", cuando });
}

function tipoExperiencia(puesto: string, empresa: string): "ESTADIA_PRACTICAS" | "OTRO" | "EMPLEO_FORMAL" {
    if (/practicante/i.test(puesto)) return "ESTADIA_PRACTICAS";
    if (/freelance/i.test(puesto) || /negocio propio/i.test(empresa)) return "OTRO";
    return "EMPLEO_FORMAL";
}

async function crearEstudiante(ctx: Contexto, e: EstudianteDemo, recursos: RecursosEstudiante, indice: number) {
    const { tx, ahora } = ctx;
    const registro = hace(ahora, e.registradoHaceDias, 1 + (indice % 6));
    const usuario = await crearUsuario(ctx, { correo: correoFinal(ctx.cuentas, e), demo: e.demo, rol: "ESTUDIANTE", registro });
    const publico = Boolean(e.demo);
    const estudiante = await tx.estudiante.create({
        data: {
            usuarioId: usuario.id,
            universidadId: ctx.universidadId,
            carreraId: ctx.carreras.get(e.carrera)!,
            nombre: e.nombre,
            apellidoPaterno: e.apellidoPaterno,
            apellidoMaterno: e.apellidoMaterno,
            matricula: e.matricula,
            foto_perfil_url: recursos.foto,
            estado: ESTADO,
            municipio: e.municipio,
            telefono: e.telefono,
            reubicacion: e.reubicacion,
            bio: e.bio,
            estatus_academico: e.periodo === null ? "EGRESADO" : "ACTIVO",
            periodo_academico: e.periodo,
            habilidades: e.habilidades,
            idiomas: e.idiomas,
            tipos_contrato: e.tipos_contrato,
            perfil_publico: publico,
            compartir_experiencia: publico, compartir_proyectos: publico, compartir_habilidades: publico,
            compartir_idiomas: publico, compartir_educacion: publico, compartir_cv: publico,
            createdAt: registro,
            updatedAt: registro,
            proyectos: { create: e.proyectos.map((p) => ({ nombre: p.nombre, puntos_clave: p.puntos_clave, fechaInicio: mesesAtras(ahora, p.inicioHaceMeses), fechaFin: p.finHaceMeses === null ? null : mesesAtras(ahora, p.finHaceMeses) })) },
            educacion_extra: { create: e.educacion.map((x) => ({ titulo: x.titulo, institucion: x.institucion, año: x.año })) },
        },
    });
    // El perfil de comunidad se crea al primer uso (y lo piden las experiencias); con presencia solo quien participa
    let perfilId: number | null = null;
    if (e.enComunidad || e.experiencias.length > 0) {
        const perfil = await tx.perfilComunidad.create({
            data: { estudianteId: estudiante.id, presenciaSocialActiva: e.enComunidad, permitirPropuestas: false, mostrarEnInternet: false, createdAt: registro, updatedAt: registro },
        });
        perfilId = perfil.id;
    }
    for (const x of e.experiencias) {
        const empresaJoby = [...ctx.empresas.values()].find((em) => em.nombre === x.empresa);
        await tx.experienciaEstudiante.create({
            data: {
                estudianteId: estudiante.id, perfilId: perfilId!, empresaId: empresaJoby?.id ?? null,
                empresaNombreExterno: empresaJoby ? null : x.empresa, tipo: tipoExperiencia(x.puesto, x.empresa), puestoFuncion: x.puesto,
                fechaInicio: mesesAtras(ahora, x.inicioHaceMeses), fechaFin: x.finHaceMeses === null ? null : mesesAtras(ahora, x.finHaceMeses),
                esActual: x.finHaceMeses === null, actividades: x.logros.join("\n"), createdAt: registro, updatedAt: registro,
            },
        });
    }
    let cvArchivoId: number | null = null;
    if (recursos.cv) {
        const hash = createHash("sha256").update(recursos.cv).digest("hex");
        const archivo = await tx.archivoCV.create({ data: { estudianteId: estudiante.id, hash, contenido: new Uint8Array(recursos.cv), tamano: recursos.cv.length, createdAt: registro } });
        cvArchivoId = archivo.id;
        const completado = new Date(registro.getTime() + 2 * 86_400_000);
        await tx.estudiante.update({
            where: { id: estudiante.id },
            data: { cvArchivoId, perfil_completado_at: perfilCompleto(e) ? completado : null, updatedAt: perfilCompleto(e) ? completado : registro },
        });
    }
    if (e.desactivado) {
        const cuando = hace(ahora, e.desactivado.haceDias, 3);
        await tx.user.update({
            where: { id: usuario.id },
            data: { estadoCuenta: "DESACTIVADA", estadoCuentaAt: cuando, estadoCuentaMotivo: e.desactivado.motivo, estadoCuentaPorId: ctx.admin.usuarioId, sesionVersion: 1, updatedAt: cuando },
        });
        await bitacora(ctx, {
            actor: ACTOR_ADMIN, accion: ACCION_CUENTA_DESACTIVADA, objetivoTipo: OBJETIVO_ESTUDIANTE, objetivoId: estudiante.id, cuando,
            motivo: e.desactivado.motivo, antes: { estadoCuenta: "ACTIVA" }, despues: { estadoCuenta: "DESACTIVADA" },
        });
    }
    ctx.estudiantes.set(e.clave, { id: estudiante.id, usuarioId: usuario.id, perfilId, cvArchivoId });
}

async function crearVacantes(ctx: Contexto) {
    const { tx, ahora } = ctx;
    const hoy = hoyEnChetumal(ahora);
    for (const [i, v] of DATOS_DEMO.vacantes.entries()) {
        const e = DATOS_DEMO.empresas.find((x) => x.clave === v.empresa)!;
        const diasCierre = cierreVacante(v, e, DATOS_DEMO.postulaciones);
        const cierre = diasCierre === null ? null : hace(ahora, diasCierre, 1);
        const cerrada = v.estadoDemo === "CERRADA_EMPRESA" || v.estadoDemo === "CERRADA_DESACTIVADA";
        const fechaLimite = fechaLimiteParaGuardar(sumarDias(hoy, v.cierraEnDias));
        const publicada = hace(ahora, v.publicadaHaceDias, 2 + (i % 7));
        // La tarea diaria la venció la mañana siguiente a su fecha límite (RN-VAC-04)
        const vencida = v.estadoDemo === "VENCIDA" ? new Date(fechaLimite.getTime() + 36 * 3_600_000) : null;
        const vacante = await tx.vacante.create({
            data: {
                empresaId: ctx.empresas.get(v.empresa)!.id,
                titulo: v.titulo, descripcion: v.descripcion, tipo_contrato: v.tipo_contrato, modalidad: v.modalidad,
                estado: ESTADO, municipio: v.municipio ?? e.municipio, horario: v.horario,
                habilidades_req: v.habilidades_req, idiomas_req: v.idiomas_req, sueldo_min: v.sueldo_min, sueldo_max: v.sueldo_max,
                estatus: cerrada ? "CERRADA" : v.estadoDemo as "ABIERTA" | "PAUSADA" | "VENCIDA",
                fecha_limite: fechaLimite,
                cerrada_en: cierre, procesoConcluidoAt: cierre,
                causaConclusion: v.estadoDemo === "CERRADA_EMPRESA" ? CAUSA_CIERRE_EMPRESA : v.estadoDemo === "CERRADA_DESACTIVADA" ? CAUSA_EMPRESA_DESACTIVADA : null,
                createdAt: publicada,
                updatedAt: cierre ?? vencida ?? publicada,
            },
        });
        if (vencida) {
            await bitacora(ctx, {
                actor: ACTOR_SISTEMA, accion: ACCION_VACANTE_VENCIDA, objetivoTipo: OBJETIVO_VACANTE, objetivoId: vacante.id,
                cuando: vencida, antes: { estatus: "ABIERTA" }, despues: { estatus: "VENCIDA" },
            });
        }
        ctx.vacantes.set(v.clave, { id: vacante.id, titulo: v.titulo, empresa: v.empresa, cierre });
    }
}

type PasoPostulacion = {
    tipo: string; estatus: EstatusPostulacion; actor: "ESTUDIANTE" | "EMPRESA"; mensaje: string; autor: AutorMensaje;
    aviso?: { titulo: string; mensaje: string }; motivoResolucion?: string;
};

async function crearPostulaciones(ctx: Contexto) {
    const { tx, ahora } = ctx;
    for (const [i, p] of DATOS_DEMO.postulaciones.entries()) {
        const est = ctx.estudiantes.get(p.estudiante)!;
        const vac = ctx.vacantes.get(p.vacante)!;
        const emp = ctx.empresas.get(vac.empresa)!;
        const creada = hace(ahora, p.haceDias, 1 + (i % 8));
        const estudiante = await tx.estudiante.findUniqueOrThrow({
            where: { id: est.id }, include: { universidad: true, carrera: true, experiencias: true, experienciasAcreditadas: true, proyectos: true, educacion_extra: true },
        });
        const vacante = await tx.vacante.findUniqueOrThrow({ where: { id: vac.id }, include: { empresa: true } });
        const decision = (estatus: "EN_REVISION" | "RECHAZADA"): PasoPostulacion => {
            const mensaje = p.mensajeEmpresa ?? MENSAJES_PREDETERMINADOS[estatus]!;
            return {
                tipo: estatus, estatus, actor: "EMPRESA", mensaje, autor: p.mensajeEmpresa ? AutorMensaje.EMPRESA : AutorMensaje.JOBY,
                aviso: { titulo: tituloDecision(estatus), mensaje: `«${vac.titulo}», ${emp.nombre}: ${mensaje}` },
            };
        };
        const creadaPaso: PasoPostulacion = { tipo: "CREADA", estatus: "ENVIADA", actor: "ESTUDIANTE", mensaje: "Postulación enviada por el estudiante.", autor: AutorMensaje.ESTUDIANTE };
        const vista: PasoPostulacion = { tipo: "VISTA", estatus: "VISTA", actor: "EMPRESA", mensaje: "La empresa ha visualizado el expediente del candidato.", autor: AutorMensaje.JOBY };
        const pasos: PasoPostulacion[] = [creadaPaso];
        if (p.estadoDemo === "CANCELADA") {
            pasos.push({ tipo: "CANCELADA", estatus: "CANCELADA", actor: "ESTUDIANTE", mensaje: "Postulación cancelada por el estudiante durante el período de gracia.", autor: AutorMensaje.ESTUDIANTE });
        } else if (p.estadoDemo !== "ENVIADA") {
            pasos.push(vista);
            if (p.estadoDemo === "EN_REVISION" || p.estadoDemo === "ACEPTADA") pasos.push(decision("EN_REVISION"));
            if (p.estadoDemo === "ACEPTADA") {
                pasos.push({
                    tipo: "ACEPTADA", estatus: "ACEPTADA", actor: "EMPRESA", mensaje: p.mensajeEmpresa!, autor: AutorMensaje.EMPRESA,
                    aviso: { titulo: TITULO_SELECCION, mensaje: `${AVISO_SELECCION} «${vac.titulo}», ${emp.nombre}: ${p.mensajeEmpresa}` },
                });
            }
            if (p.estadoDemo === "RECHAZADA") pasos.push(decision("RECHAZADA"));
            if (p.estadoDemo === "RECHAZADA_CIERRE") {
                const r = armarResolucionCierre({ id: vac.id, titulo: vac.titulo, causaConclusion: CAUSA_CIERRE_EMPRESA, empresa: { usuarioId: emp.usuarioId, nombre_comercial: emp.nombre } });
                pasos.push({ tipo: "RECHAZADA", estatus: "RECHAZADA", actor: "EMPRESA", mensaje: r.mensajePublico, autor: AutorMensaje.JOBY, aviso: { titulo: r.titulo, mensaje: r.notificacion }, motivoResolucion: r.motivo });
            }
        }
        // Los pasos de la empresa van entre la postulación y hoy (o el cierre de la vacante, que es el último)
        const cancelada = p.estadoDemo === "CANCELADA";
        const porCierre = p.estadoDemo === "RECHAZADA_CIERRE";
        const fin = vac.cierre ?? hace(ahora, 0, 3);
        const intermedios = repartir(new Date(creada.getTime() + 10 * 60_000), porCierre ? new Date(fin.getTime() - 3_600_000) : fin, pasos.length - 1 - (porCierre ? 1 : 0));
        const cuando = [creada, ...(cancelada ? [new Date(creada.getTime() + 2 * 60_000)] : intermedios), ...(porCierre ? [fin] : [])];

        const final = pasos[pasos.length - 1];
        const vistaEn = pasos.findIndex((x) => x.tipo === "VISTA");
        const resuelta = ["ACEPTADA", "RECHAZADA"].includes(final.estatus);
        const postulacion = await tx.postulacion.create({
            data: {
                estudianteId: est.id, vacanteId: vac.id, estatus: final.estatus, version: pasos.length,
                editableHasta: new Date(creada.getTime() + 5 * 60_000),
                primeraVistaAt: vistaEn >= 0 ? cuando[vistaEn] : null,
                resueltaAt: resuelta ? cuando[cuando.length - 1] : null,
                canceladaAt: cancelada ? cuando[1] : null,
                cvArchivoId: est.cvArchivoId,
                perfil_snapshot: construirSnapshotPerfil(estudiante) as Prisma.InputJsonValue,
                vacante_snapshot: construirSnapshotVacante(vacante) as Prisma.InputJsonValue,
                motivoResolucion: final.motivoResolucion ?? null,
                createdAt: creada,
                updatedAt: cuando[cuando.length - 1],
            },
        });
        for (const [n, paso] of pasos.entries()) {
            await tx.postulacionEvento.create({
                data: {
                    postulacionId: postulacion.id, secuencia: n + 1, tipo: paso.tipo,
                    actorRol: paso.actor === "ESTUDIANTE" ? RolUsuario.ESTUDIANTE : RolUsuario.EMPRESA,
                    actorId: paso.actor === "ESTUDIANTE" ? est.usuarioId : emp.usuarioId,
                    estatusAnterior: n === 0 ? null : pasos[n - 1].estatus, estatusNuevo: paso.estatus,
                    mensajePublico: paso.mensaje, autorMensaje: paso.autor, createdAt: cuando[n],
                },
            });
            if (paso.aviso) await avisar(ctx, { usuarioId: est.usuarioId, ...paso.aviso, enlace: "/mis-postulaciones", cuando: cuando[n] });
        }
    }
}

async function crearComunidad(ctx: Contexto) {
    const { tx, ahora } = ctx;
    const quien = (autor: AutorDemo) => {
        const [tipo, clave] = autor.split(":");
        const datos = tipo === "empresa" ? ctx.empresas.get(clave) : ctx.estudiantes.get(clave);
        if (!datos?.perfilId) throw new Error(`${autor} no tiene perfil de comunidad.`);
        return { perfilId: datos.perfilId, usuarioId: datos.usuarioId, esEmpresa: tipo === "empresa", empresaId: tipo === "empresa" ? (datos as { id: number }).id : null };
    };
    const comentarios = new Map<string, { id: number; publicacionId: number; autorPerfilId: number; contenido: string; createdAt: Date }>();
    for (const pub of DATOS_DEMO.publicaciones) {
        const autor = quien(pub.autor);
        const creada = hace(ahora, 0, pub.haceHoras);
        let total = 0;
        const publicacion = await tx.publicacion.create({
            data: {
                autorPerfilId: autor.perfilId, creadoPorUsuarioId: autor.usuarioId, empresaId: autor.empresaId, contenido: pub.contenido,
                vacanteId: pub.vacante ? ctx.vacantes.get(pub.vacante)!.id : null, conteoReacciones: pub.reacciones.length, createdAt: creada, updatedAt: creada,
            },
        });
        for (const r of pub.reacciones) {
            await tx.reaccionPublicacion.create({ data: { publicacionId: publicacion.id, perfilId: quien(r).perfilId, createdAt: new Date(creada.getTime() + 3_600_000) } });
        }
        const comentar = async (c: ComentarioDemo, padre: { id: number; raizId: number | null; usuarioId: number; esEmpresa: boolean } | null) => {
            const a = quien(c.autor);
            const cuando = hace(ahora, 0, c.haceHoras);
            const nuevo = await tx.comentarioPublicacion.create({
                data: {
                    publicacionId: publicacion.id, parentId: padre?.id ?? null, raizId: padre ? (padre.raizId ?? padre.id) : null,
                    autorPerfilId: a.perfilId, autorUsuarioId: a.usuarioId, contenido: c.contenido, createdAt: cuando, updatedAt: cuando,
                },
            });
            total++;
            // Los mismos avisos que deja comentar (sin avisarse a uno mismo)
            if (padre && padre.usuarioId !== a.usuarioId) {
                await avisar(ctx, {
                    usuarioId: padre.usuarioId, tipo: "RESPUESTA_COMENTARIO", titulo: "Nueva respuesta a tu comentario", mensaje: "Alguien respondió a tu comentario.",
                    enlace: padre.esEmpresa ? "/empresa/comunidad" : "/comunidad", cuando, datos: { publicacionId: publicacion.id, comentarioId: nuevo.id }, actorPerfilId: a.perfilId,
                });
            } else if (!padre && autor.usuarioId !== a.usuarioId) {
                await avisar(ctx, {
                    usuarioId: autor.usuarioId, tipo: "COMENTARIO_PUBLICACION", titulo: "Nuevo comentario en tu publicación", mensaje: "Alguien comentó tu publicación.",
                    enlace: autor.esEmpresa ? "/empresa/comunidad" : "/comunidad", cuando, datos: { publicacionId: publicacion.id, comentarioId: nuevo.id }, actorPerfilId: a.perfilId,
                });
            }
            if (c.clave) comentarios.set(c.clave, { id: nuevo.id, publicacionId: publicacion.id, autorPerfilId: a.perfilId, contenido: c.contenido, createdAt: cuando });
            for (const r of c.respuestas ?? []) await comentar(r, { id: nuevo.id, raizId: nuevo.raizId, usuarioId: a.usuarioId, esEmpresa: a.esEmpresa });
        };
        for (const c of pub.comentarios) await comentar(c, null);
        if (total) await tx.publicacion.update({ where: { id: publicacion.id }, data: { conteoComentarios: total, updatedAt: creada } });
    }

    // El reporte pendiente (DEC-096): la evidencia guarda el texto del comentario y le avisa a la escuela
    const r = DATOS_DEMO.reporte;
    const comentario = comentarios.get(r.comentario)!;
    const denunciante = quien(r.denunciante);
    const cuando = hace(ahora, 0, r.haceHoras);
    const reporte = await tx.reporte.create({
        data: {
            tipoDestino: "COMENTARIO", comentarioId: comentario.id, denunciantePerfilId: denunciante.perfilId, denuncianteUsuarioId: denunciante.usuarioId,
            tipo: r.tipo, motivoExplicacion: r.motivo, claveDeduplicacion: `reporte:COMENTARIO:${comentario.id}:${denunciante.usuarioId}:1`,
            estatus: "PENDIENTE", createdAt: cuando, updatedAt: cuando,
            evidencia: {
                create: {
                    capturadoEnServidorAt: cuando,
                    contenidoTexto: comentario.contenido,
                    metadatosSnapshot: { comentarioId: comentario.id, publicacionId: comentario.publicacionId, fechaCreacion: comentario.createdAt.toISOString(), autorPerfilId: comentario.autorPerfilId },
                },
            },
        },
    });
    await avisar(ctx, {
        usuarioId: ctx.admin.usuarioId, titulo: "Reporte nuevo en la comunidad", enlace: rutaCasoModeracion(reporte.id), cuando,
        mensaje: `Reportaron ${DESTINO_EN_FRASE.COMENTARIO} por «${ETIQUETA_TIPO_REPORTE[r.tipo]}». Revísalo en Moderación.`,
    });
}

/** Las cuentas que dejó una siembra anterior: correos `.invalid` de los datos, o la matrícula o el RFC inventados. */
async function cuentasSembradas(cliente: Tx | PrismaClient) {
    return cliente.user.findMany({
        where: {
            OR: [
                { correo: { endsWith: "-demo.invalid" } },
                { estudiante: { matricula: { in: DATOS_DEMO.estudiantes.map((e) => e.matricula) } } },
                { empresa: { rfc: { in: DATOS_DEMO.empresas.map((e) => e.rfc) } } },
            ],
        },
        select: { id: true, correo: true, admin: { select: { id: true } }, empresa: { select: { id: true } }, estudiante: { select: { id: true } } },
    });
}

/** `--reemplazar`: borra lo de la siembra anterior, también lo que otras cuentas hicieron sobre ello en la demostración. */
async function borrarSiembra(tx: Tx, adminReutilizado: number | null) {
    const usuarios = await cuentasSembradas(tx);
    const usuarioIds = usuarios.map((u) => u.id);
    const empresaIds = usuarios.flatMap((u) => (u.empresa ? [u.empresa.id] : []));
    const estudianteIds = usuarios.flatMap((u) => (u.estudiante ? [u.estudiante.id] : []));
    const adminIds = usuarios.flatMap((u) => (u.admin ? [u.admin.id] : []));
    const perfiles = (await tx.perfilComunidad.findMany({ where: { OR: [{ empresaId: { in: empresaIds } }, { estudianteId: { in: estudianteIds } }] }, select: { id: true } })).map((p) => p.id);
    const vacanteIds = (await tx.vacante.findMany({ where: { empresaId: { in: empresaIds } }, select: { id: true } })).map((v) => v.id);
    const publicacionIds = (await tx.publicacion.findMany({
        where: { OR: [{ empresaId: { in: empresaIds } }, { autorPerfilId: { in: perfiles } }, { creadoPorUsuarioId: { in: usuarioIds } }] }, select: { id: true },
    })).map((p) => p.id);
    const comentarioIds = (await tx.comentarioPublicacion.findMany({
        where: { OR: [{ publicacionId: { in: publicacionIds } }, { autorUsuarioId: { in: usuarioIds } }, { autorPerfilId: { in: perfiles } }] }, select: { id: true },
    })).map((c) => c.id);
    const reporteIds = (await tx.reporte.findMany({
        where: { OR: [{ publicacionId: { in: publicacionIds } }, { comentarioId: { in: comentarioIds } }, { denuncianteUsuarioId: { in: usuarioIds } }, { perfilReportadoId: { in: perfiles } }] },
        select: { id: true },
    })).map((r) => r.id);
    await tx.reporteEvento.deleteMany({ where: { OR: [{ reporteId: { in: reporteIds } }, { adminId: { in: adminIds } }] } });
    await tx.reporte.deleteMany({ where: { id: { in: reporteIds } } });
    await tx.bitacoraAdmin.deleteMany({
        where: {
            OR: [
                { objetivoTipo: OBJETIVO_EMPRESA, objetivoId: { in: empresaIds } },
                { objetivoTipo: OBJETIVO_ESTUDIANTE, objetivoId: { in: estudianteIds } },
                { objetivoTipo: OBJETIVO_CUENTA, objetivoId: { in: usuarioIds } },
                { objetivoTipo: OBJETIVO_VACANTE, objetivoId: { in: vacanteIds } },
                { objetivoTipo: OBJETIVO_REPORTE, objetivoId: { in: reporteIds } },
                { objetivoTipo: OBJETIVO_PUBLICACION, objetivoId: { in: publicacionIds } },
                { adminId: { in: adminIds } },
            ],
        },
    });
    await tx.historialComunicacion.deleteMany({ where: { OR: [{ empresaId: { in: empresaIds } }, { adminId: { in: adminIds } }] } });
    // La cola de correos no cuelga de las cuentas: sin esto se quedan los correos de lo que se hizo en la demostración, y
    // uno pendiente le escribiría a un correo `.invalid` después de volver a sembrar
    const postulacionIds = (await tx.postulacion.findMany({
        where: { OR: [{ estudianteId: { in: estudianteIds } }, { vacanteId: { in: vacanteIds } }] }, select: { id: true },
    })).map((p) => p.id);
    await tx.outboxEvento.deleteMany({ where: { OR: [{ destinatarioEmail: { in: usuarios.map((u) => u.correo) } }, { postulacionId: { in: postulacionIds } }] } });
    await tx.confirmacionExperiencia.deleteMany({ where: { confirmadorUsuarioId: { in: usuarioIds } } });
    if (adminReutilizado) await tx.notificacion.deleteMany({ where: { usuarioId: adminReutilizado } });
    await tx.user.deleteMany({ where: { id: { in: usuarioIds } } });
    return usuarioIds.length;
}

const SIN_CAMBIO = "(la cuenta ya existía: no se cambió su contraseña)";

/** La contraseña del admin que dejó una siembra anterior en el mismo archivo, si es la misma cuenta. */
function passwordAnteriorDelAdmin(archivo: string, correo: string): string | null {
    try {
        const anterior = JSON.parse(fs.readFileSync(archivo, "utf8")) as { cuentas?: { admin?: { correo?: string; password?: string } } };
        const admin = anterior.cuentas?.admin;
        return admin?.correo === correo && admin.password && !admin.password.startsWith("(") ? admin.password : null;
    } catch {
        return null;
    }
}

function escribirCredenciales(archivo: string, base: string, cuentas: CuentasDemo, adminReutilizado: boolean) {
    fs.mkdirSync(path.dirname(archivo), { recursive: true, mode: 0o700 });
    // Al reutilizar al admin su contraseña no cambia: se conserva la que ya estaba en el archivo
    const passwordAdmin = adminReutilizado ? passwordAnteriorDelAdmin(archivo, cuentas.admin.correo) ?? SIN_CAMBIO : cuentas.admin.password;
    const contenido = {
        base,
        generado: new Date().toISOString(),
        cuentas: Object.fromEntries(CUENTAS.map((c) => [c, { correo: cuentas[c].correo, password: c === "admin" ? passwordAdmin : cuentas[c].password }])),
    };
    fs.writeFileSync(archivo, `${JSON.stringify(contenido, null, 2)}\n`, { mode: 0o600 });
}

async function main() {
    const opciones = leerOpciones(process.argv.slice(2));
    const archivoEnv = cargarEntorno(opciones, RAIZ);
    const url = process.env.DATABASE_URL;
    const destino = revisarDestino(opciones, url);
    if (!destino.ok) throw new Error(destino.mensaje);
    console.log(`Base: ${describirBase(url)} (de ${archivoEnv.startsWith(RAIZ + path.sep) ? path.relative(RAIZ, archivoEnv) : archivoEnv})`);

    const problemas = revisarDatos();
    if (problemas.length) throw new Error(`Los datos no cumplen las reglas:\n  - ${problemas.join("\n  - ")}`);
    const cuentas = armarCuentas(opciones.cuentas ? JSON.parse(fs.readFileSync(path.resolve(opciones.cuentas), "utf8")) : {});
    const ahora = new Date();
    const prisma = new PrismaClient({ datasourceUrl: url });
    try {
        const anteriores = await cuentasSembradas(prisma);
        // El admin con correo de verdad se queda; solo se limpian sus avisos (todos son de la siembra)
        const adminReal = cuentas.admin.correo.endsWith("-demo.invalid") ? null : await prisma.user.findUnique({ where: { correo: cuentas.admin.correo }, select: { id: true } });
        if (opciones.quitar) {
            const borradas = await prisma.$transaction((tx) => borrarSiembra(tx, adminReal?.id ?? null), { timeout: 5 * 60_000, maxWait: 60_000 });
            console.log(borradas ? `✅ Se borraron ${borradas} cuentas de la siembra y lo que hicieron otras cuentas sobre ellas.` : "No había nada de la siembra.");
            console.log("   La universidad, las carreras y un admin con correo de verdad se quedan.");
            return;
        }
        if (anteriores.length && !opciones.reemplazar) {
            throw new Error(`Ya hay ${anteriores.length} cuentas de una siembra anterior. Usa --reemplazar para borrarlas y sembrar de nuevo.`);
        }
        const ocupados = await prisma.user.findMany({
            where: { correo: { in: CUENTAS.filter((c) => c !== "admin").map((c) => cuentas[c].correo) }, id: { notIn: anteriores.map((a) => a.id) } },
            select: { correo: true },
        });
        if (ocupados.length) throw new Error(`Estos correos ya son de otras cuentas: ${ocupados.map((o) => o.correo).join(", ")}.`);

        console.log("Preparando imágenes, CV y constancias…");
        const recursos = await prepararRecursos(cuentas, ahora);

        console.log("Sembrando…");
        let borradas = 0;
        let adminReutilizado = false;
        await prisma.$transaction(async (tx) => {
            if (opciones.reemplazar) borradas = await borrarSiembra(tx, adminReal?.id ?? null);
            const { universidadId, carreras } = await asegurarCatalogo(tx);
            const { admin, reutilizada } = await asegurarAdmin(tx, cuentas, recursos.hashDemo.get("admin")!, ahora);
            adminReutilizado = reutilizada;
            const ctx: Contexto = {
                tx, ahora, cuentas, admin, carreras, universidadId,
                empresas: new Map(), estudiantes: new Map(), vacantes: new Map(), avisados: new Set(), recursos,
            };
            for (const e of DATOS_DEMO.empresas) await crearEmpresa(ctx, e, recursos.empresas.get(e.clave)!);
            for (const [i, e] of DATOS_DEMO.estudiantes.entries()) await crearEstudiante(ctx, e, recursos.estudiantes.get(e.clave)!, i);
            await crearVacantes(ctx);
            await crearPostulaciones(ctx);
            await crearComunidad(ctx);
            // La campana de cada quien se refresca con su revisión (como `avisarEnCampana`)
            for (const usuarioId of ctx.avisados) {
                await tx.bandejaEstado.upsert({ where: { usuarioId }, create: { usuarioId, revision: BigInt(1) }, update: { revision: { increment: BigInt(1) } } });
            }
        }, { timeout: 20 * 60_000, maxWait: 60_000 });

        const archivo = archivoCredenciales(opciones, destino.base);
        escribirCredenciales(archivo, destino.base, cuentas, adminReutilizado);
        const d = DATOS_DEMO;
        if (borradas) console.log(`Se borraron ${borradas} cuentas de la siembra anterior.`);
        console.log(`✅ Listo: ${d.empresas.length} empresas, ${d.vacantes.length} vacantes, ${d.estudiantes.length} estudiantes, ${d.postulaciones.length} postulaciones, ${d.publicaciones.length} publicaciones y 1 reporte pendiente.`);
        console.log(`   Cuentas para exponer (correo y contraseña): ${archivo}`);
        console.log("   Revisa con «npm run demo:verificar» (con las mismas opciones de base).");
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((e) => {
    console.error(`❌ ${e instanceof Error ? e.message : e}`);
    console.error("La base quedó como estaba.");
    process.exitCode = 1;
});
