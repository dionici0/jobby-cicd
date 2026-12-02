import { EstadoCuenta, RolUsuario } from "@prisma/client";
import { z } from "zod";
import { ErrorProcesoSeleccion, bloquearCuentaActor, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { ACTOR_ADMIN, OBJETIVO_EMPRESA, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { puedeAcceder } from "@/lib/permisosAdmin";
import { MAX_CARACTERES_MOTIVO_CAMBIO, MAX_CARACTERES_NOMBRE_COMERCIAL } from "./cuentaLimites";
import { ACCION_NOMBRE_COMERCIAL_CAMBIADO } from "./accionesBitacora";
import { avisarEnCampana } from "@/lib/notificaciones/avisos";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

export { MAX_CARACTERES_NOMBRE_COMERCIAL };

// RN-EMP-16 (DEC-018, DEC-045): solo el admin cambia el nombre comercial, desde la ficha de la empresa, con un
// motivo. Queda en la bitácora y la empresa recibe un aviso. Textos provisionales: fila 13 de «Detalles por definir».

export { ACCION_NOMBRE_COMERCIAL_CAMBIADO };

const cambioNombreSchema = z.object({
    nombreComercial: z.string({ error: "Escribe el nombre comercial." }).trim().min(2, "Escribe el nombre comercial.")
        .max(MAX_CARACTERES_NOMBRE_COMERCIAL, `El nombre comercial no puede pasar de ${MAX_CARACTERES_NOMBRE_COMERCIAL} caracteres.`),
    motivo: z.string({ error: "Escribe el motivo del cambio." }).trim().min(1, "Escribe el motivo del cambio.")
        .max(MAX_CARACTERES_MOTIVO_CAMBIO, `El motivo no puede pasar de ${MAX_CARACTERES_MOTIVO_CAMBIO} caracteres.`),
});

export function avisoNombreComercial(anterior: string, nuevo: string, motivo: string) {
    return {
        asunto: "Cambió el nombre comercial de tu empresa - Joby",
        titulo: "Cambió el nombre comercial de tu empresa",
        mensaje: `La escuela cambió el nombre comercial de tu empresa en Joby de «${anterior}» a «${nuevo}».\n\nMotivo: «${motivo}»\n\nSi tienes dudas, comunícate con Vinculación de la UT Chetumal.`,
    };
}

export async function cambiarNombreComercial(adminUsuarioId: number, empresaId: number, entrada: unknown, ahora = new Date()) {
    const datos = cambioNombreSchema.safeParse(entrada);
    if (!datos.success) throw new ErrorProcesoSeleccion(datos.error.issues[0]?.message ?? "Revisa los datos.");
    const { nombreComercial, motivo } = datos.data;

    return ejecutarTransaccionSeleccion(async (tx) => {
        const admin = await bloquearCuentaActor(tx, { usuarioId: adminUsuarioId, rol: RolUsuario.ADMIN, exigirVerificado: false });
        if (!admin.admin || !puedeAcceder({ rol: admin.rol, esSuperAdmin: admin.admin.esSuperAdmin }, "admin.empresas.nombre.cambiar")) {
            throw new ErrorProcesoSeleccion("No tienes permisos para esta acción administrativa.");
        }
        // La cuenta de la empresa antes que su Empresa: el aviso de la campana apunta a su cuenta (revisión de KAN-43)
        const ruta = await tx.empresa.findUnique({ where: { id: empresaId }, select: { usuarioId: true } });
        if (!ruta) throw new ErrorProcesoSeleccion("Empresa no encontrada.");
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ruta.usuarioId} FOR SHARE`;
        await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${empresaId} FOR UPDATE`;
        const empresa = await tx.empresa.findUnique({
            where: { id: empresaId },
            select: { id: true, usuarioId: true, nombre_comercial: true, updatedAt: true, usuario: { select: { correo: true, estadoCuenta: true } } },
        });
        if (!empresa) throw new ErrorProcesoSeleccion("Empresa no encontrada.");
        if (empresa.nombre_comercial === nombreComercial) throw new ErrorProcesoSeleccion("Es el mismo nombre comercial que ya tiene.");

        const { count } = await tx.empresa.updateMany({
            where: { id: empresaId, updatedAt: empresa.updatedAt },
            data: { nombre_comercial: nombreComercial },
        });
        if (count !== 1) throw new ErrorProcesoSeleccion("La empresa cambió. Recarga la página e intenta de nuevo.");

        const registro = await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_ADMIN, adminId: admin.admin.id }, accion: ACCION_NOMBRE_COMERCIAL_CAMBIADO,
            objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresaId, motivo,
            antes: { nombreComercial: empresa.nombre_comercial }, despues: { nombreComercial },
        });
        // RN-NOT-03: los cambios de su cuenta le llegan por correo, desde la cola. Una cuenta desactivada no
        // recibe avisos (la desactivación omite los que tenía pendientes)
        if (empresa.usuario.estadoCuenta === EstadoCuenta.ACTIVA) {
            const aviso = avisoNombreComercial(empresa.nombre_comercial, nombreComercial, motivo);
            await tx.outboxEvento.create({
                data: {
                    ...aviso,
                    tipo: "ESTATUS_EMPRESA", postulacionId: null, destinatarioEmail: empresa.usuario.correo, tipoColor: "INFO",
                    claveDeduplicacion: `nombre-comercial:${registro.id}`, notBefore: ahora, estado: "PENDIENTE",
                },
            });
            enviarCorreosAlMomento();
            // DEC-053 (KAN-43): la campana de la empresa tiene todos sus avisos, también los que le llegan por correo
            await avisarEnCampana(tx, { usuarioId: empresa.usuarioId, titulo: aviso.titulo, mensaje: aviso.mensaje, enlace: "/empresa/inicio" });
        }
        return { nombreComercial };
    });
}
