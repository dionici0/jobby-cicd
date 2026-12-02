import { Prisma, RolUsuario } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ErrorProcesoSeleccion, bloquearCuentaActor } from "@/lib/postulaciones/transaccion";
import { MATRICULA_REGEX, MAX_CARACTERES_MOTIVO_MATRICULA, MENSAJE_MATRICULA_INVALIDA } from "@/lib/registro/esquemas";
import { ACTOR_ADMIN, OBJETIVO_ESTUDIANTE, quienEnBitacora, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

// RN-CTA-20 (DEC-013, DEC-045): solo la escuela corrige la matrícula, con un motivo, y queda en la
// bitácora quién la cambió, cuándo y por qué (RN-ADM-07, DEC-050).

export const ACCION_MATRICULA_CORREGIDA = "ESTUDIANTE_MATRICULA_CORREGIDA";
export { MAX_CARACTERES_MOTIVO_MATRICULA };
export const AVISO_MATRICULA_EN_USO = "Esa matrícula ya la usa otra cuenta.";

// Texto provisional, por confirmar con el PM (fila 10 de «Detalles por definir»). No muestra el motivo.
export function correoMatriculaCorregida(matricula: string) {
    return {
        subject: "Corregimos tu matrícula - Joby",
        title: "Tu matrícula se actualizó",
        message: `Hola,\n\nLa escuela corrigió la matrícula de tu cuenta de Joby. Tu matrícula ahora es ${matricula}.\n\nSi crees que es un error, comunícate con Vinculación de la UT Chetumal.`,
    };
}

export const AVISO_MATRICULA_DE_REGISTRO_PENDIENTE =
    "Esa matrícula la tiene un registro sin verificar. Se libera cuando venza su código o a los 7 días.";
export const AVISO_CUENTA_EN_BAJA =
    "La cuenta está dada de baja y se borrará al terminar su plazo: no se puede corregir su matrícula.";

export async function corregirMatricula(adminUsuarioId: number, estudianteId: number, matricula: string, motivo: string) {
    const nueva = matricula.trim();
    const motivoLimpio = motivo.trim();
    if (!MATRICULA_REGEX.test(nueva)) throw new ErrorProcesoSeleccion(MENSAJE_MATRICULA_INVALIDA);
    if (!motivoLimpio) throw new ErrorProcesoSeleccion("Escribe el motivo de la corrección.");
    if (motivoLimpio.length > MAX_CARACTERES_MOTIVO_MATRICULA) {
        throw new ErrorProcesoSeleccion(`El motivo no puede pasar de ${MAX_CARACTERES_MOTIVO_MATRICULA} caracteres.`);
    }

    try {
        await prisma.$transaction(async (tx) => {
            const admin = await bloquearCuentaActor(tx, { usuarioId: adminUsuarioId, rol: RolUsuario.ADMIN, exigirVerificado: false });
            if (!admin.admin) throw new ErrorProcesoSeleccion("No tienes permisos para esta acción administrativa.");
            // La cuenta del estudiante primero, como el borrado de cuentas: así no se cruza con una baja
            const [cuenta] = await tx.$queryRaw<{ estadoCuenta: string }[]>`
                SELECT u."estadoCuenta"::text AS "estadoCuenta" FROM "User" u
                JOIN "Estudiante" e ON e."usuarioId" = u.id WHERE e.id = ${estudianteId} FOR UPDATE OF u`;
            if (!cuenta) throw new ErrorProcesoSeleccion("El estudiante no existe.");
            if (cuenta.estadoCuenta === "BAJA_SOLICITADA") throw new ErrorProcesoSeleccion(AVISO_CUENTA_EN_BAJA);
            await tx.$queryRaw`SELECT id FROM "Estudiante" WHERE id = ${estudianteId} FOR UPDATE`;
            const estudiante = await tx.estudiante.findUniqueOrThrow({
                where: { id: estudianteId },
                select: { matricula: true, usuario: { select: { correo: true } } },
            });
            if (estudiante.matricula === nueva) throw new ErrorProcesoSeleccion("Es la misma matrícula que ya tiene.");
            const enUso = await tx.estudiante.findUnique({ where: { matricula: nueva }, select: { usuario: { select: { estadoCuenta: true } } } });
            if (enUso) {
                throw new ErrorProcesoSeleccion(enUso.usuario.estadoCuenta === "PENDIENTE" ? AVISO_MATRICULA_DE_REGISTRO_PENDIENTE : AVISO_MATRICULA_EN_USO);
            }

            await tx.estudiante.update({ where: { id: estudianteId }, data: { matricula: nueva } });
            const registro = await registrarEnBitacora(tx, {
                actor: { tipo: ACTOR_ADMIN, adminId: admin.admin.id }, accion: ACCION_MATRICULA_CORREGIDA,
                objetivoTipo: OBJETIVO_ESTUDIANTE, objetivoId: estudianteId, motivo: motivoLimpio,
                antes: { matricula: estudiante.matricula }, despues: { matricula: nueva },
            });
            // RN-NOT-03: los cambios de su cuenta le llegan por correo, desde la cola, como la desactivación
            const aviso = correoMatriculaCorregida(nueva);
            await tx.outboxEvento.create({ data: {
                tipo: "ESTADO_CUENTA", postulacionId: null, destinatarioEmail: estudiante.usuario.correo,
                asunto: aviso.subject, titulo: aviso.title, mensaje: aviso.message, tipoColor: "INFO",
                claveDeduplicacion: `matricula-corregida:${registro.id}`, notBefore: new Date(), estado: "PENDIENTE",
            } });
            enviarCorreosAlMomento();
        });
    } catch (error) {
        // Dos correcciones a la vez hacia la misma matrícula: la segunda choca con el índice único
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new ErrorProcesoSeleccion(AVISO_MATRICULA_EN_USO);
        }
        throw error;
    }
}

/** El historial de correcciones de la matrícula de un estudiante, para su ficha en el panel. */
export async function historialMatricula(estudianteId: number) {
    const registros = await prisma.bitacoraAdmin.findMany({
        where: { objetivoTipo: OBJETIVO_ESTUDIANTE, objetivoId: estudianteId, accion: ACCION_MATRICULA_CORREGIDA },
        orderBy: { createdAt: "desc" },
        select: {
            id: true, createdAt: true, motivo: true, antes: true, despues: true, actorTipo: true, actorNombre: true,
            admin: { select: { nombre: true, apellidoPaterno: true } },
        },
    });
    const matriculaDe = (valor: Prisma.JsonValue) =>
        valor && typeof valor === "object" && !Array.isArray(valor) && typeof valor.matricula === "string" ? valor.matricula : "—";
    return registros.map((r) => ({
        id: r.id,
        fecha: r.createdAt,
        admin: quienEnBitacora(r),
        anterior: matriculaDe(r.antes),
        nueva: matriculaDe(r.despues),
        motivo: r.motivo ?? "",
    }));
}
