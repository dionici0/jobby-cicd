"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { desactivarCuentaAction, reactivarCuentaAdminAction } from "@/actions/adminCuentas"

const MAX_MOTIVO = 500

// RN-CTA-11 (DEC-011): qué pasa al desactivar, para que la escuela lo sepa antes de confirmar.
const CONSECUENCIAS: Record<"ESTUDIANTE" | "EMPRESA", string[]> = {
    ESTUDIANTE: [
        "No podrá entrar y sus sesiones abiertas se cierran al instante.",
        "Sus postulaciones en proceso pasan a «Cancelada». Si lo habían seleccionado, se avisa a la empresa.",
        "Si había pedido su baja, se cancela el borrado de los 15 días.",
        "Recibe un correo; el motivo no se le muestra.",
    ],
    EMPRESA: [
        "No podrá entrar y sus sesiones abiertas se cierran al instante.",
        "Sus vacantes se cierran y sus candidatos en proceso reciben «La vacante se cerró», sin decir por qué.",
        "Recibe un correo; el motivo no se le muestra.",
    ],
}

export type AccionEstadoCuenta = "desactivar" | "reactivar"

interface DialogoEstadoCuentaProps {
    usuarioId: number
    rol: "ESTUDIANTE" | "EMPRESA"
    /** El diálogo abierto, o `null` si está cerrado. */
    accion: AccionEstadoCuenta | null
    onCerrar: () => void
}

/** Confirmar «Desactivar cuenta» o «Reactivar cuenta» con su motivo (RN-ADM-05, DEC-045). */
export default function DialogoEstadoCuenta({ usuarioId, rol, accion, onCerrar }: DialogoEstadoCuentaProps) {
    const router = useRouter()
    const [texto, setTexto] = useState("")
    const [pendiente, startTransition] = useTransition()
    // La última acción abierta: así el diálogo no cambia de texto mientras se cierra
    const [mostrada, setMostrada] = useState<AccionEstadoCuenta>(accion ?? "desactivar")
    if (accion && accion !== mostrada) setMostrada(accion)
    const desactivando = mostrada === "desactivar"

    function cerrar() {
        setTexto("")
        onCerrar()
    }

    function confirmar() {
        startTransition(async () => {
            const res = desactivando
                ? await desactivarCuentaAction(usuarioId, texto)
                : await reactivarCuentaAdminAction(usuarioId, texto)
            if ("error" in res && res.error) {
                toast.error(res.error)
                return
            }
            toast.success(desactivando ? "Cuenta desactivada." : "Cuenta reactivada.")
            cerrar()
            router.refresh()
        })
    }

    return (
        <Dialog open={accion !== null} onOpenChange={(open) => { if (!open && !pendiente) cerrar() }}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{desactivando ? "Desactivar cuenta" : "Reactivar cuenta"}</DialogTitle>
                    <DialogDescription>
                        {desactivando
                            ? "Esta acción es definitiva para sus procesos: lo que se cancele o se cierre no se recupera al reactivar."
                            : "Podrá volver a entrar. Lo que se canceló o se cerró al desactivarla sigue así."}
                    </DialogDescription>
                </DialogHeader>
                {desactivando && (
                    <ul className="list-disc pl-5 text-sm text-gray-600 space-y-1">
                        {CONSECUENCIAS[rol].map((linea) => <li key={linea}>{linea}</li>)}
                    </ul>
                )}
                <label className="text-sm font-semibold text-gray-700" htmlFor="motivo-estado-cuenta">
                    {desactivando ? "Motivo (obligatorio, solo lo ve la escuela)" : "Motivo (opcional)"}
                </label>
                <textarea
                    id="motivo-estado-cuenta"
                    value={texto}
                    maxLength={MAX_MOTIVO}
                    onChange={(e) => setTexto(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                />
                <DialogFooter>
                    <Button variant="outline" disabled={pendiente} onClick={cerrar}>Cancelar</Button>
                    <Button
                        variant={desactivando ? "destructive" : "default"}
                        disabled={pendiente || (desactivando && !texto.trim())}
                        onClick={confirmar}
                    >
                        {pendiente && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        {desactivando ? "Sí, desactivar" : "Sí, reactivar"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
