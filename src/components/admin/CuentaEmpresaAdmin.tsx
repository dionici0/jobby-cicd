"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Mail, PenLine } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { cambiarCorreoEmpresaAction, cambiarNombreComercialAction } from "@/actions/adminCuentaEmpresa"
import { MAX_CARACTERES_MOTIVO_CAMBIO, MAX_CARACTERES_NOMBRE_COMERCIAL } from "@/lib/empresas/cuentaLimites"

type Contacto = { nombre: string; apellidoPaterno: string; apellidoMaterno: string; cargo: string }

interface CuentaEmpresaAdminProps {
    empresaId: number
    correo: string
    nombreComercial: string
    contacto: Contacto
    /** Solo una cuenta activa cambia de correo. */
    cuentaActiva: boolean
    puedeCambiarCorreo: boolean
    puedeCambiarNombre: boolean
}

const claseMotivo = "w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"

/**
 * RN-EMP-16 (DEC-018, DEC-045): desde la ficha, la escuela cambia el correo de una empresa que perdió el acceso y
 * su nombre comercial, con un motivo. Textos provisionales: fila 13 de «Detalles por definir».
 */
export default function CuentaEmpresaAdmin(props: CuentaEmpresaAdminProps) {
    const { empresaId, correo, nombreComercial, contacto, cuentaActiva, puedeCambiarCorreo, puedeCambiarNombre } = props
    const router = useRouter()
    const [pendiente, startTransition] = useTransition()
    const [dialogo, setDialogo] = useState<"correo" | "nombre" | null>(null)
    const [cambioCorreo, setCambioCorreo] = useState({ correoNuevo: "", ...contacto, motivo: "", confirmado: false })
    const [cambioNombre, setCambioNombre] = useState({ nombreComercial, motivo: "" })

    // Cada vez que se abre, el diálogo empieza con los datos de hoy (ya refrescados tras un cambio), sin motivo y
    // sin la confirmación con la empresa marcada
    function abrir(cual: "correo" | "nombre") {
        setCambioCorreo({ correoNuevo: "", ...contacto, motivo: "", confirmado: false })
        setCambioNombre({ nombreComercial, motivo: "" })
        setDialogo(cual)
    }

    function cerrar() {
        if (pendiente) return
        setDialogo(null)
    }

    function enviar(accion: () => Promise<{ success: true; message: string } | { error: string }>) {
        startTransition(async () => {
            const res = await accion()
            if ("error" in res) {
                toast.error(res.error)
                return
            }
            toast.success(res.message)
            setDialogo(null)
            router.refresh()
        })
    }

    const correoListo = cambioCorreo.correoNuevo.trim() && cambioCorreo.nombre.trim() && cambioCorreo.apellidoPaterno.trim() &&
        cambioCorreo.cargo.trim() && cambioCorreo.motivo.trim() && cambioCorreo.confirmado

    return (
        <section className="mb-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm" aria-label="Cuenta de la empresa">
            <h2 className="text-lg font-bold text-gray-900">Cuenta de la empresa</h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Correo de acceso</dt>
                    <dd className="text-sm font-medium text-gray-800 break-all">{correo}</dd>
                </div>
                <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Nombre comercial</dt>
                    <dd className="text-sm font-medium text-gray-800">{nombreComercial}</dd>
                </div>
                <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Responsable</dt>
                    <dd className="text-sm font-medium text-gray-800">
                        {[contacto.nombre, contacto.apellidoPaterno, contacto.apellidoMaterno].filter(Boolean).join(" ")} · {contacto.cargo}
                    </dd>
                </div>
            </dl>

            {(puedeCambiarCorreo || puedeCambiarNombre) && (
                <div className="mt-5 flex flex-wrap gap-3">
                    {puedeCambiarCorreo && (
                        <Button variant="outline" size="sm" disabled={!cuentaActiva} onClick={() => abrir("correo")}
                            title={cuentaActiva ? undefined : "Solo se puede cambiar el correo de una cuenta activa."}>
                            <Mail className="mr-1.5 h-4 w-4" /> Cambiar correo
                        </Button>
                    )}
                    {puedeCambiarNombre && (
                        <Button variant="outline" size="sm" onClick={() => abrir("nombre")}>
                            <PenLine className="mr-1.5 h-4 w-4" /> Cambiar nombre comercial
                        </Button>
                    )}
                </div>
            )}

            <Dialog open={dialogo === "correo"} onOpenChange={(open) => { if (!open) cerrar() }}>
                <DialogContent className="max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Cambiar el correo de la cuenta</DialogTitle>
                        <DialogDescription>
                            Úsalo cuando la empresa perdió el acceso. Se cierran sus sesiones abiertas, la contraseña actual deja de
                            servir y al correo nuevo le llega un enlace para crear su contraseña. Avisamos a {correo}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="admin-correo-nuevo">Correo nuevo</Label>
                            <Input id="admin-correo-nuevo" type="email" value={cambioCorreo.correoNuevo}
                                onChange={(e) => setCambioCorreo({ ...cambioCorreo, correoNuevo: e.target.value })} />
                        </div>
                        <fieldset className="space-y-3">
                            <legend className="text-sm font-semibold text-gray-700">Persona responsable</legend>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="admin-nombre">Nombre(s)</Label>
                                    <Input id="admin-nombre" value={cambioCorreo.nombre} onChange={(e) => setCambioCorreo({ ...cambioCorreo, nombre: e.target.value })} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="admin-apellido-paterno">Apellido paterno</Label>
                                    <Input id="admin-apellido-paterno" value={cambioCorreo.apellidoPaterno} onChange={(e) => setCambioCorreo({ ...cambioCorreo, apellidoPaterno: e.target.value })} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="admin-apellido-materno">Apellido materno (opcional)</Label>
                                    <Input id="admin-apellido-materno" value={cambioCorreo.apellidoMaterno} onChange={(e) => setCambioCorreo({ ...cambioCorreo, apellidoMaterno: e.target.value })} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="admin-cargo">Cargo</Label>
                                    <Input id="admin-cargo" value={cambioCorreo.cargo} onChange={(e) => setCambioCorreo({ ...cambioCorreo, cargo: e.target.value })} />
                                </div>
                            </div>
                        </fieldset>
                        <div className="space-y-1.5">
                            <Label htmlFor="admin-motivo-correo">Motivo (obligatorio)</Label>
                            <textarea id="admin-motivo-correo" rows={3} maxLength={MAX_CARACTERES_MOTIVO_CAMBIO} className={claseMotivo}
                                value={cambioCorreo.motivo} onChange={(e) => setCambioCorreo({ ...cambioCorreo, motivo: e.target.value })} />
                        </div>
                        <label className="flex items-start gap-3 text-sm text-gray-700">
                            <input type="checkbox" className="mt-1 h-4 w-4" checked={cambioCorreo.confirmado}
                                onChange={(e) => setCambioCorreo({ ...cambioCorreo, confirmado: e.target.checked })} />
                            <span>Confirmé con la empresa, por un medio distinto de este correo, que esta persona está autorizada para gestionar su cuenta.</span>
                        </label>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" disabled={pendiente} onClick={cerrar}>Cancelar</Button>
                        <Button disabled={pendiente || !correoListo} onClick={() => enviar(() => cambiarCorreoEmpresaAction(empresaId, cambioCorreo))}>
                            {pendiente && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Cambiar correo
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={dialogo === "nombre"} onOpenChange={(open) => { if (!open) cerrar() }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Cambiar el nombre comercial</DialogTitle>
                        <DialogDescription>
                            Los estudiantes verán el nombre nuevo en el perfil de la empresa y en sus vacantes. La empresa recibe un
                            correo con el motivo.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="admin-nombre-comercial">Nombre comercial</Label>
                            <Input id="admin-nombre-comercial" maxLength={MAX_CARACTERES_NOMBRE_COMERCIAL} value={cambioNombre.nombreComercial}
                                onChange={(e) => setCambioNombre({ ...cambioNombre, nombreComercial: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="admin-motivo-nombre">Motivo (obligatorio, lo verá la empresa)</Label>
                            <textarea id="admin-motivo-nombre" rows={3} maxLength={MAX_CARACTERES_MOTIVO_CAMBIO} className={claseMotivo}
                                value={cambioNombre.motivo} onChange={(e) => setCambioNombre({ ...cambioNombre, motivo: e.target.value })} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" disabled={pendiente} onClick={cerrar}>Cancelar</Button>
                        <Button
                            disabled={pendiente || !cambioNombre.motivo.trim() || cambioNombre.nombreComercial.trim().length < 2 ||
                                cambioNombre.nombreComercial.trim() === nombreComercial}
                            onClick={() => enviar(() => cambiarNombreComercialAction(empresaId, cambioNombre))}
                        >
                            {pendiente && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Cambiar nombre
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    )
}
