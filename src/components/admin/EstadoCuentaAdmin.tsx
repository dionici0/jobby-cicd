"use client"

import { useState } from "react"
import { ShieldOff, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { COLOR_ESTADO_CUENTA, ETIQUETA_ESTADO_CUENTA, type EstadoCuentaTexto } from "@/lib/auth/etiquetasEstadoCuenta"
import DialogoEstadoCuenta, { type AccionEstadoCuenta } from "./DialogoEstadoCuenta"

interface EstadoCuentaAdminProps {
    usuarioId: number
    rol: "ESTUDIANTE" | "EMPRESA"
    estado: EstadoCuentaTexto
    cambioAt: string | null
    motivo: string | null
}

/** Ficha de la cuenta en el panel de la escuela: estado, último cambio, desactivar y reactivar (DEC-045). */
export default function EstadoCuentaAdmin({ usuarioId, rol, estado, cambioAt, motivo }: EstadoCuentaAdminProps) {
    const [abierto, setAbierto] = useState<AccionEstadoCuenta | null>(null)
    const puedeDesactivar = estado === "ACTIVA" || estado === "BAJA_SOLICITADA"

    return (
        <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-sm font-bold text-gray-900 mb-1">Estado de la cuenta</h2>
                    <span className={`inline-flex px-3 py-1 rounded-full border text-xs font-bold ${COLOR_ESTADO_CUENTA[estado]}`}>
                        {ETIQUETA_ESTADO_CUENTA[estado]}
                    </span>
                    {estado === "DESACTIVADA" && motivo && (
                        <p className="text-sm text-gray-600 mt-2"><span className="font-semibold">Motivo:</span> {motivo}</p>
                    )}
                    {cambioAt && <p className="text-xs text-gray-400 mt-1">Último cambio: {cambioAt}</p>}
                </div>
                <div className="flex gap-2">
                    {puedeDesactivar && (
                        <Button variant="destructive" onClick={() => setAbierto("desactivar")}>
                            <ShieldOff className="w-4 h-4 mr-2" /> Desactivar cuenta
                        </Button>
                    )}
                    {estado === "DESACTIVADA" && (
                        <Button onClick={() => setAbierto("reactivar")}>
                            <ShieldCheck className="w-4 h-4 mr-2" /> Reactivar cuenta
                        </Button>
                    )}
                </div>
            </div>

            <DialogoEstadoCuenta usuarioId={usuarioId} rol={rol} accion={abierto} onCerrar={() => setAbierto(null)} />
        </section>
    )
}
