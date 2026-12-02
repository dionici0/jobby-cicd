"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Ban, Loader2, ShieldCheck, ShieldOff, Undo2 } from "lucide-react"
import type { EstatusEmpresa } from "@prisma/client"
import { Button } from "@/components/ui/button"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { reactivarEmpresa, suspenderEmpresa } from "@/actions/adminEmpresas"
import { COLOR_ESTADO_CUENTA, ETIQUETA_ESTADO_CUENTA, type EstadoCuentaTexto } from "@/lib/auth/etiquetasEstadoCuenta"
import { MAX_CARACTERES_MOTIVO_REVISION } from "@/lib/empresas/textosRevision"
import DialogoEstadoCuenta, { type AccionEstadoCuenta } from "./DialogoEstadoCuenta"

// Textos provisionales (fila 11 de «Detalles por definir»)
const ETIQUETA_ESTADO: Partial<Record<EstatusEmpresa, string>> = { APROBADA: "Aprobada", REQUIERE_CAMBIOS: "Requiere cambios" }

interface SancionesEmpresaAdminProps {
    empresaId: number
    usuarioId: number
    estatus: EstatusEmpresa
    estadoCuenta: EstadoCuentaTexto
    cambioCuentaAt: string | null
    motivoCuenta: string | null
    /** RN-ADM-03: lo que acepta el servidor (`accionesAdminEmpresa`). */
    puedeSuspender: boolean
    /** A qué estado vuelve al levantar la suspensión, o `null` si no está suspendida (DEC-063). */
    levantarHacia: EstatusEmpresa | null
}

type DialogoSuspension = "suspender" | "levantar"

/**
 * PM, 2026-11-29: suspender y desactivar en un solo lugar de la ficha, cada uno con una línea que dice qué hace. Las
 * reglas no cambian: suspender es temporal (RN-ADM-03, RN-ADM-04) y desactivar, definitivo para sus procesos
 * (RN-ADM-05, RN-CTA-11). Antes, «Suspender» estaba en el menú de la lista y en «Dictaminar», y «Desactivar» arriba.
 */
export default function SancionesEmpresaAdmin({
    empresaId, usuarioId, estatus, estadoCuenta, cambioCuentaAt, motivoCuenta, puedeSuspender, levantarHacia,
}: SancionesEmpresaAdminProps) {
    const router = useRouter()
    const [suspension, setSuspension] = useState<DialogoSuspension | null>(null)
    // El último diálogo abierto: así no cambia de texto mientras se cierra
    const [ultimoDialogo, setUltimoDialogo] = useState<DialogoSuspension>("suspender")
    const [cuenta, setCuenta] = useState<AccionEstadoCuenta | null>(null)
    const [motivo, setMotivo] = useState("")
    const [pendiente, startTransition] = useTransition()

    const cuentaDesactivada = estadoCuenta === "DESACTIVADA"
    const puedeDesactivar = estadoCuenta === "ACTIVA" || estadoCuenta === "BAJA_SOLICITADA"
    const levantando = ultimoDialogo === "levantar"

    function abrirSuspension(dialogo: DialogoSuspension) {
        setUltimoDialogo(dialogo)
        setSuspension(dialogo)
    }

    function cerrarSuspension() {
        setSuspension(null)
        setMotivo("")
    }

    function confirmarSuspension() {
        if (!motivo.trim()) {
            toast.error(levantando ? "Indica el motivo: la empresa lo verá en su panel." : "El motivo de suspensión es obligatorio.")
            return
        }
        startTransition(async () => {
            const res = levantando ? await reactivarEmpresa(empresaId, motivo) : await suspenderEmpresa(empresaId, motivo)
            if (res?.error) {
                toast.error(res.error)
                return
            }
            toast.success(levantando
                ? `Listo: la empresa volvió a «${ETIQUETA_ESTADO[levantarHacia ?? "APROBADA"] ?? levantarHacia}».`
                : "Empresa suspendida.")
            cerrarSuspension()
            router.refresh()
        })
    }

    return (
        <section aria-labelledby="titulo-sanciones" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-4">
                <div>
                    <h2 id="titulo-sanciones" className="text-sm font-bold text-gray-900">Sanciones</h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Para aclarar una queja, suspende; para sacarla de Joby, desactiva su cuenta.
                    </p>
                </div>
                <div className="text-left sm:text-right">
                    <span className="text-xs text-gray-500 mr-2">Cuenta</span>
                    <span className={`inline-flex px-3 py-1 rounded-full border text-xs font-bold ${COLOR_ESTADO_CUENTA[estadoCuenta]}`}>
                        {ETIQUETA_ESTADO_CUENTA[estadoCuenta]}
                    </span>
                    {cambioCuentaAt && <p className="text-xs text-gray-400 mt-1">Último cambio: {cambioCuentaAt}</p>}
                </div>
            </div>
            {cuentaDesactivada && motivoCuenta && (
                <p className="text-sm text-gray-600 mb-4"><span className="font-semibold">Motivo de la desactivación:</span> {motivoCuenta}</p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4 flex flex-col gap-3">
                    <div>
                        <h3 className="text-sm font-bold text-gray-900">Suspender · temporal</h3>
                        <p className="text-xs text-gray-600 mt-1">
                            Entra y ve el motivo, pero sus vacantes se pausan y no ve a sus candidatos. Si no levantas la
                            suspensión en 30 días, se cierran. Al levantarla vuelve a como estaba.
                        </p>
                    </div>
                    {/* Con la cuenta desactivada no se ofrece suspender ni levantar: primero se reactiva la cuenta */}
                    {cuentaDesactivada ? (
                        <p className="text-xs text-gray-500">
                            Con la cuenta desactivada no se suspende ni se levanta la suspensión: primero reactiva la cuenta.
                        </p>
                    ) : levantarHacia ? (
                        <Button variant="outline" className="self-start" onClick={() => abrirSuspension("levantar")}>
                            <Undo2 className="w-4 h-4 mr-2" /> Levantar suspensión
                        </Button>
                    ) : puedeSuspender ? (
                        <Button variant="outline" className="self-start border-red-200 text-red-700 hover:bg-red-50" onClick={() => abrirSuspension("suspender")}>
                            <Ban className="w-4 h-4 mr-2" /> Suspender
                        </Button>
                    ) : (
                        <p className="text-xs text-gray-500">
                            Solo se suspende una empresa aprobada, o una en correcciones que ya había sido aprobada.
                        </p>
                    )}
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4 flex flex-col gap-3">
                    <div>
                        <h3 className="text-sm font-bold text-gray-900">Desactivar cuenta · definitivo</h3>
                        <p className="text-xs text-gray-600 mt-1">
                            Ya no entra: sus vacantes se cierran y sus candidatos reciben respuesta. Reactivarla no recupera lo
                            que se cerró.
                        </p>
                    </div>
                    {puedeDesactivar && (
                        <Button variant="destructive" className="self-start" onClick={() => setCuenta("desactivar")}>
                            <ShieldOff className="w-4 h-4 mr-2" /> Desactivar cuenta
                        </Button>
                    )}
                    {cuentaDesactivada && (
                        <Button className="self-start" onClick={() => setCuenta("reactivar")}>
                            <ShieldCheck className="w-4 h-4 mr-2" /> Reactivar cuenta
                        </Button>
                    )}
                    {estadoCuenta === "PENDIENTE" && (
                        <p className="text-xs text-gray-500">Todavía no verifica su correo; si no lo hace, la cuenta se borra sola.</p>
                    )}
                </div>
            </div>

            <Dialog open={suspension !== null} onOpenChange={(open) => { if (!open && !pendiente) cerrarSuspension() }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{levantando ? "Levantar la suspensión" : "Suspender empresa"}</DialogTitle>
                        {/* RN-ADM-04 y RN-EMP-10 (DEC-022, DEC-063): qué pasa y a qué estado vuelve */}
                        <DialogDescription>
                            {levantando
                                ? levantarHacia === "REQUIERE_CAMBIOS"
                                    ? "La empresa vuelve a «Requiere cambios» para terminar sus correcciones y reenviar su solicitud. Las vacantes que Joby ya cerró por la suspensión siguen cerradas."
                                    : "La empresa vuelve a «Aprobada» sin pedir otra constancia fiscal. Sus vacantes siguen pausadas: la empresa las reabre. Las vacantes que Joby ya cerró por la suspensión siguen cerradas."
                                : `La empresa podrá entrar y ver el motivo, pero sus vacantes abiertas se pausan y no verá a sus candidatos. Si no levantas la suspensión en 30 días, sus vacantes se cerrarán y cada candidato en proceso recibirá un aviso. Al levantarla volverá a «${ETIQUETA_ESTADO[estatus] ?? estatus}».`}
                        </DialogDescription>
                    </DialogHeader>
                    <label className="text-sm font-semibold text-gray-700" htmlFor="motivo-suspension">
                        Motivo (la empresa lo verá en su panel)
                    </label>
                    <textarea
                        id="motivo-suspension"
                        value={motivo}
                        maxLength={MAX_CARACTERES_MOTIVO_REVISION}
                        onChange={(e) => setMotivo(e.target.value)}
                        rows={4}
                        className="w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                    />
                    <DialogFooter>
                        <Button variant="outline" disabled={pendiente} onClick={cerrarSuspension}>Cancelar</Button>
                        <Button
                            variant={levantando ? "default" : "destructive"}
                            disabled={pendiente || !motivo.trim()}
                            onClick={confirmarSuspension}
                        >
                            {pendiente && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            {levantando ? "Sí, levantar la suspensión" : "Sí, suspender"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <DialogoEstadoCuenta usuarioId={usuarioId} rol="EMPRESA" accion={cuenta} onCerrar={() => setCuenta(null)} />
        </section>
    )
}
