import type { Prisma } from "@prisma/client";
import { adminsQueRecibenAvisos, avisarEnCampana } from "@/lib/notificaciones/avisos";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

/**
 * Textos del aviso y del correo a los admins (provisionales). El nombre comercial lo escribe la empresa y la escuela
 * todavía no lo revisa; desde KAN-29 `sendEmail` lo escapa, así que vuelve al cuerpo del correo (HZ-71). La campana lo
 * muestra con React, que también lo escapa.
 */
export function textosSolicitudEmpresa(nombreComercial: string | null, reenvio: boolean) {
    const nombreLimpio = nombreComercial?.trim();
    const nombre = nombreLimpio ? `«${nombreLimpio}»` : "Una empresa";
    const accion = reenvio ? "reenvió su solicitud de verificación con sus correcciones" : "envió su solicitud de verificación";
    return {
        campana: { titulo: "Solicitud de empresa por revisar", mensaje: `${nombre} ${accion}.` },
        correo: {
            asunto: `Solicitud por revisar: ${nombreLimpio || "empresa"}`,
            titulo: "Una empresa espera tu revisión",
            mensaje: `${nombreLimpio ? `La empresa «${nombreLimpio}»` : "Una empresa"} ${accion}. Revísala en el panel de administración de Joby.`,
        },
    };
}

/**
 * RN-NOT-05, RN-ADM-08 (DEC-055, KAN-43): cuando una empresa envía o reenvía su solicitud, cada admin activo recibe en
 * ese momento un aviso en su campana y un correo, con enlace a la revisión de esa empresa. Va en la transacción del
 * envío. El correo sale de la cola (al momento con KAN-29).
 */
export async function avisarSolicitudAAdmins(tx: Prisma.TransactionClient, solicitud: {
    empresaId: number; nombreComercial: string | null; reenvio: boolean; enviadaAt: Date;
}): Promise<number> {
    const admins = await adminsQueRecibenAvisos(tx);
    if (admins.length === 0) return 0;
    const textos = textosSolicitudEmpresa(solicitud.nombreComercial, solicitud.reenvio);
    const enlace = `/admin/empresas/${solicitud.empresaId}`;

    await avisarEnCampana(tx, admins.map((admin) => ({ usuarioId: admin.id, ...textos.campana, enlace })));
    await tx.outboxEvento.createMany({
        data: admins.map((admin) => ({
            ...textos.correo,
            tipo: "SOLICITUD_EMPRESA", postulacionId: null, destinatarioEmail: admin.correo,
            enlace, enlaceTexto: "Revisar solicitud", tipoColor: "INFO",
            claveDeduplicacion: `solicitud-empresa:${solicitud.empresaId}:${solicitud.enviadaAt.getTime()}:${admin.id}`,
            notBefore: solicitud.enviadaAt, estado: "PENDIENTE",
        })),
        skipDuplicates: true,
    });
    enviarCorreosAlMomento();
    return admins.length;
}
