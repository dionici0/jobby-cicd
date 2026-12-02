"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, MapPin, PenLine } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import SelectorEstadoMunicipio from "@/components/SelectorEstadoMunicipio"
import { corregirDatosEmpresaAction } from "@/actions/adminCuentaEmpresa"
import { MAX_CARACTERES_MOTIVO_CAMBIO } from "@/lib/empresas/cuentaLimites"

const limpio = (texto: string) => texto.trim().replace(/\s+/g, " ")

export type DatosCorregibles = {
    estado: string
    municipio: string
    nombre: string
    apellidoPaterno: string
    apellidoMaterno: string
    cargo_contacto: string
    telefono_contacto: string
}

interface CorreccionDatosEmpresaAdminProps {
    empresaId: number
    datos: DatosCorregibles
    /** `updatedAt` de la empresa cuando se pintó la ficha: el servidor no pisa cambios posteriores. */
    vistaAt: string
    /** DEC-092: en revisión, aprobada o suspendida; en los demás estados lo corrige la empresa. */
    puedeCorregir: boolean
    /** Por qué no se puede corregir en este estado. */
    motivoNoCorregible: string | null
}

const claseMotivo = "w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"

/**
 * DEC-092 (PM, 2026-11-29): la escuela corrige directo la ubicación y el contacto de la empresa, con un motivo, sin
 * pausar sus vacantes. Si cambia la persona de contacto, confirma que lo habló con la empresa por otro medio.
 * Textos provisionales.
 */
export default function CorreccionDatosEmpresaAdmin({ empresaId, datos, vistaAt, puedeCorregir, motivoNoCorregible }: CorreccionDatosEmpresaAdminProps) {
    const router = useRouter()
    const [pendiente, startTransition] = useTransition()
    const [abierto, setAbierto] = useState(false)
    const [form, setForm] = useState({ ...datos, motivo: "", confirmado: false })

    const cambiaPersona = limpio(form.nombre) !== datos.nombre || limpio(form.apellidoPaterno) !== datos.apellidoPaterno
        || limpio(form.apellidoMaterno) !== datos.apellidoMaterno
    const campo = (nombre: keyof DatosCorregibles) => ({
        id: `correccion-${nombre}`,
        value: form[nombre],
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [nombre]: e.target.value }),
    })

    // Cada vez que se abre, empieza con los datos de hoy, sin motivo ni confirmación
    function abrir() {
        setForm({ ...datos, motivo: "", confirmado: false })
        setAbierto(true)
    }

    function guardar() {
        startTransition(async () => {
            const res = await corregirDatosEmpresaAction(empresaId, { ...form, vistaAt })
            if ("error" in res) {
                toast.error(res.error)
                return
            }
            toast.success(res.message)
            setAbierto(false)
            router.refresh()
        })
    }

    const contacto = [datos.nombre, datos.apellidoPaterno, datos.apellidoMaterno].filter(Boolean).join(" ")
    return (
        <section aria-labelledby="titulo-ubicacion-contacto" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0">
                    <h2 id="titulo-ubicacion-contacto" className="text-sm font-bold text-gray-900 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-primary" /> Ubicación y contacto
                    </h2>
                    <p className="text-sm text-gray-700 mt-2">{[datos.municipio, datos.estado].filter(Boolean).join(", ") || "Sin ubicación"}</p>
                    <p className="text-sm text-gray-700">
                        {contacto || "Sin contacto"}{datos.cargo_contacto ? ` · ${datos.cargo_contacto}` : ""}{datos.telefono_contacto ? ` · ${datos.telefono_contacto}` : ""}
                    </p>
                    <p className="text-xs text-gray-500 mt-2">
                        El RFC y la razón social no se corrigen aquí: se piden con «Solicitar nuevos cambios», con constancia nueva.
                    </p>
                </div>
                {puedeCorregir ? (
                    <Button variant="outline" className="shrink-0" onClick={abrir}>
                        <PenLine className="w-4 h-4 mr-2" /> Corregir ubicación y contacto
                    </Button>
                ) : (
                    motivoNoCorregible && <p className="text-xs text-gray-500 max-w-xs">{motivoNoCorregible}</p>
                )}
            </div>

            <Dialog open={abierto} onOpenChange={(open) => { if (!open && !pendiente) setAbierto(false) }}>
                <DialogContent className="max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Corregir ubicación y contacto</DialogTitle>
                        <DialogDescription>
                            Se guarda sin pausar sus vacantes. La empresa recibe un aviso con lo que cambió y el motivo, y queda en el historial.
                        </DialogDescription>
                    </DialogHeader>
                    <SelectorEstadoMunicipio
                        estado={form.estado}
                        municipio={form.municipio}
                        onEstadoChange={(estado) => setForm({ ...form, estado, municipio: "" })}
                        onMunicipioChange={(municipio) => setForm({ ...form, municipio })}
                        contentClassName="z-[200]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div><Label htmlFor="correccion-nombre">Nombre</Label><Input {...campo("nombre")} /></div>
                        <div><Label htmlFor="correccion-apellidoPaterno">Apellido paterno</Label><Input {...campo("apellidoPaterno")} /></div>
                        <div><Label htmlFor="correccion-apellidoMaterno">Apellido materno</Label><Input {...campo("apellidoMaterno")} /></div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div><Label htmlFor="correccion-cargo_contacto">Cargo</Label><Input {...campo("cargo_contacto")} /></div>
                        <div><Label htmlFor="correccion-telefono_contacto">Teléfono (10 dígitos)</Label><Input inputMode="numeric" {...campo("telefono_contacto")} /></div>
                    </div>
                    {cambiaPersona && (
                        <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                            <input
                                type="checkbox"
                                className="mt-0.5"
                                checked={form.confirmado}
                                onChange={(e) => setForm({ ...form, confirmado: e.target.checked })}
                            />
                            Cambia la persona de contacto. Confirmé con la empresa, por otro medio, que esta persona está autorizada para gestionar sus vacantes.
                        </label>
                    )}
                    <div>
                        <Label htmlFor="correccion-motivo">Motivo (la empresa lo verá en el aviso)</Label>
                        <textarea
                            id="correccion-motivo"
                            rows={3}
                            maxLength={MAX_CARACTERES_MOTIVO_CAMBIO}
                            value={form.motivo}
                            onChange={(e) => setForm({ ...form, motivo: e.target.value })}
                            className={claseMotivo}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" disabled={pendiente} onClick={() => setAbierto(false)}>Cancelar</Button>
                        <Button disabled={pendiente || !form.motivo.trim() || (cambiaPersona && !form.confirmado)} onClick={guardar}>
                            {pendiente && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Guardar corrección
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    )
}
