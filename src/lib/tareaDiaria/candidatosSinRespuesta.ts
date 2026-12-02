import { ActorEvento, AutorMensaje, EstatusPostulacion, EstatusVacante, Prisma, type Vacante } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { rutaCandidatosVacante } from "@/lib/vacanteUrls";
import { avisarEnCampana } from "@/lib/notificaciones/avisos";
import {
    diasEntre, fechaGuardadaComoCalendario, formatearFechaCalendario, instanteDeFechaGuardada, sumarDias,
    type FechaCalendario,
} from "@/lib/fechasChetumal";
import {
    bloquearPostulacion, bloquearVacante, ErrorProcesoSeleccion, ejecutarTransaccionSeleccion,
} from "@/lib/postulaciones/transaccion";
import { recorrerPorLotes, type ContextoTrabajo, type ResultadoElemento } from "./lotes";

/** RN-VAC-07: días después de la fecha límite. */
export const DIAS_CIERRE_SIN_RESPUESTA = 30;
export const MARCAS_RECORDATORIO = [15, 27] as const;
export const MENSAJE_CIERRE_SIN_RESPUESTA =
    "La convocatoria terminó sin una respuesta de la empresa. Te invitamos a seguir postulando";
export const MOTIVO_CIERRE_SIN_RESPUESTA = "SIN_RESPUESTA_EMPRESA";

const PENDIENTES = [EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION];
// Abierta o pausada cuya fecha pasó; la tarea las marca VENCIDA antes de llegar aquí.
const ESTATUS_CON_PLAZO = [EstatusVacante.ABIERTA, EstatusVacante.PAUSADA, EstatusVacante.VENCIDA];

type VacanteConEmpresa = Vacante & { empresa: { usuarioId: number; nombre_comercial: string } };

/** `fecha_limite < corte` equivale a que ya pasaron `dias` días de calendario desde la fecha límite. */
export function corteDiasDesdeFechaLimite(hoy: FechaCalendario, dias: number): Date {
    return instanteDeFechaGuardada(sumarDias(hoy, 1 - dias));
}

/** El recordatorio más reciente que toca; si la tarea no corrió el día 15, el 27 lo sustituye. */
export function marcaRecordatorio(diasDesdeFechaLimite: number): number | null {
    if (diasDesdeFechaLimite >= DIAS_CIERRE_SIN_RESPUESTA) return null;
    return [...MARCAS_RECORDATORIO].reverse().find((marca) => diasDesdeFechaLimite >= marca) ?? null;
}

/** Incluye la fecha límite vigente: si la empresa extiende la vacante, los plazos vuelven a empezar. */
export function claveRecordatorio(vacanteId: number, marca: number, fechaLimite: FechaCalendario): string {
    return `sin-respuesta:${vacanteId}:d${marca}:${fechaLimite}`;
}

export function claveCierreSinRespuesta(vacanteId: number, fechaLimite: FechaCalendario, postulacionId: number): string {
    return `sin-respuesta:${vacanteId}:d${DIAS_CIERRE_SIN_RESPUESTA}:${fechaLimite}:${postulacionId}`;
}

export function textoRecordatorio(pendientes: number, tituloVacante: string): string {
    const candidatos = pendientes === 1 ? "candidato" : "candidatos";
    return `Tienes ${pendientes} ${candidatos} sin respuesta en «${tituloVacante}»`;
}

/** Fecha límite de calendario si la vacante sigue sujeta al plazo de 30 días; `null` si no. */
function fechaLimiteConPlazo(vacante: VacanteConEmpresa | null): FechaCalendario | null {
    if (!vacante?.fecha_limite || vacante.procesoConcluidoAt !== null ||
        !ESTATUS_CON_PLAZO.some((estatus) => estatus === vacante.estatus)) return null;
    return fechaGuardadaComoCalendario(vacante.fecha_limite);
}

async function encolarRecordatorio(vacanteId: number, hoy: FechaCalendario): Promise<ResultadoElemento> {
    const encolado = await ejecutarTransaccionSeleccion(async (tx) => {
        // La cuenta de la empresa antes que su Empresa y su Vacante, como en la desactivación y la baja: el aviso de la
        // campana apunta a su cuenta (revisión de KAN-43)
        const ruta = await tx.vacante.findUnique({ where: { id: vacanteId }, select: { empresa: { select: { usuarioId: true } } } });
        if (!ruta) return false;
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ruta.empresa.usuarioId} FOR SHARE`;
        const vacante = await bloquearVacante(tx, vacanteId);
        const fechaLimite = fechaLimiteConPlazo(vacante);
        // KAN-37 (DEC-026): una empresa suspendida no puede ver a sus candidatos; el recordatorio no le sirve
        if (!vacante || !fechaLimite || vacante.empresa.estatus_verificacion === "SUSPENDIDA") return false;
        const marca = marcaRecordatorio(diasEntre(fechaLimite, hoy));
        if (marca === null) return false;
        const pendientes = await tx.postulacion.count({
            where: { vacanteId, estatus: { in: PENDIENTES }, editableHasta: { lte: new Date() } },
        });
        if (pendientes === 0) return false;
        const cuentaEmpresa = await tx.user.findUnique({
            where: { id: vacante.empresa.usuarioId }, select: { correo: true },
        });
        if (!cuentaEmpresa) return false;

        const asunto = textoRecordatorio(pendientes, vacante.titulo);
        const fechaCierre = sumarDias(fechaLimite, DIAS_CIERRE_SIN_RESPUESTA);
        const enlace = rutaCandidatosVacante(vacante.id);
        // La clave única hace que una segunda corrida del mismo día no encole otro correo.
        const creado = await tx.outboxEvento.createMany({
            data: [{
                tipo: "RECORDATORIO_SIN_RESPUESTA", postulacionId: null,
                destinatarioEmail: cuentaEmpresa.correo, destinatarioNombre: vacante.empresa.nombre_comercial,
                asunto, titulo: "Candidatos sin respuesta",
                mensaje: `${asunto}.\n\nLa fecha límite de la vacante fue el ${formatearFechaCalendario(fechaLimite)}. ` +
                    `Si no les respondes, el ${formatearFechaCalendario(fechaCierre)} Joby cerrará esas postulaciones ` +
                    `como "No seleccionada" y avisará a cada candidato.\n\n` +
                    "Si sigues buscando, puedes extender la fecha límite de la vacante.",
                enlace, enlaceTexto: "Revisar candidatos",
                tipoColor: "WARNING", claveDeduplicacion: claveRecordatorio(vacante.id, marca, fechaLimite),
                notBefore: new Date(), estado: "PENDIENTE",
            }],
            skipDuplicates: true,
        });
        if (creado.count !== 1) return false;
        // DEC-053 (KAN-43): la campana de la empresa tiene todos sus avisos, también los que le llegan por correo
        await avisarEnCampana(tx, {
            usuarioId: vacante.empresa.usuarioId, titulo: "Candidatos sin respuesta",
            mensaje: `${asunto}. Si no les respondes, el ${formatearFechaCalendario(fechaCierre)} Joby cerrará esas postulaciones como «No seleccionada».`,
            enlace,
        });
        return true;
    });
    return encolado ? "procesado" : "omitido";
}

/** RN-VAC-07: a los 15 y a los 27 días de la fecha límite, la empresa recibe un recordatorio por correo. */
export async function enviarRecordatoriosSinRespuesta({ hoy, presupuesto }: ContextoTrabajo) {
    const menosDeTreinta = corteDiasDesdeFechaLimite(hoy, DIAS_CIERRE_SIN_RESPUESTA);
    const quinceOMas = corteDiasDesdeFechaLimite(hoy, MARCAS_RECORDATORIO[0]);
    return recorrerPorLotes({
        trabajo: "recordatoriosSinRespuesta",
        presupuesto,
        buscarLote: (despuesDeId, tamano) => prisma.vacante.findMany({
            where: {
                id: { gt: despuesDeId },
                estatus: { in: ESTATUS_CON_PLAZO },
                procesoConcluidoAt: null,
                fecha_limite: { gte: menosDeTreinta, lt: quinceOMas },
                postulaciones: { some: { estatus: { in: PENDIENTES } } },
                empresa: { estatus_verificacion: { not: "SUSPENDIDA" } },
            },
            select: { id: true },
            orderBy: { id: "asc" },
            take: tamano,
        }),
        procesar: ({ id }) => encolarRecordatorio(id, hoy),
    });
}

type PostulacionPendiente = Prisma.PostulacionGetPayload<{ include: { estudiante: { select: {
    nombre: true; apellidoPaterno: true; usuario: { select: { id: true; correo: true } };
} } } }>;

/** Evento, aviso en la campana y correo del cierre; el cierre lo firma Joby, no la empresa (DEC-031). */
async function avisarCierreSinRespuesta(tx: Prisma.TransactionClient, datos: {
    post: PostulacionPendiente; vacante: VacanteConEmpresa; fechaLimite: FechaCalendario; ahora: Date;
}) {
    const { post, vacante, fechaLimite, ahora } = datos;
    const estudiante = post.estudiante;
    // DEC-050 (KAN-47): un cambio automático queda como «Sistema»
    await tx.postulacionEvento.create({ data: {
        postulacionId: post.id, secuencia: post.version + 1, tipo: "RECHAZADA",
        actorRol: ActorEvento.SISTEMA, actorId: null,
        estatusAnterior: post.estatus, estatusNuevo: EstatusPostulacion.RECHAZADA,
        mensajePublico: MENSAJE_CIERRE_SIN_RESPUESTA, autorMensaje: AutorMensaje.JOBY, createdAt: ahora,
    } });
    // RN-CTA-19: si la cuenta del estudiante ya se borró, no hay a quién avisar
    if (!estudiante) return;
    await tx.notificacion.create({ data: {
        usuarioId: estudiante.usuario.id, tipo: "GENERAL",
        titulo: `Convocatoria terminada: "${vacante.titulo}"`,
        mensaje: MENSAJE_CIERRE_SIN_RESPUESTA, enlace: "/mis-postulaciones",
    } });
    await tx.$executeRaw`
        INSERT INTO "BandejaEstado" ("usuarioId", "revision", "updatedAt")
        VALUES (${estudiante.usuario.id}, 1, NOW())
        ON CONFLICT ("usuarioId")
        DO UPDATE SET "revision" = "BandejaEstado"."revision" + 1, "updatedAt" = NOW()
    `;
    await tx.outboxEvento.create({ data: {
        tipo: "CAMBIO_ESTATUS", postulacionId: post.id,
        destinatarioEmail: estudiante.usuario.correo,
        destinatarioNombre: `${estudiante.nombre} ${estudiante.apellidoPaterno}`,
        asunto: `Actualización: ${vacante.titulo} - Convocatoria terminada`,
        titulo: "Convocatoria terminada",
        mensaje: `${MENSAJE_CIERRE_SIN_RESPUESTA}\n\nVacante: ${vacante.titulo}\nEmpresa: ${vacante.empresa.nombre_comercial}`,
        enlace: "/mis-postulaciones", enlaceTexto: "Ver Mis Postulaciones", tipoColor: "WARNING",
        claveDeduplicacion: claveCierreSinRespuesta(vacante.id, fechaLimite, post.id),
        notBefore: ahora, estado: "PENDIENTE",
    } });
    await tx.solicitudContacto.updateMany({
        where: { postulacionId: post.id, estatus: "PENDIENTE" },
        data: { estatus: "EXPIRADA", respondidaAt: ahora },
    });
}

async function cerrarPostulacionSinRespuesta(postulacionId: number, hoy: FechaCalendario): Promise<ResultadoElemento> {
    const cerrada = await ejecutarTransaccionSeleccion(async (tx) => {
        // Empresa -> Vacante -> Postulacion, el mismo orden de bloqueo que el resto del flujo.
        const vacante = await bloquearPostulacion(tx, postulacionId);
        const fechaLimite = fechaLimiteConPlazo(vacante);
        if (!vacante || !fechaLimite || diasEntre(fechaLimite, hoy) < DIAS_CIERRE_SIN_RESPUESTA) return false;
        const post = await tx.postulacion.findUnique({
            where: { id: postulacionId },
            include: { estudiante: { select: {
                nombre: true, apellidoPaterno: true, usuario: { select: { id: true, correo: true } },
            } } },
        });
        const ahora = new Date();
        // Las ya cerradas siguen cerradas aunque la empresa extienda la vacante después.
        if (!post || post.vacanteId !== vacante.id || !PENDIENTES.some((estatus) => estatus === post.estatus) ||
            post.editableHasta > ahora) return false;
        const cambio = await tx.postulacion.updateMany({
            where: { id: post.id, vacanteId: vacante.id, version: post.version, estatus: post.estatus,
                editableHasta: { lte: ahora } },
            data: { estatus: EstatusPostulacion.RECHAZADA, motivoResolucion: MOTIVO_CIERRE_SIN_RESPUESTA,
                resueltaAt: ahora, version: { increment: 1 } },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La postulación cambió durante el cierre.");
        await avisarCierreSinRespuesta(tx, { post, vacante, fechaLimite, ahora });
        return true;
    });
    return cerrada ? "procesado" : "omitido";
}

/** RN-VAC-07: a los 30 días de la fecha límite, las postulaciones sin respuesta pasan a "No seleccionada". */
export async function cerrarPostulacionesSinRespuesta({ hoy, presupuesto }: ContextoTrabajo) {
    const treintaOMas = corteDiasDesdeFechaLimite(hoy, DIAS_CIERRE_SIN_RESPUESTA);
    return recorrerPorLotes({
        trabajo: "cierresSinRespuesta",
        presupuesto,
        buscarLote: (despuesDeId, tamano) => prisma.postulacion.findMany({
            where: {
                id: { gt: despuesDeId },
                estatus: { in: PENDIENTES },
                vacante: { estatus: { in: ESTATUS_CON_PLAZO }, procesoConcluidoAt: null, fecha_limite: { lt: treintaOMas } },
            },
            select: { id: true },
            orderBy: { id: "asc" },
            take: tamano,
        }),
        procesar: ({ id }) => cerrarPostulacionSinRespuesta(id, hoy),
    });
}
