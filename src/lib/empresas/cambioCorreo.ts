import { randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { EstadoCuenta, Prisma, RolUsuario, type CambioCorreoPendiente, type Empresa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { huella } from "@/lib/auth/claves";
import { revisarContrasenaConLimite } from "@/lib/auth/contrasenaActual";
import { VIGENCIA_ENLACE_MINUTOS } from "@/lib/auth/recuperacion";
import {
    CODIGO_AGOTADO, CODIGO_VENCIDO, MAX_INTENTOS_CODIGO, MINUTOS_CODIGO, reenviosAgotados, segundosParaReenviar,
} from "@/lib/registro/codigoVerificacion";
import { describirEspera } from "@/lib/registro/registroPendiente";
import { correoSchema } from "@/lib/registro/esquemas";
import { ErrorProcesoSeleccion, bloquearCuentaActor, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { ACTOR_ADMIN, ACTOR_EMPRESA, OBJETIVO_EMPRESA, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { puedeAcceder } from "@/lib/permisosAdmin";
import { formatearInstante } from "@/lib/fechasChetumal";
import { toTitleCase } from "@/lib/toTitleCase";
import { generateSecureToken, hashToken } from "@/lib/utils/crypto";
import { urlDeLaApp } from "@/lib/urlApp";
import { HORAS_CAMBIO_CORREO_VENCIDO, MAX_CARACTERES_MOTIVO_CAMBIO } from "./cuentaLimites";
import { ACCION_CORREO_CAMBIADO } from "./accionesBitacora";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

export { HORAS_CAMBIO_CORREO_VENCIDO, MAX_CARACTERES_MOTIVO_CAMBIO };

/*
 * RN-EMP-16 (DEC-018, DEC-045): el correo de la cuenta de una empresa.
 * - La empresa lo cambia con su contraseña y un código enviado al correo nuevo. El código funciona igual que
 *   el del registro (PM, 2026-11-18): 6 dígitos, 15 minutos, 5 intentos y la misma escalera de reenvíos
 *   (RN-CTA-04, DEC-078). Al confirmar, la persona nueva escribe su nombre y su cargo y declara que está
 *   autorizada.
 * - Si la empresa perdió el acceso, el admin lo cambia desde la ficha, con un motivo y tras confirmar con la
 *   empresa por otro medio.
 * - En los dos casos la contraseña anterior deja de servir y al correo nuevo le llega un enlace para crear la
 *   suya (PM, 2026-11-18: así la persona que se va no conserva el acceso aunque haya hecho el cambio). Se
 *   cierran todas las sesiones, también la de quien confirmó, los correos pendientes de la cola pasan al
 *   correo nuevo, se
 *   cancela el enlace de recuperación del anterior, se avisa al correo anterior y queda en la bitácora.
 * Textos provisionales: fila 13 de «Detalles por definir».
 */

export { ACCION_CORREO_CAMBIADO };

export const AVISO_CORREO_EN_USO = "Ese correo ya está en uso en Joby.";
export const AVISO_MISMO_CORREO = "Es el mismo correo que ya usa la cuenta.";
export const AVISO_SIN_CAMBIO_PENDIENTE = "No hay un cambio de correo en curso. Vuelve a empezar.";
export const AVISO_CODIGO_USADO = "El código ya se usó o venció. Pide uno nuevo.";
export const AVISO_CONTRASENA_INCORRECTA = "La contraseña no es correcta.";
export const AVISO_CUENTA_NO_ACTIVA = "Solo se puede cambiar el correo de una cuenta activa.";
/**
 * RN-EMP-13 (PM, 2026-11-19): mientras la solicitud está en revisión, el correo y el responsable no cambian por
 * cuenta de la empresa (el admin aprueba lo que revisó); lo cambia la escuela desde la ficha. Texto provisional.
 */
export const AVISO_CORREO_EN_REVISION =
    "Mientras tu solicitud está en revisión no puedes cambiar el correo. Si lo necesitas, pídeselo a Vinculación de la UT Chetumal.";
const AVISO_SIN_PERMISO_CUENTA = "Tu cuenta ya no tiene permiso para esta operación. Inicia sesión de nuevo.";

/** Un renglón cancelado o ya usado se queda sin código, pero conserva la escalera de reenvíos. */
const SIN_CODIGO = "";

function textoObligatorio(mensaje: string, max: number) {
    return z.string({ error: mensaje }).trim().min(2, mensaje).max(max, `Máximo ${max} caracteres.`);
}

/** Persona responsable de la cuenta: los mismos límites que el Paso 2 del perfil. */
export const contactoResponsableSchema = z.object({
    nombre: textoObligatorio("Escribe el nombre de la persona responsable.", 100),
    apellidoPaterno: textoObligatorio("Escribe el apellido paterno.", 100),
    apellidoMaterno: z.string().trim().max(100, "Máximo 100 caracteres.").optional().nullable(),
    cargo: textoObligatorio("Escribe el cargo de la persona responsable.", 150),
});
export type ContactoResponsable = z.infer<typeof contactoResponsableSchema>;

const solicitudSchema = z.object({
    correoNuevo: correoSchema,
    password: z.string({ error: "Escribe tu contraseña actual." }).min(1, "Escribe tu contraseña actual."),
});

const confirmacionSchema = contactoResponsableSchema.extend({
    codigo: z.string({ error: "Escribe el código de 6 dígitos." }).trim().regex(/^\d{6}$/, "Escribe el código de 6 dígitos."),
    autorizado: z.literal(true, { error: "Confirma que estás autorizado por la empresa para gestionar su cuenta." }),
});

const cambioAdminSchema = contactoResponsableSchema.extend({
    correoNuevo: correoSchema,
    motivo: z.string({ error: "Escribe el motivo del cambio." }).trim().min(1, "Escribe el motivo del cambio.")
        .max(MAX_CARACTERES_MOTIVO_CAMBIO, `El motivo no puede pasar de ${MAX_CARACTERES_MOTIVO_CAMBIO} caracteres.`),
    confirmado: z.literal(true, { error: "Confirma que hablaste con la empresa por un medio distinto de este correo." }),
});

function primerError(error: z.ZodError): string {
    return error.issues[0]?.message ?? "Revisa los datos.";
}

// --- Textos de los correos (provisionales) ---

export function correoCodigoCambio(nombreComercial: string, codigo: string) {
    return {
        subject: "Tu código para cambiar el correo - Joby",
        title: "Confirma tu correo nuevo",
        message: `Pidieron usar este correo para entrar a la cuenta de la empresa «${nombreComercial}» en Joby. Para confirmarlo, escribe este código de 6 dígitos:\n\n${codigo}\n\nVence en ${MINUTOS_CODIGO} minutos.\n\nSi no fuiste tú, ignora este correo. Sin este código nadie puede usar tu correo en Joby.`,
    };
}

export function avisoCorreoAnterior(nombreComercial: string, fecha: Date, porEscuela: boolean) {
    return {
        asunto: "Cambió el correo de tu cuenta - Joby",
        titulo: "Cambió el correo de acceso",
        mensaje: `${porEscuela ? "La escuela cambió" : "Se cambió"} el correo de acceso de la cuenta de «${nombreComercial}» en Joby el ${formatearInstante(fecha, "fechaHora")} (hora de Chetumal). Desde ahora, este correo ya no entra a la cuenta ni recibe sus avisos.\n\nSi no reconoces este cambio, comunícate con Vinculación de la UT Chetumal.`,
    };
}

export function correoCrearContrasena(nombre: string, nombreComercial: string, porEscuela: boolean) {
    const origen = porEscuela
        ? `La UT Chetumal registró este correo como el acceso de la cuenta de la empresa «${nombreComercial}» en Joby.`
        : `Confirmaste este correo como el acceso de la cuenta de la empresa «${nombreComercial}» en Joby.`;
    return {
        subject: "Crea tu contraseña de Joby",
        title: "Ya puedes entrar a la cuenta de tu empresa",
        message: `Hola ${nombre},\n\n${origen} Para entrar, crea tu contraseña con el botón de abajo.\n\nEl enlace sirve una sola vez y vence en ${VIGENCIA_ENLACE_MINUTOS} minutos. Si venció, pide otro en «¿Olvidaste tu contraseña?», en la pantalla para iniciar sesión.`,
    };
}

// --- Código ---

function huellaCodigo(codigo: string): string {
    return huella("cambio-correo:codigo", codigo);
}

function mismaHuella(a: string, b: string): boolean {
    const x = Buffer.from(a, "hex");
    const y = Buffer.from(b, "hex");
    return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

function claveIntentosContrasena(usuarioId: number): string {
    return `cambio-correo:${usuarioId}`;
}

export type ResultadoSolicitud =
    | { ok: true; correoNuevo: string }
    | { ok: false; error: string; tiempoRestante?: number };

/**
 * Genera y envía un código nuevo con la escalera de reenvíos del registro. La actualización solo pasa si nadie
 * envió otro mientras tanto (doble clic, otra pestaña), así la espera vale también en paralelo.
 */
async function enviarCodigo(
    usuarioId: number,
    nombreComercial: string,
    correoNuevo: string,
    pendiente: Pick<CambioCorreoPendiente, "reenvios" | "ultimoEnvioAt"> | null,
    ahora: Date,
): Promise<ResultadoSolicitud> {
    if (pendiente) {
        const segundos = segundosParaReenviar({ intentos_reenvio: pendiente.reenvios, ultimo_reenvio_at: pendiente.ultimoEnvioAt }, ahora);
        if (segundos > 0) {
            return {
                ok: false, tiempoRestante: segundos,
                error: reenviosAgotados(pendiente.reenvios)
                    ? `Ya pediste varios códigos seguidos. Podrás pedir otro en ${describirEspera(segundos)}.`
                    : `Debes esperar ${describirEspera(segundos)} antes de pedir otro código.`,
            };
        }
    }

    const codigo = randomInt(100_000, 1_000_000).toString();
    const datos = {
        correoNuevo,
        codigoHash: huellaCodigo(codigo),
        expiraAt: new Date(ahora.getTime() + MINUTOS_CODIGO * 60_000),
        intentosFallidos: 0,
        ultimoEnvioAt: ahora,
    };
    const yaEnviado: ResultadoSolicitud = { ok: false, error: "Ya te enviamos un código. Revisa tu correo." };
    if (pendiente) {
        const { count } = await prisma.cambioCorreoPendiente.updateMany({
            where: { usuarioId, reenvios: pendiente.reenvios, ultimoEnvioAt: pendiente.ultimoEnvioAt },
            // DEC-078: pasadas las 24 horas, este código abre una escalera nueva que empieza en 1 minuto
            data: { ...datos, reenvios: reenviosAgotados(pendiente.reenvios) ? 0 : { increment: 1 } },
        });
        if (count !== 1) return yaEnviado;
    } else {
        try {
            await prisma.cambioCorreoPendiente.create({ data: { usuarioId, ...datos, reenvios: 0 } });
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return yaEnviado;
            throw error;
        }
    }

    const envio = await sendEmail({ to: correoNuevo, ...correoCodigoCambio(nombreComercial, codigo), type: "INFO" });
    if (!envio.success) {
        console.error("No se pudo enviar el código del cambio de correo:", envio.error);
        return { ok: false, error: "No se pudo enviar el correo. Intenta de nuevo en unos minutos." };
    }
    return { ok: true, correoNuevo };
}

async function leerCuentaEmpresa(usuarioId: number) {
    const usuario = await prisma.user.findUnique({
        where: { id: usuarioId },
        select: {
            id: true, correo: true, password_hash: true, rol: true, estadoCuenta: true,
            empresa: { select: { nombre_comercial: true, estatus_verificacion: true } }, cambioCorreoPendiente: true,
        },
    });
    if (!usuario || usuario.rol !== RolUsuario.EMPRESA || usuario.estadoCuenta !== EstadoCuenta.ACTIVA || !usuario.empresa) return null;
    return { ...usuario, empresa: usuario.empresa };
}

/** Paso 1: la empresa escribe el correo nuevo y su contraseña; el código va al correo nuevo. */
export async function solicitarCambioCorreo(usuarioId: number, entrada: unknown, ahora = new Date()): Promise<ResultadoSolicitud> {
    const datos = solicitudSchema.safeParse(entrada);
    if (!datos.success) return { ok: false, error: primerError(datos.error) };
    const { correoNuevo, password } = datos.data;

    const usuario = await leerCuentaEmpresa(usuarioId);
    if (!usuario) return { ok: false, error: AVISO_SIN_PERMISO_CUENTA };
    if (usuario.empresa.estatus_verificacion === "PENDIENTE") return { ok: false, error: AVISO_CORREO_EN_REVISION };
    if (correoNuevo === usuario.correo) return { ok: false, error: AVISO_MISMO_CORREO };

    const errorContrasena = await revisarContrasenaConLimite(
        claveIntentosContrasena(usuario.id), usuario.password_hash, password, AVISO_CONTRASENA_INCORRECTA, ahora,
    );
    if (errorContrasena) return { ok: false, error: errorContrasena };

    // Solo con la contraseña correcta se dice si el correo ya existe
    if (await prisma.user.findUnique({ where: { correo: correoNuevo }, select: { id: true } })) {
        return { ok: false, error: AVISO_CORREO_EN_USO };
    }
    return enviarCodigo(usuario.id, usuario.empresa.nombre_comercial, correoNuevo, usuario.cambioCorreoPendiente, ahora);
}

/** Otro código para el mismo correo nuevo, sin volver a pedir la contraseña. */
export async function reenviarCodigoCambio(usuarioId: number, ahora = new Date()): Promise<ResultadoSolicitud> {
    const usuario = await leerCuentaEmpresa(usuarioId);
    if (!usuario) return { ok: false, error: AVISO_SIN_PERMISO_CUENTA };
    if (usuario.empresa.estatus_verificacion === "PENDIENTE") return { ok: false, error: AVISO_CORREO_EN_REVISION };
    const pendiente = usuario.cambioCorreoPendiente;
    if (!pendiente || pendiente.codigoHash === SIN_CODIGO) return { ok: false, error: AVISO_SIN_CAMBIO_PENDIENTE };
    if (await prisma.user.findUnique({ where: { correo: pendiente.correoNuevo }, select: { id: true } })) {
        return { ok: false, error: AVISO_CORREO_EN_USO };
    }
    return enviarCodigo(usuario.id, usuario.empresa.nombre_comercial, pendiente.correoNuevo, pendiente, ahora);
}

/** Cancela el cambio en curso. Conserva la escalera: cancelar no da códigos extra. */
export async function cancelarCambioCorreo(usuarioId: number, ahora = new Date()): Promise<void> {
    await prisma.cambioCorreoPendiente.updateMany({
        where: { usuarioId, codigoHash: { not: SIN_CODIGO } },
        data: { codigoHash: SIN_CODIGO, expiraAt: ahora },
    });
}

export type CambioEnCurso = { correoNuevo: string; expiraAt: Date; vencido: boolean; agotado: boolean };

/** El cambio que la empresa pidió y aún no confirma o cancela, para su página «Cuenta». */
export async function cambioCorreoEnCurso(usuarioId: number, ahora = new Date()): Promise<CambioEnCurso | null> {
    const pendiente = await prisma.cambioCorreoPendiente.findUnique({ where: { usuarioId } });
    if (!pendiente || pendiente.codigoHash === SIN_CODIGO) return null;
    if (ahora.getTime() - pendiente.ultimoEnvioAt.getTime() >= HORAS_CAMBIO_CORREO_VENCIDO * 3_600_000) return null;
    return {
        correoNuevo: pendiente.correoNuevo,
        expiraAt: pendiente.expiraAt,
        vencido: pendiente.expiraAt <= ahora,
        agotado: pendiente.intentosFallidos >= MAX_INTENTOS_CODIGO,
    };
}

type ActorCambio =
    | { tipo: typeof ACTOR_EMPRESA }
    | { tipo: typeof ACTOR_ADMIN; adminId: number; motivo: string };

/** Una contraseña al azar que nadie conoce: la anterior deja de servir y la nueva se crea con el enlace. */
function contrasenaInutilizable(): Promise<string> {
    return bcrypt.hash(generateSecureToken(), 10);
}

function contactoDe(empresa: Pick<Empresa, "nombre" | "apellidoPaterno" | "apellidoMaterno" | "cargo_contacto">) {
    return {
        nombre: empresa.nombre, apellidoPaterno: empresa.apellidoPaterno,
        apellidoMaterno: empresa.apellidoMaterno, cargo: empresa.cargo_contacto,
    };
}

/**
 * Aplica el cambio con la cuenta y la Empresa ya bloqueadas (en ese orden, como la desactivación). Lo usan la
 * empresa y el admin.
 */
export async function aplicarCambioCorreo(tx: Prisma.TransactionClient, cambio: {
    usuario: { id: number; correo: string; sesionVersion: number };
    empresa: Empresa;
    correoNuevo: string;
    contacto: ContactoResponsable;
    actor: ActorCambio;
    /** Calculada fuera de la transacción: bcrypt tarda y no debe alargar los bloqueos. */
    passwordHash: string;
    ahora: Date;
}): Promise<{ sesionVersion: number; registroId: number }> {
    const { usuario, empresa, correoNuevo, actor, ahora } = cambio;
    const sesionVersion = usuario.sesionVersion + 1;
    const contacto = {
        nombre: toTitleCase(cambio.contacto.nombre),
        apellidoPaterno: toTitleCase(cambio.contacto.apellidoPaterno),
        apellidoMaterno: cambio.contacto.apellidoMaterno ? toTitleCase(cambio.contacto.apellidoMaterno) : null,
        cargo: toTitleCase(cambio.contacto.cargo),
    };

    try {
        // RN-CTA-17: subir la versión cierra las sesiones abiertas, en la web y en la app
        await tx.user.update({
            where: { id: usuario.id },
            data: {
                correo: correoNuevo, sesionVersion, password_hash: cambio.passwordHash,
            },
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new ErrorProcesoSeleccion(AVISO_CORREO_EN_USO);
        }
        throw error;
    }
    await tx.empresa.update({
        where: { id: empresa.id },
        data: {
            nombre: contacto.nombre, apellidoPaterno: contacto.apellidoPaterno, apellidoMaterno: contacto.apellidoMaterno,
            cargo_contacto: contacto.cargo, contactoAutorizado: true, contactoAutorizadoAt: ahora,
        },
    });
    // Los avisos que aún no salen son de la empresa, no de la persona anterior: pasan al correo nuevo
    await tx.outboxEvento.updateMany({
        where: { destinatarioEmail: usuario.correo, estado: "PENDIENTE" },
        data: { destinatarioEmail: correoNuevo },
    });
    await tx.passwordResetToken.deleteMany({ where: { email: usuario.correo } });
    await tx.cambioCorreoPendiente.deleteMany({ where: { usuarioId: usuario.id } });

    const registro = await registrarEnBitacora(tx, {
        actor: actor.tipo === ACTOR_ADMIN ? { tipo: ACTOR_ADMIN, adminId: actor.adminId } : { tipo: ACTOR_EMPRESA },
        accion: ACCION_CORREO_CAMBIADO,
        objetivoTipo: OBJETIVO_EMPRESA,
        objetivoId: empresa.id,
        motivo: actor.tipo === ACTOR_ADMIN ? actor.motivo : null,
        antes: { correo: usuario.correo, contacto: contactoDe(empresa) },
        despues: { correo: correoNuevo, contacto },
    });
    const aviso = avisoCorreoAnterior(empresa.nombre_comercial, ahora, actor.tipo === ACTOR_ADMIN);
    await tx.outboxEvento.create({
        data: {
            ...aviso, tipo: "CORREO_CAMBIADO", postulacionId: null, destinatarioEmail: usuario.correo, tipoColor: "WARNING",
            claveDeduplicacion: `correo-cambiado:${registro.id}`, notBefore: ahora, estado: "PENDIENTE",
        },
    });
    enviarCorreosAlMomento();
    return { sesionVersion, registroId: registro.id };
}

export type ResultadoConfirmacion =
    | { ok: true; correoNuevo: string; enlaceEnviado: boolean }
    | { ok: false; error: string; vencido?: boolean; agotado?: boolean; incorrecto?: boolean };

/** Paso 2: el código, los datos de la persona responsable y su declaración. */
export async function confirmarCambioCorreo(usuarioId: number, entrada: unknown, ahora = new Date()): Promise<ResultadoConfirmacion> {
    const datos = confirmacionSchema.safeParse(entrada);
    if (!datos.success) return { ok: false, error: primerError(datos.error) };
    const { codigo, nombre, apellidoPaterno, apellidoMaterno, cargo } = datos.data;
    const contacto = { nombre, apellidoPaterno, apellidoMaterno, cargo };

    // RN-CTA-04: cada intento se cuenta antes de comparar; ni en paralelo pasan más de 5
    const { count } = await prisma.cambioCorreoPendiente.updateMany({
        where: { usuarioId, codigoHash: { not: SIN_CODIGO }, intentosFallidos: { lt: MAX_INTENTOS_CODIGO }, expiraAt: { gt: ahora } },
        data: { intentosFallidos: { increment: 1 } },
    });
    const pendiente = await prisma.cambioCorreoPendiente.findUnique({ where: { usuarioId } });
    if (!pendiente || pendiente.codigoHash === SIN_CODIGO) return { ok: false, error: AVISO_SIN_CAMBIO_PENDIENTE };
    if (count === 0) {
        return pendiente.expiraAt <= ahora
            ? { ok: false, vencido: true, error: CODIGO_VENCIDO }
            : { ok: false, agotado: true, error: CODIGO_AGOTADO };
    }
    if (!mismaHuella(pendiente.codigoHash, huellaCodigo(codigo))) {
        const quedan = MAX_INTENTOS_CODIGO - pendiente.intentosFallidos;
        return quedan > 0
            ? { ok: false, incorrecto: true, error: `El código no es correcto. Te quedan ${quedan} intento${quedan === 1 ? "" : "s"}.` }
            : { ok: false, agotado: true, error: CODIGO_AGOTADO };
    }

    const passwordHash = await contrasenaInutilizable();
    try {
        const resultado = await ejecutarTransaccionSeleccion(async (tx) => {
            await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${usuarioId} FOR UPDATE`;
            const usuario = await tx.user.findUnique({
                where: { id: usuarioId },
                select: { id: true, correo: true, rol: true, estadoCuenta: true, sesionVersion: true, empresa: { select: { id: true } } },
            });
            if (!usuario || usuario.rol !== RolUsuario.EMPRESA || usuario.estadoCuenta !== EstadoCuenta.ACTIVA || !usuario.empresa) {
                throw new ErrorProcesoSeleccion(AVISO_SIN_PERMISO_CUENTA);
            }
            await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${usuario.empresa.id} FOR UPDATE`;
            const empresa = await tx.empresa.findUniqueOrThrow({ where: { id: usuario.empresa.id } });
            // RN-EMP-13: pudo enviar su solicitud entre que pidió el código y lo confirma
            if (empresa.estatus_verificacion === "PENDIENTE") throw new ErrorProcesoSeleccion(AVISO_CORREO_EN_REVISION);
            await tx.$queryRaw`SELECT "usuarioId" FROM "CambioCorreoPendiente" WHERE "usuarioId" = ${usuarioId} FOR UPDATE`;
            const vigente = await tx.cambioCorreoPendiente.findUnique({ where: { usuarioId } });
            // Otro código, una cancelación o una confirmación en paralelo ganaron
            if (!vigente || vigente.codigoHash !== pendiente.codigoHash || vigente.expiraAt <= ahora) {
                throw new ErrorProcesoSeleccion(AVISO_CODIGO_USADO);
            }
            if (vigente.correoNuevo === usuario.correo) throw new ErrorProcesoSeleccion(AVISO_MISMO_CORREO);
            await aplicarCambioCorreo(tx, {
                usuario, empresa, correoNuevo: vigente.correoNuevo, contacto, actor: { tipo: ACTOR_EMPRESA }, passwordHash, ahora,
            });
            return { correoNuevo: vigente.correoNuevo, nombreComercial: empresa.nombre_comercial };
        });
        const enlaceEnviado = await enviarEnlaceCrearContrasena(resultado.correoNuevo, toTitleCase(contacto.nombre), resultado.nombreComercial, false);
        return { ok: true, correoNuevo: resultado.correoNuevo, enlaceEnviado };
    } catch (error) {
        if (error instanceof ErrorProcesoSeleccion) return { ok: false, error: error.message };
        throw error;
    }
}

/**
 * El enlace para crear la contraseña, al momento y fuera de la cola: lleva un secreto. Reutiliza el enlace de
 * recuperación (un solo uso, 15 minutos, RN-CTA-14). Devuelve si salió.
 */
export async function enviarEnlaceCrearContrasena(correo: string, nombre: string, nombreComercial: string, porEscuela: boolean): Promise<boolean> {
    try {
        const token = generateSecureToken();
        const datos = { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + VIGENCIA_ENLACE_MINUTOS * 60_000) };
        await prisma.passwordResetToken.upsert({
            where: { email: correo },
            update: { ...datos, createdAt: new Date() },
            create: { email: correo, ...datos },
        });
        const envio = await sendEmail({
            to: correo,
            ...correoCrearContrasena(nombre, nombreComercial, porEscuela),
            buttonText: "Crear mi contraseña",
            buttonUrl: `${urlDeLaApp()}/recuperar-contrasena/confirmar?token=${token}`,
            type: "INFO",
        });
        if (!envio.success) console.error("No se pudo enviar el enlace para crear la contraseña:", envio.error);
        return Boolean(envio.success);
    } catch (error) {
        console.error("No se pudo preparar el enlace para crear la contraseña:", error);
        return false;
    }
}

/** DEC-045: el admin cambia el correo de una empresa que perdió el acceso. */
export async function cambiarCorreoPorAdmin(adminUsuarioId: number, empresaId: number, entrada: unknown, ahora = new Date()) {
    const datos = cambioAdminSchema.safeParse(entrada);
    if (!datos.success) throw new ErrorProcesoSeleccion(primerError(datos.error));
    const { correoNuevo, motivo, nombre, apellidoPaterno, apellidoMaterno, cargo } = datos.data;
    const contacto = { nombre, apellidoPaterno, apellidoMaterno, cargo };
    // La contraseña anterior deja de servir; la nueva la crea la persona con el enlace
    const passwordHash = await contrasenaInutilizable();

    const { nombreComercial } = await ejecutarTransaccionSeleccion(async (tx) => {
        const admin = await bloquearCuentaActor(tx, { usuarioId: adminUsuarioId, rol: RolUsuario.ADMIN, exigirVerificado: false });
        if (!admin.admin || !puedeAcceder({ rol: admin.rol, esSuperAdmin: admin.admin.esSuperAdmin }, "admin.empresas.correo.cambiar")) {
            throw new ErrorProcesoSeleccion("No tienes permisos para esta acción administrativa.");
        }
        const ruta = await tx.empresa.findUnique({ where: { id: empresaId }, select: { usuarioId: true } });
        if (!ruta) throw new ErrorProcesoSeleccion("Empresa no encontrada.");
        // La cuenta de la empresa antes que su Empresa, como la desactivación y la baja
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ruta.usuarioId} FOR UPDATE`;
        const usuario = await tx.user.findUnique({
            where: { id: ruta.usuarioId },
            select: { id: true, correo: true, rol: true, estadoCuenta: true, sesionVersion: true },
        });
        if (!usuario || usuario.rol !== RolUsuario.EMPRESA || usuario.estadoCuenta !== EstadoCuenta.ACTIVA) {
            throw new ErrorProcesoSeleccion(AVISO_CUENTA_NO_ACTIVA);
        }
        if (usuario.correo === correoNuevo) throw new ErrorProcesoSeleccion(AVISO_MISMO_CORREO);
        if (await tx.user.findUnique({ where: { correo: correoNuevo }, select: { id: true } })) {
            throw new ErrorProcesoSeleccion(AVISO_CORREO_EN_USO);
        }
        await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${empresaId} FOR UPDATE`;
        const empresa = await tx.empresa.findUniqueOrThrow({ where: { id: empresaId } });
        await aplicarCambioCorreo(tx, {
            usuario, empresa, correoNuevo, contacto,
            actor: { tipo: ACTOR_ADMIN, adminId: admin.admin.id, motivo }, passwordHash, ahora,
        });
        return { nombreComercial: empresa.nombre_comercial };
    });

    const enlaceEnviado = await enviarEnlaceCrearContrasena(correoNuevo, toTitleCase(contacto.nombre), nombreComercial, true);
    return { correoNuevo, enlaceEnviado };
}
