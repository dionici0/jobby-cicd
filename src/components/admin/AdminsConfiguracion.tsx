"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Mail, ShieldCheck, ShieldOff, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import {
    crearAdminAction, desactivarAdminAction, reactivarAdminAction, reenviarEnlaceAdminAction,
} from "@/actions/adminPersonal"
import { formatearInstante } from "@/lib/fechasChetumal"
import type { AdminDeLaLista, EstadoAdmin } from "@/lib/admins/personal"

const MAX_MOTIVO = 500

// Textos provisionales (fila 22 de «Detalles por definir»)
const ETIQUETA_ESTADO: Record<EstadoAdmin, string> = {
    ACTIVO: "Activo",
    SIN_CONTRASENA: "Sin crear su contraseña",
    DESACTIVADO: "Desactivado",
}
const COLOR_ESTADO: Record<EstadoAdmin, string> = {
    ACTIVO: "bg-emerald-50 border-emerald-100 text-emerald-700",
    SIN_CONTRASENA: "bg-amber-50 border-amber-100 text-amber-700",
    DESACTIVADO: "bg-red-50 border-red-100 text-red-700",
}

type Dialogo = { tipo: "agregar" } | { tipo: "desactivar" | "reactivar"; admin: AdminDeLaLista } | null

/** RN-ADM-02 (DEC-048): el superadmin agrega, desactiva y reactiva admins, y reenvía el enlace de la contraseña. */
export default function AdminsConfiguracion({ admins }: { admins: AdminDeLaLista[] }) {
    const router = useRouter()
    const [dialogo, setDialogo] = useState<Dialogo>(null)
    const [motivo, setMotivo] = useState("")
    const [pendiente, startTransition] = useTransition()

    function cerrar() {
        setDialogo(null)
        setMotivo("")
    }

    function responder(res: { success: true; mensaje: string; aviso?: boolean } | { error: string }) {
        if ("error" in res) {
            toast.error(res.error)
            return false
        }
        if (res.aviso) toast.warning(res.mensaje)
        else toast.success(res.mensaje)
        router.refresh()
        return true
    }

    function agregar(formulario: FormData) {
        startTransition(async () => {
            const res = await crearAdminAction({
                correo: String(formulario.get("correo") ?? ""),
                nombre: String(formulario.get("nombre") ?? ""),
                apellidoPaterno: String(formulario.get("apellidoPaterno") ?? ""),
                apellidoMaterno: String(formulario.get("apellidoMaterno") ?? ""),
                esSuperAdmin: formulario.get("esSuperAdmin") === "on",
            })
            if (responder(res)) cerrar()
        })
    }

    function cambiarEstado() {
        if (!dialogo || dialogo.tipo === "agregar") return
        const { admin, tipo } = dialogo
        startTransition(async () => {
            const res = tipo === "desactivar"
                ? await desactivarAdminAction(admin.id, motivo)
                : await reactivarAdminAction(admin.id, motivo)
            if (responder(res)) cerrar()
        })
    }

    function reenviar(admin: AdminDeLaLista) {
        startTransition(async () => {
            responder(await reenviarEnlaceAdminAction(admin.id))
        })
    }

    const cambiando = dialogo && dialogo.tipo !== "agregar" ? dialogo : null

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-2">
                <h2 className="text-lg font-bold text-gray-900">Administradores</h2>
                <Button type="button" size="sm" onClick={() => setDialogo({ tipo: "agregar" })}>
                    <UserPlus className="w-4 h-4" /> Agregar admin
                </Button>
            </div>

            <ul className="divide-y divide-gray-100 overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
                {admins.map((admin) => (
                    <li key={admin.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                        <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-2 font-bold text-gray-900">
                                <span className="break-words">{admin.nombre}</span>
                                {admin.esSuperAdmin && (
                                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-700">SuperAdmin</span>
                                )}
                                {admin.esUnoMismo && <span className="text-xs font-medium text-gray-400">(tú)</span>}
                            </p>
                            <p className="break-all text-xs text-gray-500">{admin.correo}</p>
                            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                                <span className={`rounded-full border px-2 py-0.5 font-semibold ${COLOR_ESTADO[admin.estado]}`}>
                                    {ETIQUETA_ESTADO[admin.estado]}
                                </span>
                                {admin.cambioAt && <span>{formatearInstante(admin.cambioAt, "fechaHora")}</span>}
                            </p>
                            {admin.motivo && <p className="mt-1 break-words text-xs text-gray-500">Motivo: {admin.motivo}</p>}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2">
                            {admin.estado === "SIN_CONTRASENA" && (
                                <Button type="button" variant="outline" size="sm" disabled={pendiente} onClick={() => reenviar(admin)}>
                                    <Mail className="w-4 h-4" /> Reenviar enlace
                                </Button>
                            )}
                            {admin.estado !== "DESACTIVADO" && !admin.esUnoMismo && (
                                <Button type="button" variant="outline" size="sm" disabled={pendiente}
                                    className="text-red-600 hover:text-red-700" onClick={() => setDialogo({ tipo: "desactivar", admin })}>
                                    <ShieldOff className="w-4 h-4" /> Desactivar
                                </Button>
                            )}
                            {admin.estado === "DESACTIVADO" && (
                                <Button type="button" variant="outline" size="sm" disabled={pendiente} onClick={() => setDialogo({ tipo: "reactivar", admin })}>
                                    <ShieldCheck className="w-4 h-4" /> Reactivar
                                </Button>
                            )}
                        </div>
                    </li>
                ))}
            </ul>

            <Dialog open={dialogo?.tipo === "agregar"} onOpenChange={(abierto) => { if (!abierto && !pendiente) cerrar() }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Agregar admin</DialogTitle>
                        <DialogDescription>
                            Le enviaremos un enlace para crear su contraseña. Vence en 24 horas.
                        </DialogDescription>
                    </DialogHeader>
                    {/* onSubmit y no `action`: con `action`, React limpia el formulario aunque el servidor lo rechace */}
                    <form onSubmit={(evento) => { evento.preventDefault(); agregar(new FormData(evento.currentTarget)) }} className="space-y-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="admin-correo">Correo institucional</Label>
                            <Input id="admin-correo" name="correo" type="email" required placeholder="nombre@utchetumal.edu.mx" autoComplete="off" />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="admin-nombre">Nombre</Label>
                            <Input id="admin-nombre" name="nombre" required maxLength={80} />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="admin-paterno">Apellido paterno</Label>
                                <Input id="admin-paterno" name="apellidoPaterno" required maxLength={80} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="admin-materno">Apellido materno (opcional)</Label>
                                <Input id="admin-materno" name="apellidoMaterno" maxLength={80} />
                            </div>
                        </div>
                        <div className="flex items-start gap-2 rounded-xl border border-gray-100 bg-gray-50 p-3">
                            <Checkbox id="admin-super" name="esSuperAdmin" className="mt-0.5" />
                            <Label htmlFor="admin-super" className="text-sm font-normal leading-snug text-gray-700">
                                Es superadmin: puede agregar, desactivar y reactivar admins.
                            </Label>
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={cerrar} disabled={pendiente}>Cancelar</Button>
                            <Button type="submit" disabled={pendiente}>
                                {pendiente && <Loader2 className="w-4 h-4 animate-spin" />} Agregar y enviar enlace
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={cambiando !== null} onOpenChange={(abierto) => { if (!abierto && !pendiente) cerrar() }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{cambiando?.tipo === "desactivar" ? "Desactivar admin" : "Reactivar admin"}</DialogTitle>
                        <DialogDescription>
                            {cambiando?.tipo === "desactivar"
                                ? `${cambiando.admin.nombre} ya no podrá entrar y sus sesiones abiertas se cierran al instante. Lo que hizo se conserva.`
                                : `${cambiando?.admin.nombre ?? ""} podrá volver a entrar.`}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="admin-motivo">Motivo</Label>
                        <textarea
                            id="admin-motivo"
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value)}
                            maxLength={MAX_MOTIVO}
                            rows={3}
                            className="w-full rounded-xl border border-gray-200 p-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                        <p className="text-right text-xs text-gray-400">{motivo.length}/{MAX_MOTIVO}</p>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={cerrar} disabled={pendiente}>Cancelar</Button>
                        <Button type="button" onClick={cambiarEstado} disabled={pendiente || !motivo.trim()}
                            variant={cambiando?.tipo === "desactivar" ? "destructive" : "default"}>
                            {pendiente && <Loader2 className="w-4 h-4 animate-spin" />}
                            {cambiando?.tipo === "desactivar" ? "Desactivar" : "Reactivar"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
