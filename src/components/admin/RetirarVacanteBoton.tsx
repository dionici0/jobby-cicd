"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Ban, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { retirarVacanteAction } from "@/actions/adminVacantes"
import { MAX_CARACTERES_MOTIVO_RETIRO, MENSAJE_VACANTE_RETIRADA } from "@/lib/vacanteRetiroTextos"

interface RetirarVacanteBotonProps {
    vacanteId: number
    titulo: string
    empresa: string
    /** Candidatos Enviada, Vista o En revisión al cargar la página. */
    pendientes: number
}

function textoPendientes(pendientes: number) {
    if (pendientes === 0) return "Hoy no tiene candidatos esperando respuesta."
    return pendientes === 1
        ? "Su candidato que espera respuesta recibirá «No seleccionada»"
        : `Sus ${pendientes} candidatos que esperan respuesta recibirán «No seleccionada»`
}

/**
 * RN-VAC-12, RN-ADM-06 (DEC-046, DEC-067): «Retirar vacante», con motivo obligatorio y una confirmación que
 * explica que es definitivo y qué reciben los candidatos y la empresa. Textos provisionales (fila 21).
 */
export default function RetirarVacanteBoton({ vacanteId, titulo, empresa, pendientes }: RetirarVacanteBotonProps) {
    const router = useRouter()
    const [abierto, setAbierto] = useState(false)
    const [motivo, setMotivo] = useState("")
    const [pendiente, startTransition] = useTransition()

    function cerrar() {
        if (pendiente) return
        setAbierto(false)
        setMotivo("")
    }

    function confirmar() {
        startTransition(async () => {
            const res = await retirarVacanteAction(vacanteId, motivo)
            if ("error" in res) {
                toast.error(res.error)
                // Si otro admin o la empresa ya la cerró, la lista se pone al día y el botón desaparece
                router.refresh()
                return
            }
            toast.success(res.message)
            setAbierto(false)
            setMotivo("")
            router.refresh()
        })
    }

    const idMotivo = `motivo-retiro-${vacanteId}`

    return (
        <>
            <Button variant="outline" size="sm" className="text-red-700 border-red-200 hover:bg-red-50" onClick={() => setAbierto(true)}>
                <Ban className="w-4 h-4 mr-1.5" /> Retirar
            </Button>

            <Dialog open={abierto} onOpenChange={(open) => { if (!open) cerrar() }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Retirar vacante</DialogTitle>
                        <DialogDescription>
                            «{titulo}» de {empresa}. Es definitivo: la vacante queda cerrada y la empresa no puede reabrirla.
                        </DialogDescription>
                    </DialogHeader>
                    <ul className="list-disc pl-5 text-sm text-gray-600 space-y-1">
                        <li>
                            {pendientes === 0
                                ? textoPendientes(0)
                                : <>{textoPendientes(pendientes)}, también los que se postularon hace menos de 5 minutos, con el mensaje «{MENSAJE_VACANTE_RETIRADA}», un aviso y un correo.</>}
                        </li>
                        <li>Los candidatos que la empresa ya seleccionó no cambian.</li>
                        <li>La empresa recibe un correo con el motivo y lo ve en el detalle de la vacante.</li>
                    </ul>
                    <label className="text-sm font-semibold text-gray-700" htmlFor={idMotivo}>
                        Motivo (obligatorio, lo verá la empresa)
                    </label>
                    <textarea
                        id={idMotivo}
                        value={motivo}
                        maxLength={MAX_CARACTERES_MOTIVO_RETIRO}
                        onChange={(e) => setMotivo(e.target.value)}
                        rows={3}
                        className="w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                    />
                    <DialogFooter>
                        <Button variant="outline" disabled={pendiente} onClick={cerrar}>Cancelar</Button>
                        <Button variant="destructive" disabled={pendiente || !motivo.trim()} onClick={confirmar}>
                            {pendiente && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Sí, retirar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
