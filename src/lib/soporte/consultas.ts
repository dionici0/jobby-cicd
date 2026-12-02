import type { PerfilConsulta } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { adminsQueRecibenAvisos, avisarEnCampana } from "@/lib/notificaciones/avisos";
import { reservarConsulta, reservarCorreoDelDia, type LimiteConsulta } from "./limiteConsultas";
import { ETIQUETA_PERFIL_CONSULTA, claveCorreoAlAdmin, rutaConsulta } from "./perfilesConsulta";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

/**
 * Textos del aviso y del correo a los admins (provisionales). El correo no lleva nada de lo que escribió la persona,
 * que puede no tener cuenta: `sendEmail` mete el mensaje en el HTML sin escapar (HZ-71). El perfil es un texto fijo.
 * La campana sí muestra el nombre, porque React lo escapa.
 */
export function textosConsulta(nombre: string, perfil: PerfilConsulta) {
    const etiqueta = ETIQUETA_PERFIL_CONSULTA[perfil];
    return {
        campana: { titulo: "Consulta nueva en el Centro de ayuda", mensaje: `«${nombre}» (${etiqueta}) escribió al Centro de ayuda.` },
        correo: {
            asunto: "Consulta nueva en el Centro de ayuda de Joby",
            titulo: "Llegó una consulta nueva",
            mensaje: `Alguien escribió al Centro de ayuda de Joby (perfil: ${etiqueta}). Revísala en el panel de administración y respóndele por correo.`,
        },
    };
}

export type DatosConsulta = { nombre: string; correo: string; perfil: PerfilConsulta; mensaje: string };

export type ConsultaRegistrada = { consultaId: number; admins: number; conCorreo: boolean };

/** Lo que devuelve guardar: la consulta guardada o el límite que pasó (y entonces no se guardó ni contó nada). */
export type ResultadoRegistro = ({ guardada: true } & ConsultaRegistrada) | { guardada: false; limite: LimiteConsulta };

class LimiteExcedido extends Error {
    constructor(readonly limite: LimiteConsulta) {
        super("Límite del Centro de ayuda");
    }
}

/**
 * RN-NOT-10 (DEC-056, KAN-44): en una sola transacción:
 * - cuenta la consulta en los límites por correo y por conexión (DEC-066). Si pasa alguno, deshace todo: no se guarda
 *   ni cuenta;
 * - guarda la consulta en la bandeja;
 * - avisa en la campana a cada admin activo (como las solicitudes, PM 2026-11-22);
 * - dentro del tope diario, le encola un correo.
 * Sin admins activos la consulta se guarda igual: la verán en la bandeja.
 */
export async function registrarConsulta(datos: DatosConsulta, ip: string, ahora = new Date()): Promise<ResultadoRegistro> {
    try {
        return await prisma.$transaction(async (tx) => {
            const limite = await reservarConsulta(tx, datos.correo, ip, ahora);
            if (limite) throw new LimiteExcedido(limite);

            const consulta = await tx.consultaSoporte.create({
                data: {
                    nombre: datos.nombre, correo: datos.correo.trim().toLowerCase(), perfil: datos.perfil,
                    mensaje: datos.mensaje, createdAt: ahora,
                },
                select: { id: true },
            });
            const admins = await adminsQueRecibenAvisos(tx);
            if (admins.length === 0) return { guardada: true as const, consultaId: consulta.id, admins: 0, conCorreo: false };

            const textos = textosConsulta(datos.nombre, datos.perfil);
            const enlace = rutaConsulta(consulta.id);
            await avisarEnCampana(tx, admins.map((admin) => ({ usuarioId: admin.id, ...textos.campana, enlace })));

            // Después de la consulta 20 del día, solo bandeja y campana: la cuota de correos es la misma de los códigos
            // de registro (PM, 2026-11-23)
            const conCorreo = await reservarCorreoDelDia(tx, ahora);
            if (conCorreo) {
                await tx.outboxEvento.createMany({
                    data: admins.map((admin) => ({
                        ...textos.correo,
                        tipo: "CONSULTA_SOPORTE", postulacionId: null, destinatarioEmail: admin.correo,
                        enlace, enlaceTexto: "Ver consulta", tipoColor: "INFO",
                        claveDeduplicacion: claveCorreoAlAdmin(consulta.id, admin.id),
                        notBefore: ahora, estado: "PENDIENTE",
                    })),
                    skipDuplicates: true,
                });
                enviarCorreosAlMomento();
            }
            return { guardada: true as const, consultaId: consulta.id, admins: admins.length, conCorreo };
        });
    } catch (error) {
        if (error instanceof LimiteExcedido) return { guardada: false, limite: error.limite };
        throw error;
    }
}
