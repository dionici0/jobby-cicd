import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { TipoNotificacion } from "@prisma/client";
import NotificacionesCliente from "@/components/notificaciones/NotificacionesCliente";
import { leerNotificaciones, leerTipoNotificacion } from "@/lib/notificaciones/listaNotificaciones";
import { estaEncendido } from "@/lib/interruptores";

export const metadata: Metadata = {
    title: "Notificaciones | Joby UTCH",
    description: "Tu historial de notificaciones de la comunidad.",
};

export const dynamic = "force-dynamic";

interface Props {
    searchParams: Promise<{ tipo?: string; cursor?: string }>;
}

export default async function NotificacionesPage({ searchParams }: Props) {
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false, exigirVerificado: false });
    if (!usuario) {
        redirect("/login");
    }

    const { tipo, cursor } = await searchParams;
    const tipoFiltro = leerTipoNotificacion(tipo);
    const { notificaciones: notificacionesFormateadas, siguienteCursor, total, noLeidas } =
        await leerNotificaciones(usuario.id, { tipo: tipoFiltro, cursor });

    // Con la comunidad apagada (RN-GEN-01) sus avisos no se muestran, así que tampoco sus filtros
    const filtros = estaEncendido("comunidad") ? [
        { tipo: null, label: "Todas" },
        { tipo: TipoNotificacion.REACCION_PUBLICACION, label: "Reacciones" },
        { tipo: TipoNotificacion.COMENTARIO_PUBLICACION, label: "Comentarios" },
        { tipo: TipoNotificacion.RESPUESTA_COMENTARIO, label: "Respuestas" },
        { tipo: TipoNotificacion.SOLICITUD_SEGUIMIENTO, label: "Solicitudes" },
        { tipo: TipoNotificacion.COMPARTO_PUBLICACION, label: "Compartidos" },
    ] : [{ tipo: null, label: "Todas" }];

    return (
        <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
            <div className="flex items-end justify-between gap-3 flex-wrap">
                <div>
                    <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">Notificaciones</h1>
                    <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
                        {total} {total === 1 ? "notificación" : "notificaciones"} en total · {noLeidas} sin leer
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap border-b border-stone-200 dark:border-stone-800 pb-3">
                {filtros.map(f => {
                    const active = (f.tipo ?? "") === (tipoFiltro ?? "");
                    const href = f.tipo ? `/notificaciones?tipo=${f.tipo}` : "/notificaciones";
                    return (
                        <a
                            key={f.tipo ?? "TODAS"}
                            href={href}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                active
                                    ? "bg-teal-700 text-white shadow-sm"
                                    : "text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                            }`}
                        >
                            {f.label}
                        </a>
                    );
                })}
            </div>

            <NotificacionesCliente
                notificacionesIniciales={notificacionesFormateadas}
                siguienteCursorInicial={siguienteCursor}
                tipoFiltro={tipoFiltro}
            />
        </div>
    );
}
