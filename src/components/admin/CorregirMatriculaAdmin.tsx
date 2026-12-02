"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { IdCard, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { corregirMatriculaAction } from "@/actions/adminCuentas"
import { MATRICULA_REGEX, MAX_CARACTERES_MOTIVO_MATRICULA } from "@/lib/registro/esquemas"

type Correccion = { id: number; fecha: string; admin: string; anterior: string; nueva: string; motivo: string }

interface CorregirMatriculaAdminProps {
    estudianteId: number
    matricula: string
    historial: Correccion[]
    /** Si el admin tiene el permiso de corregirla; si no, solo ve la matrícula y su historial. */
    puedeCorregir: boolean
}

/**
 * RN-CTA-20 (DEC-013): en la ficha del estudiante, la escuela corrige la matrícula con un motivo.
 * Debajo, quién la cambió, cuándo y por qué (RN-ADM-07).
 */
export default function CorregirMatriculaAdmin({ estudianteId, matricula, historial, puedeCorregir }: CorregirMatriculaAdminProps) {
    const router = useRouter()
    const [abierto, setAbierto] = useState(false)
    const [nueva, setNueva] = useState("")
    const [motivo, setMotivo] = useState("")
    const [pendiente, startTransition] = useTransition()

    const valida = MATRICULA_REGEX.test(nueva.trim()) && nueva.trim() !== matricula
    const cerrar = () => { setAbierto(false); setNueva(""); setMotivo("") }

    function confirmar() {
        startTransition(async () => {
            const res = await corregirMatriculaAction(estudianteId, nueva, motivo)
            if ("error" in res && res.error) {
                toast.error(res.error)
                return
            }
            toast.success("Matrícula corregida.")
            cerrar()
            router.refresh()
        })
    }

    return (
        <section className="bg-card text-card-foreground rounded-2xl border border-border shadow-sm p-6 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-sm font-bold mb-1">Matrícula</h2>
                    <p className="text-lg font-semibold tracking-wide">{matricula}</p>
                    <p className="text-xs text-muted-foreground mt-1">El estudiante no puede cambiarla; solo la escuela la corrige.</p>
                </div>
                {puedeCorregir && (
                    <Button variant="outline" onClick={() => setAbierto(true)}>
                        <IdCard className="w-4 h-4 mr-2" /> Corregir matrícula
                    </Button>
                )}
            </div>

            {historial.length > 0 && (
                <div className="mt-5 border-t border-border pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Correcciones</h3>
                    <ul className="space-y-2">
                        {historial.map((c) => (
                            <li key={c.id} className="text-sm">
                                <span className="font-semibold">{c.anterior} → {c.nueva}</span>
                                <span className="text-muted-foreground"> · {c.fecha} · {c.admin}</span>
                                {c.motivo && <p className="text-xs text-muted-foreground mt-0.5">Motivo: {c.motivo}</p>}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <Dialog open={abierto} onOpenChange={(open) => { if (!open && !pendiente) cerrar() }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Corregir matrícula</DialogTitle>
                        <DialogDescription>
                            Úsalo para un error de captura o una matrícula usurpada. Queda registrado quién la cambió y por qué,
                            y el estudiante recibe un correo con la nueva, sin el motivo.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="matricula-nueva">Matrícula nueva (10 números)</Label>
                        <Input
                            id="matricula-nueva"
                            value={nueva}
                            inputMode="numeric"
                            maxLength={10}
                            autoComplete="off"
                            onChange={(e) => setNueva(e.target.value.replace(/\D/g, ""))}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="motivo-matricula">Motivo (obligatorio, solo lo ve la escuela; sin datos personales)</Label>
                        <textarea
                            id="motivo-matricula"
                            value={motivo}
                            maxLength={MAX_CARACTERES_MOTIVO_MATRICULA}
                            onChange={(e) => setMotivo(e.target.value)}
                            rows={3}
                            className="w-full rounded-md border border-input bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" disabled={pendiente} onClick={cerrar}>Cancelar</Button>
                        <Button disabled={pendiente || !valida || !motivo.trim()} onClick={confirmar}>
                            {pendiente && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Guardar matrícula
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    )
}
