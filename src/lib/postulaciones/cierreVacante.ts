import { ActorEvento, AutorMensaje, EstatusPostulacion, Prisma } from "@prisma/client";
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { CAUSA_RETIRO_ESCUELA, MENSAJE_VACANTE_RETIRADA } from "@/lib/vacanteRetiroTextos";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

/** Causa de conclusión de una vacante que retiró la escuela (RN-VAC-12, DEC-046, KAN-46). */
export { CAUSA_RETIRO_ESCUELA, MENSAJE_VACANTE_RETIRADA };

/**
 * Responder a los candidatos pendientes cuando una vacante termina. Lo comparten:
 * - «Cerrar vacante» (RN-VAC-06, DEC-033, DEC-067), el retiro por la escuela (RN-VAC-12, DEC-046) y el cierre a los
 *   30 días de suspensión (RN-EMP-09): responden a todos en la misma transacción, también a los que siguen en sus 5
 *   minutos de gracia;
 * - el trabajo de cierre por lotes (`procesarLoteCierreVacante`): cupo cubierto y empresa desactivada, que
 *   esperan a que termine la gracia (RN-CTA-11).
 */

/** Causa de conclusión de una vacante que la empresa cerró con «Cerrar vacante» (DEC-033). */
export const CAUSA_CIERRE_EMPRESA = "CANCELADA_EMPRESA";
/** Causa de conclusión de las vacantes de una empresa que la escuela desactivó (RN-CTA-11, KAN-45). */
export const CAUSA_EMPRESA_DESACTIVADA = "EMPRESA_DESACTIVADA";
/**
 * Causa de conclusión de las vacantes de una empresa que lleva 30 días suspendida (RN-EMP-09, KAN-37; PM,
 * 2026-11-19): se cierran y sus pendientes reciben «No seleccionada»; si la escuela levanta la suspensión después,
 * siguen cerradas.
 */
export const CAUSA_EMPRESA_SUSPENDIDA = "EMPRESA_SUSPENDIDA";
/** Las causas en las que la postulación la cierra la escuela, no la empresa: el evento lo firma un admin. */
const CAUSAS_DE_LA_ESCUELA = [CAUSA_EMPRESA_DESACTIVADA, CAUSA_RETIRO_ESCUELA, CAUSA_EMPRESA_SUSPENDIDA];

/**
 * RN-CTA-11: mensaje neutro para los candidatos de una empresa desactivada; no dice por qué (PM,
 * 2026-11-04). Texto provisional, fila 20 de "Detalles por definir".
 */
export const MENSAJE_VACANTE_CERRADA =
    "Esta vacante se cerró y tu postulación ya no continuará. Gracias por tu interés; sigue explorando otras vacantes en Joby.";

/** Las postulaciones que todavía esperan respuesta. */
export const ESTATUS_PENDIENTES_DE_RESPUESTA = [EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION];

export type ResolucionCierre = {
    motivo: string;
    prefijoOutbox: string;
    mensajePublico: string;
    titulo: string;
    notificacion: string;
    asunto: string;
    correo: string;
};

type VacanteQueSeCierra = { id: number; titulo: string; causaConclusion: string | null; empresa: { usuarioId: number; nombre_comercial: string } };

/**
 * Los textos y el motivo que recibe cada candidato, según por qué terminó la vacante. Una causa que no
 * conoce es un error: no se responde con los textos de otra.
 */
export function armarResolucionCierre(vacante: VacanteQueSeCierra): ResolucionCierre {
    if (vacante.causaConclusion === CAUSA_RETIRO_ESCUELA) {
        // Textos provisionales salvo el mensaje (fila 21 de «Detalles por definir»)
        return {
            motivo: CAUSA_RETIRO_ESCUELA,
            prefijoOutbox: "rechazo-retiro-escuela",
            mensajePublico: MENSAJE_VACANTE_RETIRADA,
            titulo: "La vacante ya no está disponible",
            notificacion: `La vacante "${vacante.titulo}" ya no está disponible y tu postulación no continuará. Te invitamos a seguir postulando.`,
            asunto: `Actualización: ${vacante.titulo}`,
            correo: `La vacante "${vacante.titulo}" ya no está disponible y tu postulación no continuará.\n\nTe invitamos a seguir postulando a otras vacantes en la Bolsa de Trabajo Joby.`,
        };
    }
    if (vacante.causaConclusion === CAUSA_EMPRESA_DESACTIVADA) {
        return resolucionVacanteCerrada(vacante.titulo, CAUSA_EMPRESA_DESACTIVADA, "rechazo-empresa-desactivada");
    }
    if (vacante.causaConclusion === CAUSA_EMPRESA_SUSPENDIDA) {
        return resolucionVacanteCerrada(vacante.titulo, CAUSA_EMPRESA_SUSPENDIDA, "rechazo-empresa-suspendida");
    }
    if (vacante.causaConclusion === CAUSA_CIERRE_EMPRESA) {
        return {
            motivo: CAUSA_CIERRE_EMPRESA,
            prefijoOutbox: "rechazo-cierre-empresa",
            mensajePublico: "Convocatoria concluida: La empresa dio por concluido el proceso de selección. Tu candidatura no fue seleccionada.",
            titulo: "Proceso de selección concluido por la empresa",
            notificacion: `La empresa ${vacante.empresa.nombre_comercial} dio por concluido el proceso de selección de la vacante "${vacante.titulo}". Tu candidatura no fue seleccionada.`,
            asunto: `Actualización: ${vacante.titulo} - Selección concluida por la empresa`,
            correo: `Agradecemos tu interés y el tiempo dedicado a postularte para "${vacante.titulo}".\n\nLa empresa ${vacante.empresa.nombre_comercial} dio por concluido el proceso de selección. Tu candidatura no fue seleccionada. Te invitamos a explorar las demás oportunidades activas en la Bolsa de Trabajo Joby.`,
        };
    }
    if (vacante.causaConclusion !== "CUPO_CUBIERTO") {
        throw new Error(`Causa de conclusión sin textos de respuesta: ${vacante.causaConclusion ?? "null"}.`);
    }
    return {
        motivo: "CUPO_CUBIERTO",
        prefijoOutbox: "rechazo-cupo",
        mensajePublico: "Convocatoria concluida: Las plazas disponibles fueron cubiertas por otros postulantes seleccionados.",
        titulo: "Convocatoria finalizada",
        notificacion: `La vacante "${vacante.titulo}" en ${vacante.empresa.nombre_comercial} ha cubierto el 100% de sus plazas disponibles.`,
        asunto: `Actualización: ${vacante.titulo} - Plazas cubiertas`,
        correo: `Agradecemos enormemente tu interés y el tiempo dedicado a postularte para "${vacante.titulo}".\n\nTe informamos que las plazas para esta posición han sido asignadas en su totalidad. Te invitamos a continuar explorando las demás oportunidades activas en la Bolsa de Trabajo Joby.`,
    };
}

/**
 * El mensaje neutro de una empresa desactivada o que lleva 30 días suspendida: no dice por qué (PM, 2026-11-04 y
 * 2026-11-19). Textos provisionales, filas 20 y 12 de "Detalles por definir".
 */
function resolucionVacanteCerrada(titulo: string, motivo: string, prefijoOutbox: string): ResolucionCierre {
    return {
        motivo,
        prefijoOutbox,
        mensajePublico: MENSAJE_VACANTE_CERRADA,
        titulo: "La vacante se cerró",
        notificacion: `La vacante "${titulo}" se cerró y tu postulación ya no continuará. Gracias por tu interés; sigue explorando otras vacantes en Joby.`,
        asunto: `Actualización: ${titulo}`,
        correo: `La vacante "${titulo}" se cerró y tu postulación ya no continuará.\n\nGracias por tu interés; sigue explorando otras vacantes en la Bolsa de Trabajo Joby.`,
    };
}

/** Lo que hace falta del estudiante para avisarle. */
export const INCLUDE_ESTUDIANTE_PARA_CIERRE = {
    estudiante: {
        select: {
            id: true,
            nombre: true,
            apellidoPaterno: true,
            usuarioId: true,
            usuario: { select: { id: true, correo: true } },
        },
    },
} as const;

type CandidaturaQueSeCierra = Prisma.PostulacionGetPayload<{ include: typeof INCLUDE_ESTUDIANTE_PARA_CIERRE }>;
type EstudianteQueSeAvisa = NonNullable<CandidaturaQueSeCierra["estudiante"]>;

const DATOS_RESPUESTA = (resolucion: ResolucionCierre, ahora: Date) => ({
    estatus: EstatusPostulacion.RECHAZADA,
    motivoResolucion: resolucion.motivo,
    resueltaAt: ahora,
    version: { increment: 1 },
});

/**
 * El evento RECHAZADA con el mensaje que ve el estudiante. Una empresa desactivada o una vacante retirada no
 * las decide la empresa: lo firma la escuela. El cierre a los 30 días de una suspensión es automático: «Sistema»
 * (DEC-050).
 */
function actorDelCierre(motivo: string): ActorEvento {
    if (motivo === CAUSA_EMPRESA_SUSPENDIDA) return ActorEvento.SISTEMA;
    return CAUSAS_DE_LA_ESCUELA.includes(motivo) ? ActorEvento.ADMIN : ActorEvento.EMPRESA;
}

function armarEvento(vacante: Pick<VacanteQueSeCierra, "empresa">, post: CandidaturaQueSeCierra, resolucion: ResolucionCierre, ahora: Date, nuevaVersion: number) {
    const actorRol = actorDelCierre(resolucion.motivo);
    return {
        postulacionId: post.id,
        secuencia: nuevaVersion,
        tipo: "RECHAZADA" as const,
        actorRol,
        actorId: actorRol === ActorEvento.EMPRESA ? vacante.empresa.usuarioId : null,
        estatusAnterior: post.estatus,
        estatusNuevo: EstatusPostulacion.RECHAZADA,
        mensajePublico: resolucion.mensajePublico,
        // HZ-67: el texto del cierre es de Joby, aunque lo haya pedido la empresa
        autorMensaje: AutorMensaje.JOBY,
        createdAt: ahora,
    };
}

/** El aviso en la campana del estudiante. */
function armarNotificacion(estudiante: EstudianteQueSeAvisa, resolucion: ResolucionCierre) {
    return {
        usuarioId: estudiante.usuario.id,
        titulo: resolucion.motivo === "CUPO_CUBIERTO" ? "Convocatoria concluida" : resolucion.titulo,
        mensaje: resolucion.notificacion,
        enlace: "/mis-postulaciones",
        tipo: "GENERAL" as const,
    };
}

/** El correo al estudiante, en la cola. */
function armarCorreo(post: CandidaturaQueSeCierra, estudiante: EstudianteQueSeAvisa, resolucion: ResolucionCierre, ahora: Date, nuevaVersion: number) {
    return {
        tipo: "CAMBIO_ESTATUS",
        postulacionId: post.id,
        destinatarioEmail: estudiante.usuario.correo,
        destinatarioNombre: `${estudiante.nombre} ${estudiante.apellidoPaterno}`,
        asunto: resolucion.asunto,
        titulo: resolucion.titulo,
        mensaje: resolucion.correo,
        enlace: "/mis-postulaciones",
        enlaceTexto: "Ver Mis Postulaciones",
        tipoColor: "WARNING",
        claveDeduplicacion: `${resolucion.prefijoOutbox}:${post.id}:${nuevaVersion}`,
        notBefore: ahora,
        estado: "PENDIENTE",
    };
}

const DATOS_SOLICITUD_VENCIDA = (ahora: Date) => ({ estatus: "EXPIRADA" as const, respondidaAt: ahora });

/**
 * Pasa una candidatura bloqueada a RECHAZADA («No seleccionada») y deja su evento con el mensaje, el aviso
 * en la campana y el correo en la cola; vence sus solicitudes de contacto pendientes. Con
 * `respetarGracia`, el cambio solo procede si su gracia ya terminó. La usa el trabajo de cierre por lotes;
 * «Cerrar vacante» escribe lo mismo en bloque (`responderPendientesAlCerrar`).
 */
export async function resolverCandidaturaPorCierre(tx: Prisma.TransactionClient, { vacante, post, resolucion, ahora, respetarGracia }: {
    vacante: Pick<VacanteQueSeCierra, "id" | "empresa">;
    post: CandidaturaQueSeCierra;
    resolucion: ResolucionCierre;
    ahora: Date;
    respetarGracia: boolean;
}): Promise<void> {
    const cambio = await tx.postulacion.updateMany({
        where: {
            id: post.id, vacanteId: vacante.id, version: post.version, estatus: post.estatus,
            ...(respetarGracia ? { editableHasta: { lte: ahora } } : {}),
        },
        data: DATOS_RESPUESTA(resolucion, ahora),
    });
    if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La candidatura cambió durante el cierre.");
    const actualizada = await tx.postulacion.findUniqueOrThrow({ where: { id: post.id }, select: { version: true } });
    const nuevaVersion = actualizada.version;

    await tx.postulacionEvento.create({ data: armarEvento(vacante, post, resolucion, ahora, nuevaVersion) });

    // RN-CTA-19: si la cuenta del estudiante ya se borró, no hay a quién avisar
    const estudiante = post.estudiante;
    if (estudiante) {
        await tx.notificacion.create({ data: armarNotificacion(estudiante, resolucion) });
        // La campana del estudiante vuelve a leer su bandeja
        await tx.$executeRaw`
            INSERT INTO "BandejaEstado" ("usuarioId", "revision", "updatedAt")
            VALUES (${estudiante.usuario.id}, 1, NOW())
            ON CONFLICT ("usuarioId")
            DO UPDATE SET "revision" = "BandejaEstado"."revision" + 1, "updatedAt" = NOW()
        `;
        await tx.outboxEvento.create({ data: armarCorreo(post, estudiante, resolucion, ahora, nuevaVersion) });
        enviarCorreosAlMomento();
    }

    await tx.solicitudContacto.updateMany({
        where: { postulacionId: post.id, estatus: "PENDIENTE" },
        data: DATOS_SOLICITUD_VENCIDA(ahora),
    });
}

/**
 * RN-VAC-06 (DEC-033, DEC-067): responde a todas las candidaturas pendientes de una vacante que se acaba de
 * cerrar, también a las que siguen en su gracia. Debe correr en la misma transacción que marca la vacante,
 * con la empresa y la vacante ya bloqueadas. Escribe en bloque, así son unas pocas consultas sin importar
 * cuántos candidatos haya y la transacción no se acerca a su tiempo límite. Devuelve cuántas respondió.
 */
export async function responderPendientesAlCerrar(tx: Prisma.TransactionClient, vacante: VacanteQueSeCierra, ahora: Date): Promise<number> {
    const pendientes = await tx.postulacion.findMany({
        where: { vacanteId: vacante.id, estatus: { in: ESTATUS_PENDIENTES_DE_RESPUESTA } },
        select: { id: true },
        orderBy: { id: "asc" },
    });
    if (pendientes.length === 0) return 0;
    const ids = pendientes.map((post) => post.id);
    await tx.$queryRaw`SELECT id FROM "Postulacion" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
    const candidaturas = await tx.postulacion.findMany({
        where: { id: { in: ids }, vacanteId: vacante.id, estatus: { in: ESTATUS_PENDIENTES_DE_RESPUESTA } },
        orderBy: { id: "asc" },
        include: INCLUDE_ESTUDIANTE_PARA_CIERRE,
    });
    if (candidaturas.length === 0) return 0;
    const resolucion = armarResolucionCierre(vacante);
    const idsBloqueados = candidaturas.map((post) => post.id);

    const cambio = await tx.postulacion.updateMany({
        where: { id: { in: idsBloqueados }, vacanteId: vacante.id, estatus: { in: ESTATUS_PENDIENTES_DE_RESPUESTA } },
        data: DATOS_RESPUESTA(resolucion, ahora),
    });
    if (cambio.count !== idsBloqueados.length) throw new ErrorProcesoSeleccion("La candidatura cambió durante el cierre.");

    // Las filas están bloqueadas: la versión nueva de cada una es la leída más uno
    await tx.postulacionEvento.createMany({
        data: candidaturas.map((post) => armarEvento(vacante, post, resolucion, ahora, post.version + 1)),
    });

    // RN-CTA-19: si la cuenta del estudiante ya se borró, no hay a quién avisar
    const conCuenta = candidaturas.flatMap((post) => (post.estudiante ? [{ post, estudiante: post.estudiante }] : []));
    if (conCuenta.length > 0) {
        await tx.notificacion.createMany({ data: conCuenta.map(({ estudiante }) => armarNotificacion(estudiante, resolucion)) });
        // Una sola sentencia y en orden de usuario, para no cruzar bloqueos con otro cierre
        const usuarios = [...new Set(conCuenta.map(({ estudiante }) => estudiante.usuario.id))].sort((a, b) => a - b);
        await tx.$executeRaw`
            INSERT INTO "BandejaEstado" ("usuarioId", "revision", "updatedAt")
            SELECT u, 1, NOW() FROM unnest(${usuarios}::int[]) AS u ORDER BY u
            ON CONFLICT ("usuarioId")
            DO UPDATE SET "revision" = "BandejaEstado"."revision" + 1, "updatedAt" = NOW()
        `;
        await tx.outboxEvento.createMany({
            data: conCuenta.map(({ post, estudiante }) => armarCorreo(post, estudiante, resolucion, ahora, post.version + 1)),
        });
        enviarCorreosAlMomento();
    }

    await tx.solicitudContacto.updateMany({
        where: { postulacionId: { in: idsBloqueados }, estatus: "PENDIENTE" },
        data: DATOS_SOLICITUD_VENCIDA(ahora),
    });
    return idsBloqueados.length;
}
