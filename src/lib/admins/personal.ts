import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { EstadoCuenta, Prisma, RolUsuario } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { generateSecureToken, hashToken } from "@/lib/utils/crypto";
import { urlDeLaApp } from "@/lib/urlApp";
import { toTitleCase } from "@/lib/toTitleCase";
import { normalizarCorreo } from "@/lib/registro/esquemas";
import { puedeAcceder, type AccionAdministrativa } from "@/lib/permisosAdmin";
import { ErrorProcesoSeleccion, bloquearCuentaActor, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import {
    ACCION_ADMIN_CREADO, ACCION_ADMIN_DESACTIVADO, ACCION_ADMIN_REACTIVADO, ACTOR_ADMIN, OBJETIVO_ADMIN, nombreDeAdmin,
    registrarEnBitacora,
} from "@/lib/cuentas/bitacora";

// RN-ADM-02 (DEC-048): el superadmin crea, desactiva y reactiva a los admins desde «Personal y Config».
// - Un admin nuevo nace PENDIENTE, con una contraseña al azar que nadie conoce. Entra cuando crea la suya con el
//   enlace del correo, que también verifica su correo (`restablecerContrasena`).
// - Desactivarlo le quita el acceso y corta sus sesiones; lo que hizo se conserva en la bitácora.
// - No se puede desactivar al último superadmin activo ni a uno mismo.

export const DOMINIO_ADMIN = "@utchetumal.edu.mx";
/** PM, 2026-11-22: el enlace para crear la contraseña dura 24 horas y sirve una vez; el superadmin lo puede reenviar. */
export const VIGENCIA_ENLACE_ADMIN_HORAS = 24;
export const MAX_CARACTERES_MOTIVO_ADMIN = 500;
const MAX_CARACTERES_NOMBRE = 80;

export const AVISO_CORREO_ADMIN_EN_USO = "Ese correo ya tiene una cuenta en Joby.";

const nombre = (vacio: string) => z.string().trim().min(1, vacio).max(MAX_CARACTERES_NOMBRE, `Máximo ${MAX_CARACTERES_NOMBRE} caracteres.`);

export const altaAdminSchema = z.object({
    correo: z.string().transform(normalizarCorreo)
        .pipe(z.string().email("Escribe un correo válido.")
            .refine((correo) => correo.endsWith(DOMINIO_ADMIN), `Usa un correo institucional (${DOMINIO_ADMIN}).`)),
    nombre: nombre("Escribe el nombre."),
    apellidoPaterno: nombre("Escribe el apellido paterno."),
    apellidoMaterno: z.string().trim().max(MAX_CARACTERES_NOMBRE, `Máximo ${MAX_CARACTERES_NOMBRE} caracteres.`).optional()
        .transform((valor) => valor || null),
    esSuperAdmin: z.boolean(),
}).strict();

export type AltaAdmin = z.input<typeof altaAdminSchema>;

function primerError(error: z.ZodError): string {
    return error.issues[0]?.message ?? "Revisa los datos del admin.";
}

function validarMotivo(motivo: unknown): string {
    const limpio = typeof motivo === "string" ? motivo.trim() : "";
    if (!limpio) throw new ErrorProcesoSeleccion("Escribe el motivo.");
    if (limpio.length > MAX_CARACTERES_MOTIVO_ADMIN) {
        throw new ErrorProcesoSeleccion(`El motivo no puede pasar de ${MAX_CARACTERES_MOTIVO_ADMIN} caracteres.`);
    }
    return limpio;
}

/**
 * Bloquea primero a los superadmins y después la cuenta de quien actúa. Con ese orden, dos superadmins que se
 * desactivan uno al otro al mismo tiempo se forman: el segundo ya ve al primero desactivado.
 */
async function bloquearSuperAdmin(tx: Prisma.TransactionClient, usuarioId: number, accion: AccionAdministrativa) {
    await tx.$queryRaw`SELECT id FROM "Admin" WHERE "esSuperAdmin" = true ORDER BY id FOR UPDATE`;
    const usuario = await bloquearCuentaActor(tx, { usuarioId, rol: RolUsuario.ADMIN, exigirVerificado: false });
    if (!usuario.admin || !puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, accion)) {
        throw new ErrorProcesoSeleccion("Solo el superadmin administra al personal.");
    }
    return { usuarioId: usuario.id, adminId: usuario.admin.id };
}

/** El correo con el enlace para crear la contraseña. Texto provisional (fila 22 de «Detalles por definir»). */
export function correoEnlaceAdmin(nombreAdmin: string, esSuperAdmin: boolean) {
    return {
        subject: "Tu acceso al panel de Joby",
        title: "Crea tu contraseña de administrador",
        message: `Hola ${nombreAdmin},\n\nLa UT Chetumal te dio acceso al panel de administración de Joby${esSuperAdmin ? " como superadmin" : ""}. Para entrar, crea tu contraseña con el botón de abajo.\n\nEl enlace sirve una sola vez y vence en ${VIGENCIA_ENLACE_ADMIN_HORAS} horas. Si venció, pide que te lo reenvíen o usa «¿Olvidaste tu contraseña?» en el acceso de administradores.`,
    };
}

/**
 * El enlace va al momento y fuera de la cola, como en KAN-38: lleva un secreto. Reutiliza el enlace de recuperación
 * (`PasswordResetToken`, un solo uso), con su propia vigencia. Devuelve si salió.
 */
async function enviarEnlaceAdmin(correo: string, nombreAdmin: string, esSuperAdmin: boolean, ahora = new Date()): Promise<boolean> {
    try {
        const token = generateSecureToken();
        const datos = {
            tokenHash: hashToken(token),
            expiresAt: new Date(ahora.getTime() + VIGENCIA_ENLACE_ADMIN_HORAS * 60 * 60_000),
            createdAt: ahora,
        };
        await prisma.passwordResetToken.upsert({ where: { email: correo }, update: datos, create: { email: correo, ...datos } });
        const envio = await sendEmail({
            to: correo,
            ...correoEnlaceAdmin(nombreAdmin, esSuperAdmin),
            buttonText: "Crear mi contraseña",
            buttonUrl: `${urlDeLaApp()}/recuperar-contrasena/confirmar?token=${token}`,
            type: "INFO",
        });
        if (!envio.success) console.error("No se pudo enviar el enlace al admin nuevo:", envio.error);
        return Boolean(envio.success);
    } catch (error) {
        console.error("No se pudo preparar el enlace al admin nuevo:", error);
        return false;
    }
}

export type ResultadoAltaAdmin = { correo: string; enlaceEnviado: boolean };

/** RN-ADM-02: crea al admin y le manda el enlace para crear su contraseña. No hay contraseña por defecto. */
export async function crearAdmin(superUsuarioId: number, entrada: unknown): Promise<ResultadoAltaAdmin> {
    const datos = altaAdminSchema.safeParse(entrada);
    if (!datos.success) throw new ErrorProcesoSeleccion(primerError(datos.error));
    const { correo, esSuperAdmin } = datos.data;
    const nombres = {
        nombre: toTitleCase(datos.data.nombre),
        apellidoPaterno: toTitleCase(datos.data.apellidoPaterno),
        apellidoMaterno: datos.data.apellidoMaterno ? toTitleCase(datos.data.apellidoMaterno) : null,
    };
    // Una contraseña que nadie conoce: la cuenta no entra hasta que la persona crea la suya
    const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 10);

    try {
        await ejecutarTransaccionSeleccion(async (tx) => {
            const actor = await bloquearSuperAdmin(tx, superUsuarioId, "admin.configuracion.admin.crear");
            if (await tx.user.findUnique({ where: { correo }, select: { id: true } })) {
                throw new ErrorProcesoSeleccion(AVISO_CORREO_ADMIN_EN_USO);
            }
            const usuario = await tx.user.create({
                data: {
                    correo, password_hash: passwordHash, rol: RolUsuario.ADMIN, estadoCuenta: EstadoCuenta.PENDIENTE,
                    admin: { create: { ...nombres, esSuperAdmin } },
                },
                select: { admin: { select: { id: true } } },
            });
            if (!usuario.admin) throw new ErrorProcesoSeleccion("No se pudo crear al admin.");
            await registrarEnBitacora(tx, {
                actor: { tipo: ACTOR_ADMIN, adminId: actor.adminId }, accion: ACCION_ADMIN_CREADO,
                objetivoTipo: OBJETIVO_ADMIN, objetivoId: usuario.admin.id,
                despues: { esSuperAdmin, estadoCuenta: EstadoCuenta.PENDIENTE },
            });
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new ErrorProcesoSeleccion(AVISO_CORREO_ADMIN_EN_USO);
        }
        throw error;
    }
    const enlaceEnviado = await enviarEnlaceAdmin(correo, nombres.nombre, esSuperAdmin);
    return { correo, enlaceEnviado };
}

/** Un admin que todavía no crea su contraseña: pendiente y sin `verifiedAt`. */
function sigueSinContrasena(usuario: { estadoCuenta: EstadoCuenta; verifiedAt: Date | null }) {
    return usuario.estadoCuenta === EstadoCuenta.PENDIENTE && usuario.verifiedAt === null;
}

/**
 * Reenvía el enlace a un admin que todavía no crea su contraseña. El enlace anterior deja de servir. Sin espera entre
 * envíos: lo pide el superadmin, y si el correo anterior falló, debe poder mandarlo de nuevo al momento.
 */
export async function reenviarEnlaceAdmin(superUsuarioId: number, adminId: number, ahora = new Date()): Promise<ResultadoAltaAdmin> {
    const objetivo = await ejecutarTransaccionSeleccion(async (tx) => {
        await bloquearSuperAdmin(tx, superUsuarioId, "admin.configuracion.admin.crear");
        const admin = await tx.admin.findUnique({
            where: { id: adminId },
            select: { nombre: true, esSuperAdmin: true, usuario: { select: { correo: true, estadoCuenta: true, verifiedAt: true } } },
        });
        if (!admin) throw new ErrorProcesoSeleccion("No encontramos a ese admin.");
        if (!sigueSinContrasena(admin.usuario)) throw new ErrorProcesoSeleccion("Este admin ya creó su contraseña o está desactivado.");
        return admin;
    });
    const enlaceEnviado = await enviarEnlaceAdmin(objetivo.usuario.correo, objetivo.nombre, objetivo.esSuperAdmin, ahora);
    return { correo: objetivo.usuario.correo, enlaceEnviado };
}

/** RN-ADM-02: le quita el acceso y corta sus sesiones. Lo que hizo se conserva. */
export async function desactivarAdmin(superUsuarioId: number, adminId: number, motivo: unknown): Promise<void> {
    const motivoLimpio = validarMotivo(motivo);
    await ejecutarTransaccionSeleccion(async (tx) => {
        const actor = await bloquearSuperAdmin(tx, superUsuarioId, "admin.configuracion.admin.editar");
        const objetivo = await tx.admin.findUnique({
            where: { id: adminId },
            select: { id: true, esSuperAdmin: true, usuario: { select: { id: true, correo: true, estadoCuenta: true, updatedAt: true } } },
        });
        if (!objetivo) throw new ErrorProcesoSeleccion("No encontramos a ese admin.");
        if (objetivo.usuario.id === actor.usuarioId) throw new ErrorProcesoSeleccion("No puedes desactivar tu propia cuenta.");
        if (objetivo.usuario.estadoCuenta === EstadoCuenta.DESACTIVADA) throw new ErrorProcesoSeleccion("Este admin ya está desactivado.");
        if (objetivo.esSuperAdmin) {
            const otrosActivos = await tx.admin.count({
                where: { esSuperAdmin: true, id: { not: objetivo.id }, usuario: { estadoCuenta: EstadoCuenta.ACTIVA } },
            });
            if (otrosActivos === 0) throw new ErrorProcesoSeleccion("No puedes desactivar al último superadmin activo.");
        }
        const cambio = await tx.user.updateMany({
            where: { id: objetivo.usuario.id, estadoCuenta: objetivo.usuario.estadoCuenta, updatedAt: objetivo.usuario.updatedAt },
            data: {
                estadoCuenta: EstadoCuenta.DESACTIVADA, estadoCuentaAt: new Date(), estadoCuentaMotivo: motivoLimpio,
                estadoCuentaPorId: actor.usuarioId,
                // RN-CTA-10: corta sus sesiones al instante
                sesionVersion: { increment: 1 },
            },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La cuenta cambió. Recarga la página e intenta de nuevo.");
        // Un enlace para crear la contraseña que no usó ya no sirve
        await tx.passwordResetToken.deleteMany({ where: { email: objetivo.usuario.correo } });
        // RN-NOT-05 (PM, 2026-11-22): los correos que aún esperaban salir hacia este admin (p. ej. una solicitud de
        // empresa) ya no se mandan, como en la desactivación de cuentas (revisión de KAN-43)
        await tx.outboxEvento.updateMany({
            where: { destinatarioEmail: objetivo.usuario.correo, estado: { in: ["PENDIENTE", "ERROR"] } },
            data: { estado: "OMITIDO" },
        });
        await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_ADMIN, adminId: actor.adminId }, accion: ACCION_ADMIN_DESACTIVADO,
            objetivoTipo: OBJETIVO_ADMIN, objetivoId: objetivo.id, motivo: motivoLimpio,
            antes: { estadoCuenta: objetivo.usuario.estadoCuenta }, despues: { estadoCuenta: EstadoCuenta.DESACTIVADA },
        });
    });
}

/**
 * Propuesta del implementador (KAN-47): le devuelve el acceso a un admin desactivado. Si ya había creado su
 * contraseña, vuelve a entrar con ella; si no, queda pendiente y se le reenvía el enlace.
 */
export async function reactivarAdmin(superUsuarioId: number, adminId: number, motivo: unknown): Promise<{ enlaceEnviado: boolean | null }> {
    const motivoLimpio = validarMotivo(motivo);
    const resultado = await ejecutarTransaccionSeleccion(async (tx) => {
        const actor = await bloquearSuperAdmin(tx, superUsuarioId, "admin.configuracion.admin.editar");
        const objetivo = await tx.admin.findUnique({
            where: { id: adminId },
            select: {
                id: true, nombre: true, esSuperAdmin: true,
                usuario: { select: { id: true, correo: true, estadoCuenta: true, verifiedAt: true, updatedAt: true } },
            },
        });
        if (!objetivo) throw new ErrorProcesoSeleccion("No encontramos a ese admin.");
        if (objetivo.usuario.estadoCuenta !== EstadoCuenta.DESACTIVADA) throw new ErrorProcesoSeleccion("Este admin no está desactivado.");
        const estado = objetivo.usuario.verifiedAt ? EstadoCuenta.ACTIVA : EstadoCuenta.PENDIENTE;
        const cambio = await tx.user.updateMany({
            where: { id: objetivo.usuario.id, estadoCuenta: EstadoCuenta.DESACTIVADA, updatedAt: objetivo.usuario.updatedAt },
            data: { estadoCuenta: estado, estadoCuentaAt: new Date(), estadoCuentaMotivo: motivoLimpio, estadoCuentaPorId: actor.usuarioId },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La cuenta cambió. Recarga la página e intenta de nuevo.");
        await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_ADMIN, adminId: actor.adminId }, accion: ACCION_ADMIN_REACTIVADO,
            objetivoTipo: OBJETIVO_ADMIN, objetivoId: objetivo.id, motivo: motivoLimpio,
            antes: { estadoCuenta: EstadoCuenta.DESACTIVADA }, despues: { estadoCuenta: estado },
        });
        return { ...objetivo, estado };
    });
    if (resultado.estado !== EstadoCuenta.PENDIENTE) return { enlaceEnviado: null };
    return { enlaceEnviado: await enviarEnlaceAdmin(resultado.usuario.correo, resultado.nombre, resultado.esSuperAdmin) };
}

export type EstadoAdmin = "ACTIVO" | "SIN_CONTRASENA" | "DESACTIVADO";

export type AdminDeLaLista = {
    id: number;
    nombre: string;
    correo: string;
    esSuperAdmin: boolean;
    estado: EstadoAdmin;
    cambioAt: string | null;
    motivo: string | null;
    esUnoMismo: boolean;
};

/** La lista de «Personal y Config»: solo lo que la pantalla muestra (sin teléfonos). */
export async function listarAdmins(usuarioIdActual: number): Promise<AdminDeLaLista[]> {
    const admins = await prisma.admin.findMany({
        orderBy: [{ esSuperAdmin: "desc" }, { nombre: "asc" }, { id: "asc" }],
        select: {
            id: true, nombre: true, apellidoPaterno: true, esSuperAdmin: true, usuarioId: true,
            usuario: { select: { correo: true, estadoCuenta: true, verifiedAt: true, estadoCuentaAt: true, estadoCuentaMotivo: true } },
        },
    });
    return admins.map((admin) => {
        const estado: EstadoAdmin = admin.usuario.estadoCuenta === EstadoCuenta.DESACTIVADA ? "DESACTIVADO"
            : sigueSinContrasena(admin.usuario) ? "SIN_CONTRASENA" : "ACTIVO";
        return {
            id: admin.id,
            nombre: nombreDeAdmin(admin) ?? "Perfil incompleto",
            correo: admin.usuario.correo,
            esSuperAdmin: admin.esSuperAdmin,
            estado,
            cambioAt: admin.usuario.estadoCuentaMotivo ? admin.usuario.estadoCuentaAt.toISOString() : null,
            motivo: admin.usuario.estadoCuentaMotivo,
            esUnoMismo: admin.usuarioId === usuarioIdActual,
        };
    });
}
