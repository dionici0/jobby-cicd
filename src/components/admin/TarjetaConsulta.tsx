import Link from "next/link"
import { CheckCircle2, Mail } from "lucide-react"
import { formatearInstante } from "@/lib/fechasChetumal"
import { ETIQUETA_PERFIL_CONSULTA, rutaConsulta } from "@/lib/soporte/perfilesConsulta"
import { enlaceResponder, type ConsultaBandeja } from "@/lib/soporte/bandejaConsultas"
import AccionesConsulta from "./AccionesConsulta"

/**
 * RN-NOT-10 (DEC-056, KAN-44): una consulta del Centro de ayuda, con quién escribió, su mensaje, «Responder por correo»
 * y quién la atendió. La usan la bandeja y la página de cada consulta. Textos provisionales.
 */
export default function TarjetaConsulta({ consulta, puedeAtender, enlazarTitulo = true }: {
    consulta: ConsultaBandeja
    puedeAtender: boolean
    /** En la bandeja, el nombre abre la página de la consulta; en esa página, no. */
    enlazarTitulo?: boolean
}) {
    const atendida = consulta.atendidaAt !== null
    return (
        <article className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6 space-y-4">
            <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                <div className="min-w-0">
                    <h2 className="font-bold text-gray-900 break-words">
                        {enlazarTitulo
                            ? <Link href={rutaConsulta(consulta.id)} className="hover:text-primary hover:underline">{consulta.nombre}</Link>
                            : consulta.nombre}
                    </h2>
                    <p className="text-sm text-gray-500 break-all">{consulta.correo}</p>
                </div>
                <span className="self-start shrink-0 text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                    {ETIQUETA_PERFIL_CONSULTA[consulta.perfil]}
                </span>
            </header>

            <p className="text-xs text-gray-400">Recibida el {formatearInstante(consulta.createdAt, "fechaHora")}</p>
            <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line break-words">{consulta.mensaje}</p>

            {atendida && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Atendida por {consulta.atendidaPorNombre ?? "un admin"} el {formatearInstante(consulta.atendidaAt!, "fechaHora")}
                </p>
            )}

            <footer className="flex flex-col sm:flex-row gap-2 pt-1">
                <a
                    href={enlaceResponder(consulta.correo)}
                    className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-md border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                    <Mail className="w-4 h-4" /> Responder por correo
                </a>
                {puedeAtender && <AccionesConsulta consultaId={consulta.id} atendida={atendida} />}
            </footer>
        </article>
    )
}
