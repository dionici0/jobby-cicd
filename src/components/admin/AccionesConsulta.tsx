"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CheckCircle2, Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { marcarConsultaAtendidaAction, regresarConsultaAPendientesAction } from "@/actions/adminConsultas"

/**
 * RN-NOT-10 (DEC-056, KAN-44): «Marcar como atendida» o, si ya lo está, «Regresar a pendientes» (PM, 2026-11-23).
 * Textos provisionales.
 */
export default function AccionesConsulta({ consultaId, atendida }: { consultaId: number; atendida: boolean }) {
    const router = useRouter()
    const [pendiente, startTransition] = useTransition()

    function cambiar() {
        startTransition(async () => {
            const res = atendida
                ? await regresarConsultaAPendientesAction(consultaId)
                : await marcarConsultaAtendidaAction(consultaId)
            if ("error" in res) toast.error(res.error)
            else toast.success(atendida ? "La consulta regresó a pendientes." : "Consulta marcada como atendida.")
            // También si otro admin se adelantó: la bandeja se pone al día
            router.refresh()
        })
    }

    const Icono = pendiente ? Loader2 : atendida ? RotateCcw : CheckCircle2
    return (
        <Button type="button" variant={atendida ? "outline" : "default"} onClick={cambiar} disabled={pendiente} className="w-full sm:w-auto">
            <Icono className={`w-4 h-4 mr-2 ${pendiente ? "animate-spin" : ""}`} />
            {atendida ? "Regresar a pendientes" : "Marcar como atendida"}
        </Button>
    )
}
