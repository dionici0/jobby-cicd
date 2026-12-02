import { randomUUID } from "node:crypto";
import { EstadoCuenta, EstatusPostulacion, EstatusVacante, Prisma, RolUsuario } from "@prisma/client";
import { bloquearCascadasCuenta, bloquearCuentaCascada, omitirOutboxCuenta } from "@/lib/postulaciones/cascadasCuenta";
import { ErrorProcesoSeleccion, bloquearCuentaActor, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { urlDeLaApp } from "@/lib/urlApp";
import { CAUSA_EMPRESA_DESACTIVADA, procesarLoteCierreVacante } from "@/lib/trabajos/procesarCierreVacante";
import { MOTIVO_CUENTA_DESACTIVADA } from "@/lib/reglasPostulacion";
import {
    ACCION_CUENTA_DESACTIVADA, ACCION_CUENTA_REACTIVADA, ACTOR_ADMIN, OBJETIVO_EMPRESA, OBJETIVO_ESTUDIANTE, registrarEnBitacora,
} from "@/lib/cuentas/bitacora";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

// RN-CTA-11 (DEC-011, DEC-014): la escuela desactiva o reactiva una cuenta de estudiante o empresa.
// Desactivar es lo definitivo, a diferencia de suspender una empresa (DEC-026, KAN-37):
// - la cuenta no entra y sus sesiones se cortan (sube `sesionVersion`, RN-CTA-10);
// - estudiante: sus postulaciones en proceso pasan a CANCELADA; si estaba seleccionado, se avisa a la
//   empresa (DEC-024: ya no hay plazas);
// - empresa: sus vacantes se cierran y sus candidatos en proceso pasan a RECHAZADA con un mensaje neutro,
//   con el cierre por lotes de siempre (`procesarCierreVacante.ts`);
// - si el estudiante había pedido su baja, la desactivación manda y se cancela el borrado (DEC-011).
// Reactivar la deja entrar otra vez; lo cancelado o cerrado sigue así.

export const PENDIENTES = [EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION];
export { MOTIVO_CUENTA_DESACTIVADA };
export const MAX_CARACTERES_MOTIVO = 500;

const ESTADOS_QUE_SE_DESACTIVAN: readonly EstadoCuenta[] = [EstadoCuenta.ACTIVA, EstadoCuenta.BAJA_SOLICITADA];
const ROLES_QUE_SE_DESACTIVAN: readonly RolUsuario[] = [RolUsuario.ESTUDIANTE, RolUsuario.EMPRESA];
/** Si otra transacción tiene la vacante, el cierre inmediato reintenta antes de dejarlo a la tarea diaria. */
const REINTENTOS_SI_OCUPADA = 3;
const ESPERA_SI_OCUPADA_MS = 300;

// Textos provisionales, por confirmar con el PM (fila 20 de "Detalles por definir").
export const CORREO_DESACTIVADA = {
    asunto: "Tu cuenta de Joby fue desactivada",
    titulo: "Tu cuenta fue desactivada",
    mensaje: "La escuela desactivó tu cuenta de Joby, así que ya no puedes entrar.\n\nSi crees que es un error, comunícate con Vinculación de la UT Chetumal.",
};
export const CORREO_REACTIVADA = {
    asunto: "Tu cuenta de Joby está activa de nuevo",
    titulo: "Ya puedes volver a entrar",
    mensaje: "La escuela reactivó tu cuenta de Joby. Ya puedes entrar con tu correo y tu contraseña.",
};

export type ResultadoDesactivacion = { trabajosCierre: number[] };

async function encolarCorreoCuenta(tx: Prisma.TransactionClient, usuario: { id: number; correo: string }, correo: typeof CORREO_DESACTIVADA, tipoColor: "DANGER" | "SUCCESS", enlace?: string) {
    await tx.outboxEvento.create({
        data: {
            tipo: "ESTADO_CUENTA",
            postulacionId: null,
            destinatarioEmail: usuario.correo,
            asunto: correo.asunto,
            titulo: correo.titulo,
            mensaje: correo.mensaje,
            enlace: enlace ?? null,
            enlaceTexto: enlace ? "Iniciar sesión" : null,
            tipoColor,
            // Solo se persiste al confirmar: los reintentos de la transacción descartan la clave anterior.
            claveDeduplicacion: `estado-cuenta:${usuario.id}:${randomUUID()}`,
            notBefore: new Date(),
            estado: "PENDIENTE",
        },
    });
    enviarCorreosAlMomento();
}

function validarMotivo(motivo: string): string {
    const limpio = motivo.trim();
    if (!limpio) throw new ErrorProcesoSeleccion("Escribe el motivo de la desactivación.");
    if (limpio.length > MAX_CARACTERES_MOTIVO) {
        throw new ErrorProcesoSeleccion(`El motivo no puede pasar de ${MAX_CARACTERES_MOTIVO} caracteres.`);
    }
    return limpio;
}

async function bloquearAdmin(tx: Prisma.TransactionClient, adminUsuarioId: number) {
    const admin = await bloquearCuentaActor(tx, { usuarioId: adminUsuarioId, rol: RolUsuario.ADMIN, exigirVerificado: false });
    if (!admin.admin) throw new ErrorProcesoSeleccion("No tienes permisos para esta acción administrativa.");
    return { ...admin, admin: admin.admin };
}

/** RN-ADM-07 (DEC-050): el cambio de estado de la cuenta queda en la bitácora, sobre el estudiante o la empresa. */
async function registrarCambioDeCuenta(tx: Prisma.TransactionClient, adminId: number, cuenta: {
    estadoCuenta: EstadoCuenta; estudiante: { id: number } | null; empresa: { id: number } | null;
}, cambio: { accion: string; estado: EstadoCuenta; motivo: string | null }) {
    const objetivo = cuenta.estudiante
        ? { objetivoTipo: OBJETIVO_ESTUDIANTE, objetivoId: cuenta.estudiante.id }
        : cuenta.empresa ? { objetivoTipo: OBJETIVO_EMPRESA, objetivoId: cuenta.empresa.id } : null;
    if (!objetivo) return;
    await registrarEnBitacora(tx, {
        actor: { tipo: ACTOR_ADMIN, adminId }, accion: cambio.accion, ...objetivo, motivo: cambio.motivo,
        antes: { estadoCuenta: cuenta.estadoCuenta }, despues: { estadoCuenta: cambio.estado },
    });
}

type CierreProcesosEstudiante = {
    estudianteId: number;
    /** `MOTIVO_CUENTA_DESACTIVADA` (la escuela) o `MOTIVO_BAJA_ESTUDIANTE` (RN-CTA-12, el estudiante). */
    motivo: string;
    actor: { rol: RolUsuario; usuarioId: number };
    ahora: Date;
    /** RN-NOT-03: en la baja, el aviso a la empresa de un seleccionado va solo a la campana. */
    avisoSeleccionPorCorreo: boolean;
    /** Si la empresa ya supo de la baja de esta cuenta (se desactiva una baja solicitada), no se repite. */
    avisarSeleccion?: boolean;
};

/**
 * La cuenta del estudiante se desactiva o se da de baja: sus postulaciones en proceso pasan a CANCELADA
 * con el motivo, las terminadas se quedan como están y, si estaba seleccionado, se avisa a la empresa
 * (DEC-024: la selección se conserva).
 */
export async function cerrarProcesosEstudiante(tx: Prisma.TransactionClient, opciones: CierreProcesosEstudiante) {
    const { estudianteId, motivo, actor, ahora } = opciones;
    const postulaciones = await tx.postulacion.findMany({
        where: { estudianteId, estatus: { in: [...PENDIENTES, EstatusPostulacion.ACEPTADA] } },
        orderBy: { id: "asc" },
        include: {
            vacante: { select: { id: true, titulo: true, empresa: { select: { usuarioId: true, usuario: { select: { correo: true } } } } } },
        },
    });
    for (const post of postulaciones) {
        if (post.estatus === EstatusPostulacion.ACEPTADA) {
            if (opciones.avisarSeleccion === false) continue;
            // DEC-024: la selección se conserva; la empresa sabe que esa persona ya no está disponible
            const mensaje = `La persona que seleccionaste para «${post.vacante.titulo}» ya no está disponible en Joby.`;
            await tx.notificacion.create({ data: {
                usuarioId: post.vacante.empresa.usuarioId, titulo: "Una persona seleccionada ya no está disponible",
                mensaje, enlace: "/empresa/inicio", tipo: "GENERAL",
            } });
            await tx.$executeRaw`
                INSERT INTO "BandejaEstado" ("usuarioId", "revision", "updatedAt")
                VALUES (${post.vacante.empresa.usuarioId}, 1, NOW())
                ON CONFLICT ("usuarioId")
                DO UPDATE SET "revision" = "BandejaEstado"."revision" + 1, "updatedAt" = NOW()`;
            if (!opciones.avisoSeleccionPorCorreo) continue;
            await tx.outboxEvento.create({ data: {
                tipo: "ESTADO_CUENTA", postulacionId: null,
                destinatarioEmail: post.vacante.empresa.usuario.correo,
                asunto: `Actualización: ${post.vacante.titulo}`, titulo: "Una persona seleccionada ya no está disponible",
                mensaje, enlace: `${urlDeLaApp()}/empresa/inicio`, enlaceTexto: "Ir a mi panel", tipoColor: "WARNING",
                claveDeduplicacion: `seleccion-no-disponible:${post.id}:${randomUUID()}`, notBefore: ahora, estado: "PENDIENTE",
            } });
            enviarCorreosAlMomento();
            continue;
        }
        const cambio = await tx.postulacion.updateMany({
            where: { id: post.id, version: post.version, estatus: post.estatus },
            data: { estatus: EstatusPostulacion.CANCELADA, motivoResolucion: motivo, canceladaAt: ahora, resueltaAt: ahora, version: { increment: 1 } },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("Una postulación cambió mientras se cerraba la cuenta. Vuelve a intentarlo.");
        await tx.postulacionEvento.create({ data: {
            postulacionId: post.id, secuencia: post.version + 1, tipo: "CANCELADA",
            actorRol: actor.rol, actorId: actor.usuarioId,
            estatusAnterior: post.estatus, estatusNuevo: EstatusPostulacion.CANCELADA, createdAt: ahora,
        } });
        // Las invitaciones de chat pendientes de esa postulación ya no sirven
        await tx.solicitudContacto.updateMany({
            where: { postulacionId: post.id, estatus: "PENDIENTE" },
            data: { estatus: "EXPIRADA", respondidaAt: ahora },
        });
    }
}

/**
 * Empresa desactivada: cierra sus vacantes y deja un trabajo de cierre por cada una con candidatos en
 * proceso. El trabajo los pasa a RECHAZADA con el mensaje neutro; se procesa en cuanto termina la
 * transacción y, si algo queda pendiente, en la tarea diaria.
 */
async function cerrarVacantesEmpresa(tx: Prisma.TransactionClient, empresaId: number, ahora: Date): Promise<number[]> {
    const vacantes = await tx.vacante.findMany({ where: { empresaId }, orderBy: { id: "asc" } });
    const trabajos: number[] = [];
    for (const vacante of vacantes) {
        if (vacante.procesoConcluidoAt === null) {
            const cambio = await tx.vacante.updateMany({
                where: { id: vacante.id, empresaId, updatedAt: vacante.updatedAt, procesoConcluidoAt: null },
                data: {
                    estatus: EstatusVacante.CERRADA,
                    cerrada_en: vacante.cerrada_en ?? ahora,
                    procesoConcluidoAt: ahora,
                    causaConclusion: CAUSA_EMPRESA_DESACTIVADA,
                },
            });
            if (cambio.count !== 1) throw new ErrorProcesoSeleccion("Una vacante cambió durante la desactivación. Vuelve a intentarlo.");
        } else if (vacante.causaConclusion !== CAUSA_EMPRESA_DESACTIVADA) {
            // Ya concluida por otra causa: su propio trabajo de cierre resuelve a sus candidatos. Se procesa
            // ahora junto con los demás, para que no esperen a la tarea diaria.
            const propio = await tx.trabajoCierre.findFirst({
                where: { vacanteId: vacante.id, estado: { in: ["PENDIENTE", "EN_PROCESO"] } },
                select: { id: true },
            });
            if (propio) trabajos.push(propio.id);
            continue;
        }
        const totalAfectadas = await tx.postulacion.count({ where: { vacanteId: vacante.id, estatus: { in: PENDIENTES } } });
        if (totalAfectadas === 0) continue;
        const activo = await tx.trabajoCierre.findFirst({
            where: { vacanteId: vacante.id, estado: { in: ["PENDIENTE", "EN_PROCESO"] } },
            select: { id: true },
        });
        const trabajo = activo ?? await tx.trabajoCierre.create({
            data: { vacanteId: vacante.id, estado: "PENDIENTE", version: 1, totalAfectadas },
            select: { id: true },
        });
        trabajos.push(trabajo.id);
    }
    return trabajos;
}

/** RN-CTA-11: desactiva la cuenta y cierra sus procesos, todo en una transacción. */
export async function desactivarCuenta(adminUsuarioId: number, usuarioId: number, motivo: string): Promise<ResultadoDesactivacion> {
    const motivoLimpio = validarMotivo(motivo);
    return ejecutarTransaccionSeleccion(async (tx) => {
        const admin = await bloquearAdmin(tx, adminUsuarioId);
        const cuenta = await bloquearCuentaCascada(tx, usuarioId);
        if (!cuenta || !ROLES_QUE_SE_DESACTIVAN.includes(cuenta.rol)) {
            throw new ErrorProcesoSeleccion("Solo se desactivan cuentas de estudiantes y empresas.");
        }
        if (!ESTADOS_QUE_SE_DESACTIVAN.includes(cuenta.estadoCuenta)) {
            throw new ErrorProcesoSeleccion(cuenta.estadoCuenta === EstadoCuenta.DESACTIVADA
                ? "Esta cuenta ya está desactivada."
                : "Esta cuenta todavía no verifica su correo; se borra sola a los 7 días.");
        }
        const postulacionIds = await bloquearCascadasCuenta(tx, usuarioId);
        const ahora = new Date();

        const cambio = await tx.user.updateMany({
            where: { id: cuenta.id, estadoCuenta: cuenta.estadoCuenta, updatedAt: cuenta.updatedAt },
            data: {
                estadoCuenta: EstadoCuenta.DESACTIVADA,
                estadoCuentaAt: ahora,
                estadoCuentaMotivo: motivoLimpio,
                estadoCuentaPorId: adminUsuarioId,
                // RN-CTA-10: corta todas sus sesiones al instante
                sesionVersion: { increment: 1 },
                // DEC-011: si había pedido su baja, la desactivación manda y se cancela el borrado
                deletedAt: null,
                scheduledDeletionAt: null,
            },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La cuenta cambió. Recarga la página e intenta de nuevo.");
        await registrarCambioDeCuenta(tx, admin.admin.id, cuenta, {
            accion: ACCION_CUENTA_DESACTIVADA, estado: EstadoCuenta.DESACTIVADA, motivo: motivoLimpio,
        });

        let trabajosCierre: number[] = [];
        if (cuenta.rol === RolUsuario.ESTUDIANTE && cuenta.estudiante) {
            // Los correos pendientes sobre sus postulaciones ya no se mandan
            await omitirOutboxCuenta(tx, postulacionIds);
            await cerrarProcesosEstudiante(tx, {
                estudianteId: cuenta.estudiante.id, motivo: MOTIVO_CUENTA_DESACTIVADA,
                actor: { rol: RolUsuario.ADMIN, usuarioId: adminUsuarioId }, ahora, avisoSeleccionPorCorreo: true,
                // Una baja solicitada ya avisó a la empresa de sus seleccionados
                avisarSeleccion: cuenta.estadoCuenta !== EstadoCuenta.BAJA_SOLICITADA,
            });
        }
        if (cuenta.rol === RolUsuario.EMPRESA && cuenta.empresa) {
            trabajosCierre = await cerrarVacantesEmpresa(tx, cuenta.empresa.id, ahora);
        }
        // Los correos que aún esperaban salir hacia esta cuenta ya no se mandan (p. ej. "nueva postulación")
        await tx.outboxEvento.updateMany({
            where: { destinatarioEmail: cuenta.correo, estado: { in: ["PENDIENTE", "ERROR"] } },
            data: { estado: "OMITIDO" },
        });
        await encolarCorreoCuenta(tx, cuenta, CORREO_DESACTIVADA, "DANGER");
        return { trabajosCierre };
    });
}

/** RN-CTA-11: reactiva una cuenta desactivada. Puede volver a entrar; lo cancelado o cerrado sigue así. */
export async function reactivarCuenta(adminUsuarioId: number, usuarioId: number, motivo: string): Promise<void> {
    const motivoLimpio = motivo.trim().slice(0, MAX_CARACTERES_MOTIVO) || null;
    await ejecutarTransaccionSeleccion(async (tx) => {
        const admin = await bloquearAdmin(tx, adminUsuarioId);
        const cuenta = await bloquearCuentaCascada(tx, usuarioId);
        if (!cuenta || !ROLES_QUE_SE_DESACTIVAN.includes(cuenta.rol) || cuenta.estadoCuenta !== EstadoCuenta.DESACTIVADA) {
            throw new ErrorProcesoSeleccion("Esta cuenta no está desactivada.");
        }
        const ahora = new Date();
        const cambio = await tx.user.updateMany({
            where: { id: cuenta.id, estadoCuenta: EstadoCuenta.DESACTIVADA, updatedAt: cuenta.updatedAt },
            data: {
                estadoCuenta: EstadoCuenta.ACTIVA,
                estadoCuentaAt: ahora,
                estadoCuentaMotivo: motivoLimpio,
                estadoCuentaPorId: adminUsuarioId,
            },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La cuenta cambió. Recarga la página e intenta de nuevo.");
        await registrarCambioDeCuenta(tx, admin.admin.id, cuenta, {
            accion: ACCION_CUENTA_REACTIVADA, estado: EstadoCuenta.ACTIVA, motivo: motivoLimpio,
        });
        await encolarCorreoCuenta(tx, cuenta, CORREO_REACTIVADA, "SUCCESS", `${urlDeLaApp()}/login`);
    });
}

/**
 * "De inmediato" (RN-CTA-11): procesa los trabajos de cierre de una empresa desactivada en cuanto termina
 * la transacción. Lo que quede, como postulaciones en sus 5 minutos de gracia, lo termina la tarea diaria.
 */
export async function procesarCierresDesactivacion(trabajos: number[], maxLotes = 40): Promise<void> {
    for (const trabajoId of trabajos) {
        let reintentos = 0;
        for (let lote = 0; lote < maxLotes; lote++) {
            const resultado = await procesarLoteCierreVacante(25, trabajoId);
            // Otra transacción tiene la vacante (p. ej. alguien postulando justo ahora): espera y reintenta
            if (resultado.busy && reintentos < REINTENTOS_SI_OCUPADA) {
                reintentos++;
                await new Promise((resolver) => setTimeout(resolver, ESPERA_SI_OCUPADA_MS * reintentos));
                continue;
            }
            if (resultado.finalizado || resultado.procesados === 0 || resultado.error || resultado.busy) break;
        }
    }
}
