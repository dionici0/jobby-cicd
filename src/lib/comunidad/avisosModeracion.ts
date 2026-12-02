import type { Prisma, TipoDestinoReporte, TipoReporte } from "@prisma/client";
import { adminsQueRecibenAvisos, avisarEnCampana } from "@/lib/notificaciones/avisos";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";
import { urlDeLaApp } from "@/lib/urlApp";
import { DESTINO_EN_FRASE, ETIQUETA_TIPO_REPORTE, type TipoAutor } from "./medidasModeracion";

type TxClient = Prisma.TransactionClient;

/** El caso en el panel; `?reporte=` lo deja abierto. */
export const rutaCasoModeracion = (reporteId: number) => `/admin/moderacion?reporte=${reporteId}`;

/** Donde el autor ve la comunidad: la empresa tiene la suya en su panel (HZ-131). */
const rutaComunidad = (tipo: TipoAutor) => (tipo === "EMPRESA" ? "/empresa/comunidad" : "/comunidad");

/** Lo del muro lleva a la comunidad; un perfil o un testimonio no tienen a dónde llevar (y la comunidad puede estar apagada). */
const DESTINOS_DE_LA_COMUNIDAD: readonly TipoDestinoReporte[] = ["PUBLICACION", "COMENTARIO", "GRUPO_PUBLICACION"];

/** De qué trata la advertencia, según lo reportado. */
const SOBRE_QUE: Record<TipoDestinoReporte, string> = {
    PUBLICACION: "lo que publicaste en la comunidad",
    COMENTARIO: "lo que publicaste en la comunidad",
    GRUPO_PUBLICACION: "lo que publicaste en la comunidad",
    PERFIL_ESTUDIANTE: "tu perfil",
    PERFIL_EMPRESA: "tu perfil",
    TESTIMONIO_EMPRESA: "tu evaluación de una empresa",
};

/** El motivo va dentro de una frase: sin el punto final que pueda traer. */
const sinPuntoFinal = (texto: string) => texto.trim().replace(/[.\s]+$/, "");

/**
 * DEC-096 (RN-NOT-05): cada reporte nuevo llega a la campana de los admins activos, en la misma transacción que lo
 * guarda. Sin correo: cada uno cuesta (DEC-066) y el admin ya lo ve en su panel. El aviso no dice quién reportó.
 */
export async function avisarReporteALosAdmins(tx: TxClient, reporte: { id: number; tipoDestino: TipoDestinoReporte; tipo: TipoReporte }) {
    const admins = await adminsQueRecibenAvisos(tx);
    await avisarEnCampana(tx, admins.map((admin) => ({
        usuarioId: admin.id,
        titulo: "Reporte nuevo en la comunidad",
        mensaje: `Reportaron ${DESTINO_EN_FRASE[reporte.tipoDestino]} por «${ETIQUETA_TIPO_REPORTE[reporte.tipo]}». Revísalo en Moderación.`,
        enlace: rutaCasoModeracion(reporte.id),
    })));
}

/** Textos de la advertencia. El motivo lo escribe el admin; la plantilla del correo lo escapa (HZ-71). */
export function textosAdvertencia(motivo: string, destino: TipoDestinoReporte) {
    const sobre = SOBRE_QUE[destino];
    const razon = sinPuntoFinal(motivo);
    return {
        campana: {
            titulo: "Advertencia de la administración de Joby",
            mensaje: `Revisamos un reporte sobre ${sobre}. Motivo: ${razon}.`,
        },
        correo: {
            asunto: "Advertencia sobre tu actividad en Joby",
            titulo: "Recibiste una advertencia",
            mensaje: `La administración de Joby revisó un reporte sobre ${sobre} y te envía esta advertencia. Motivo: ${razon}. Si se repite, tu cuenta puede suspenderse.`,
        },
    };
}

/**
 * DEC-096: la advertencia llega al autor en la campana y por correo, dentro de la transacción que resuelve el reporte.
 * El correo sale por la cola; si la transacción se deshace, no sale nada.
 */
export async function advertirAlAutor(
    tx: TxClient,
    autor: { usuarioId: number; correo: string; tipo: TipoAutor },
    reporte: { id: number; tipoDestino: TipoDestinoReporte },
    motivo: string,
) {
    const textos = textosAdvertencia(motivo, reporte.tipoDestino);
    const enlace = DESTINOS_DE_LA_COMUNIDAD.includes(reporte.tipoDestino) ? rutaComunidad(autor.tipo) : null;
    await avisarEnCampana(tx, { usuarioId: autor.usuarioId, ...textos.campana, enlace });
    await tx.outboxEvento.create({
        data: {
            ...textos.correo,
            tipo: "ADVERTENCIA_COMUNIDAD", postulacionId: null, destinatarioEmail: autor.correo,
            enlace: enlace ? `${urlDeLaApp()}${enlace}` : null, enlaceTexto: enlace ? "Ir a la comunidad" : null, tipoColor: "WARNING",
            claveDeduplicacion: `advertencia:${reporte.id}`, notBefore: new Date(), estado: "PENDIENTE",
        },
    });
    enviarCorreosAlMomento();
}
