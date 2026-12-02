import Link from "next/link";
import { Users } from "lucide-react";
import NotificacionesCliente from "@/components/notificaciones/NotificacionesCliente";
import { textoPostulacionesSinAbrir, type PostulacionesNuevas } from "@/lib/notificaciones/postulacionesNuevas";
import type { leerNotificaciones } from "@/lib/notificaciones/listaNotificaciones";

type Lista = Awaited<ReturnType<typeof leerNotificaciones>>;

/**
 * «Ver todas las notificaciones» de la empresa y del admin (RN-NOT-08, KAN-43): la lista de sus avisos y, para la
 * empresa, sus postulaciones sin abrir en cada una de sus vacantes (la campana muestra solo las primeras).
 */
export default function PaginaNotificaciones({ lista, postulaciones }: { lista: Lista; postulaciones?: PostulacionesNuevas | null }) {
    return (
        <div className="max-w-3xl mx-auto w-full space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">Notificaciones</h1>
                <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
                    {lista.total} {lista.total === 1 ? "notificación" : "notificaciones"} en total · {lista.noLeidas} sin leer
                </p>
            </div>

            {postulaciones && postulaciones.total > 0 && (
                <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                    <h2 className="px-4 py-3 text-sm font-bold text-stone-900 border-b border-stone-100">
                        Postulaciones sin abrir
                    </h2>
                    <ul>
                        {postulaciones.vacantes.map((v) => (
                            <li key={v.enlace} className="border-b border-stone-100 last:border-0">
                                <Link href={v.enlace} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50">
                                    <Users className="w-4 h-4 text-teal-600 shrink-0" />
                                    <span className="flex-1 min-w-0 text-sm font-semibold text-stone-800 truncate">«{v.titulo}»</span>
                                    <span className="text-xs text-stone-500 shrink-0">{textoPostulacionesSinAbrir(v.total)}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <NotificacionesCliente
                notificacionesIniciales={lista.notificaciones}
                siguienteCursorInicial={lista.siguienteCursor}
                tipoFiltro={null}
            />
        </div>
    );
}
