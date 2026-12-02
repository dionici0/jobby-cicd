"use client"

import { useState } from "react"
import { CheckCircle2, AlertTriangle, XCircle, MessagesSquare, CheckCircle, ShieldAlert, MailWarning, Download, FileCheck2 } from "lucide-react"
import { aprobarEmpresa, rechazarEmpresa, solicitarCorreccion, reactivarEmpresa, revisarConstanciaFiscal, enviarCambioDesdeAprobada } from "@/actions/adminEmpresas"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import type { EstatusEmpresa, Prisma } from "@prisma/client"
import { formatearInstante } from "@/lib/fechasChetumal"
import type { AccionesAdminEmpresa } from "@/lib/transicionesEmpresa"
import { MAX_CARACTERES_ASUNTO_REVISION, MAX_CARACTERES_MOTIVO_REVISION } from "@/lib/empresas/textosRevision"

// PM, 2026-11-29: suspender y levantar la suspensión están en «Sanciones» (`SancionesEmpresaAdmin`); aquí queda el
// dictamen de la solicitud. Qué decir cuando no hay nada que dictaminar (textos provisionales).
const PARA_SACARLA = "Para sacarla de Joby, usa «Sanciones».";
const SIN_DICTAMEN: Partial<Record<EstatusEmpresa, string>> = {
    SIN_ENVIAR: `Todavía no envía su solicitud. ${PARA_SACARLA}`,
    REQUIERE_CAMBIOS: `Está corrigiendo su solicitud: podrás dictaminarla cuando la reenvíe. ${PARA_SACARLA}`,
    SUSPENDIDA: "Está suspendida: para levantar la suspensión o desactivar su cuenta, usa «Sanciones».",
};

type EmpresaRevision = Prisma.EmpresaGetPayload<{
    include: {
        usuario: { select: { correo: true } };
        // HZ-36 (KAN-47): solo el nombre del admin en la fecha, no su registro
        comunicaciones: { select: { id: true; asunto: true; mensaje: true; tipo: true; createdAt: true; adminNombre: true } };
    };
}>;

interface RevisionWizardClientProps {
    empresa: EmpresaRevision;
    enlaces: Record<string, string>;
    constanciaFiscal: {
        disponible: boolean;
        resultado: "PENDIENTE" | "VALIDADA" | "CORRECCION_REQUERIDA" | null;
        subidaAt: string | null;
        revisadaAt: string | null;
        /** DEC-092: la última validada, que se conserva mientras exista la cuenta; `null` si no hay. */
        validada?: { subidaAt: string; revisadaAt: string | null } | null;
    };
    /** RN-ADM-03: lo que el servidor acepta en el estado actual (`accionesAdminEmpresa`). */
    acciones: AccionesAdminEmpresa;
    /** RN-EMP-03: lo que falta para poder aprobar; vacío si ya se puede. */
    faltantesAprobar: string[];
    /** Con la cuenta desactivada no se reabre la solicitud: primero se reactiva la cuenta (DEC-091). */
    cuentaDesactivada?: boolean;
}

export default function RevisionWizardClient({ empresa, enlaces, constanciaFiscal, acciones, faltantesAprobar, cuentaDesactivada = false }: RevisionWizardClientProps) {
    const [tabActivo, setTabActivo] = useState(1);
    const router = useRouter();
    
    // Estados para modales
    const [modalCorreccion, setModalCorreccion] = useState(false);
    const [modalRechazo, setModalRechazo] = useState(false);
    const [modalAprobar, setModalAprobar] = useState(false);
    const [modalReabrir, setModalReabrir] = useState(false);
    const [modalCambioPostAprobada, setModalCambioPostAprobada] = useState(false);
    const [modalDiscrepancia, setModalDiscrepancia] = useState(false);
    const [pedirCsfNueva, setPedirCsfNueva] = useState(false);
    const [loading, setLoading] = useState(false);

    // Forms
    const [asunto, setAsunto] = useState("");
    const [mensaje, setMensaje] = useState("");

    const tabsDef = [
        { id: 1, label: "Info General", completed: !!empresa.descripcion && !!empresa.nombre_comercial },
        { id: 2, label: "Docs Legales", completed: !!empresa.rfc && !!empresa.razon_social && constanciaFiscal.resultado === "VALIDADA" },
        { id: 3, label: "Reclutador", completed: !!empresa.nombre && !!empresa.cargo_contacto && empresa.contactoAutorizado }
    ];

    // Funciones Actions
    const handleAprobar = async () => {
        setLoading(true);
        const loadId = toast.loading("Aprobando empresa...");
        const result = await aprobarEmpresa(empresa.id);
        
        if (result?.error) toast.error(result.error);
        else {
            toast.success("Empresa Aprobada Exitosamente");
            setModalAprobar(false);
            router.refresh();
        }
        toast.dismiss(loadId);
        setLoading(false);
    };

    const handleCorreccion = async () => {
        if (!asunto || !mensaje) return toast.error("Por favor llena todos los campos del correo");
        
        setLoading(true);
        const loadId = toast.loading("Enviando solicitud de corrección...");
        const result = await solicitarCorreccion(empresa.id, asunto, mensaje);
        
        if (result?.error) toast.error(result.error);
        else {
            toast.success("Correo enviado. Estatus cambiado a REQUIERE CAMBIOS.");
            setModalCorreccion(false);
            setMensaje(""); setAsunto("");
            router.refresh();
        }
        toast.dismiss(loadId);
        setLoading(false);
    };

    const handleRechazar = async () => {
        if (!mensaje) return toast.error("El motivo de rechazo es obligatorio para el expediente.");
        
        setLoading(true);
        const loadId = toast.loading("Rechazando empresa...");
        const result = await rechazarEmpresa(empresa.id, mensaje);
        
        if (result?.error) toast.error(result.error);
        else {
            toast.success("Empresa rechazada. La escuela puede reabrirla después con «Reabrir solicitud».");
            setModalRechazo(false);
            setMensaje("");
            router.refresh();
        }
        toast.dismiss(loadId);
        setLoading(false);
    };

    // RN-EMP-10 (DEC-022): reabrir una solicitud rechazada; la deja en «Requiere cambios»
    const handleReabrir = async () => {
        if (!mensaje.trim()) return toast.error("Indica el motivo para la empresa.");
        setLoading(true);
        const loadId = toast.loading("Reabriendo la solicitud...");
        const result = await reactivarEmpresa(empresa.id, mensaje);
        if (result?.error) toast.error(result?.error);
        else {
            toast.success("Listo: la empresa pasó a «Requiere cambios».");
            setModalReabrir(false);
            setMensaje("");
            router.refresh();
        }
        toast.dismiss(loadId);
        setLoading(false);
    };

    const handleSolicitarCambioPostAprobacion = async () => {
        if (!mensaje.trim()) return toast.error("Detalla al menos qué debe corregir la empresa.");
        setLoading(true);
        const loadId = toast.loading("Pidiendo nuevos cambios...");
        const result = await enviarCambioDesdeAprobada(empresa.id, mensaje, pedirCsfNueva);
        if (result?.error) {
            toast.error(result?.error);
        } else {
            toast.success("La empresa pasó a «Requiere cambios».");
            // HZ-55: el modal se cierra al confirmar
            setModalCambioPostAprobada(false);
            setMensaje("");
            setPedirCsfNueva(false);
            router.refresh();
        }
        toast.dismiss(loadId);
        setLoading(false);
    };

    const handleRevisionConstancia = async (coincide: boolean) => {
        // RN-EMP-18 (DEC-020): la discrepancia exige escribir qué no coincide
        if (!coincide && !mensaje.trim()) return toast.error("Escribe qué no coincide en la constancia.");
        setLoading(true);
        const loadId = toast.loading("Registrando revisión de la constancia...");
        const result = await revisarConstanciaFiscal(empresa.id, coincide, coincide ? undefined : mensaje);
        toast.dismiss(loadId);

        if (result?.error) {
            toast.error(result.error);
        } else {
            toast.success(coincide
                ? "Constancia validada: se conserva como la última validada."
                : "Discrepancia registrada: la empresa pasó a «Requiere cambios» y recibió el motivo.");
            setModalDiscrepancia(false);
            setMensaje("");
            router.refresh();
        }

        setLoading(false);
    };

    const constanciaFiscalValidada = constanciaFiscal.resultado === "VALIDADA";
    const puedeReabrir = empresa.estatus_verificacion === "RECHAZADA" && acciones.reactivarHacia !== null && !cuentaDesactivada;
    const sinDictamen = !puedeReabrir && !acciones.pedirCambiosAprobada && !acciones.aprobar;

    return (
        <div className="flex flex-col lg:flex-row gap-8">
            {/* Columna Principal: Wizard */}
            <div className="flex-1 min-w-0 space-y-6">
                
                {/* Cabecera Wizard (Tabs Nav) */}
                <div className="bg-white p-2 flex flex-wrap lg:flex-nowrap items-center gap-2 rounded-2xl border border-gray-100 shadow-sm">
                    {tabsDef.map((tab, idx) => (
                        <div key={tab.id} className="flex items-center flex-1">
                            <button
                                onClick={() => setTabActivo(tab.id)}
                                className={`flex-1 py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-sm font-bold transition-all ${
                                    tabActivo === tab.id 
                                        ? "bg-primary text-white shadow-sm shadow-primary/20" 
                                        : "bg-transparent text-gray-500 hover:bg-gray-50"
                                }`}
                            >
                                <span className={`flex items-center justify-center w-5 h-5 rounded-full text-[10px] ${tabActivo === tab.id ? 'bg-white/20' : 'bg-gray-100'}`}>
                                    {tab.id}
                                </span>
                                {tab.label}
                                {tab.completed && tabActivo !== tab.id && <CheckCircle2 className="w-4 h-4 text-emerald-500 ml-1" />}
                            </button>
                            {idx < tabsDef.length - 1 && <div className="hidden lg:block w-4 border-t-2 border-dashed border-gray-200 mx-2"></div>}
                        </div>
                    ))}
                </div>

                {/* Contenido Visual del Tab Actual */}
                <div className="bg-white rounded-3xl p-8 border border-gray-100 shadow-sm min-h-[400px]">
                    {tabActivo === 1 && (
                        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                           <h2 className="text-xl font-bold text-gray-900 border-b border-gray-100 pb-4">Información Pública Visual</h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                               <div>
                                   <p className="text-sm text-gray-400 mb-1">Nombre Comercial</p>
                                   <p className="font-semibold text-gray-800 text-lg">{empresa.nombre_comercial}</p>
                                   
                                   <p className="text-sm text-gray-400 mb-1 mt-6">Sitio Web</p>
                                   <p className="font-semibold text-gray-800">{empresa.sitio_web ? <a href={empresa.sitio_web || ''} target="_blank" className="text-indigo-600 hover:underline">{empresa.sitio_web}</a> : "N/A"}</p>
                                   
                                   <p className="text-sm text-gray-400 mb-1 mt-6">Enlaces de Referencia</p>
                                   <div className="flex gap-2 mt-2">
                                        {enlaces.linkedin && <span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded text-xs font-bold">LinkedIn</span>}
                                        {enlaces.facebook && <span className="bg-blue-50 text-blue-700 px-3 py-1 rounded text-xs font-bold">Facebook</span>}
                                        {!enlaces.linkedin && !enlaces.facebook && <span className="text-sm italic text-gray-400">Sin enlaces extra</span>}
                                   </div>
                               </div>
                               <div>
                                   <p className="text-sm text-gray-400 mb-2">Descripción General</p>
                                   <div className="bg-gray-50 p-4 rounded-xl text-sm text-gray-700 leading-relaxed shadow-inner border border-gray-100">
                                       {empresa.descripcion || <span className="italic text-gray-400">No ha provisto descripción.</span>}
                                   </div>
                               </div>

                               {/* Galería de Fotografías */}
                               {empresa.fotos_empresa && empresa.fotos_empresa.length > 0 && (
                                   <div className="col-span-1 md:col-span-2 border-t border-gray-100 pt-6 mt-2">
                                       <p className="text-sm text-gray-400 mb-4 font-bold flex items-center gap-2">Galería Fotográfica Instalaciones</p>
                                       <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
                                           {empresa.fotos_empresa.map((fotoUrl: string, idx: number) => (
                                               <img key={idx} src={fotoUrl} alt={`Foto Galería ${idx+1}`} className="w-56 h-40 object-cover rounded-2xl border border-gray-200 shadow-sm shrink-0" />
                                           ))}
                                       </div>
                                   </div>
                               )}
                           </div>
                        </div>
                    )}

                    {tabActivo === 2 && (
                        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                           <h2 className="text-xl font-bold text-gray-900 border-b border-gray-100 pb-4">Documentación Fiscal y Legal</h2>
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                               <div>
                                   <p className="text-sm text-gray-400 mb-1">Razón Social</p>
                                   <p className="font-semibold text-gray-800 text-lg">{empresa.razon_social || "PENDIENTE"}</p>
                                   
                                   <p className="text-sm text-gray-400 mb-1 mt-6">RFC Registrado</p>
                                   <div className="inline-block px-3 py-1 bg-gray-900 text-white font-mono rounded-lg tracking-wider text-sm shadow-sm">
                                       {empresa.rfc || "PENDIENTE"}
                                   </div>
                               </div>
                               <div>
                                   <p className="text-sm text-gray-400 mb-1">Ubicación Física</p>
                                   <p className="font-semibold text-gray-800">{[empresa.municipio, empresa.estado].filter(Boolean).join(", ") || "Sin ubicación"}</p>
                                </div>
                            </div>

                            <div className="border-t border-gray-100 pt-6 space-y-4">
                                <div>
                                    <h3 className="font-bold text-gray-900 flex items-center gap-2">
                                        <FileCheck2 className="w-4 h-4 text-primary" /> Constancia de Situación Fiscal
                                    </h3>
                                    <p className="text-sm text-gray-500 mt-1">
                                        Confirma que la razón social y RFC coinciden y que el documento fue emitido hace no más de 3 meses. Si coincide, se conserva como la última validada; si no, se elimina.
                                    </p>
                                </div>

                                {constanciaFiscal.disponible && empresa.estatus_verificacion === "PENDIENTE" ? (
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                        <a
                                            href={`/api/admin/empresas/${empresa.id}/constancia-fiscal`}
                                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50"
                                        >
                                            <Download className="w-4 h-4" /> Descargar PDF privado
                                        </a>
                                        <span className="text-xs text-gray-500">
                                            Cargada{constanciaFiscal.subidaAt ? ` el ${formatearInstante(constanciaFiscal.subidaAt, "numerica")}` : ""}.
                                        </span>
                                    </div>
                                ) : constanciaFiscal.disponible ? (
                                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                        La constancia está cargada. El expediente aún no se ha enviado para revisión.
                                    </p>
                                ) : constanciaFiscalValidada ? (
                                    <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                                        Constancia validada{constanciaFiscal.revisadaAt ? ` el ${formatearInstante(constanciaFiscal.revisadaAt, "numerica")}` : ""}.
                                    </p>
                                ) : empresa.estatus_verificacion === "PENDIENTE" ? (
                                    // RN-EMP-13: en revisión la empresa no puede subirla; la salida es regresarla a correcciones
                                    <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                                        No hay una constancia para revisar y la empresa no puede subirla mientras está en revisión. Usa «Prevenir / Regresar» para pedírsela.
                                    </p>
                                ) : constanciaFiscal.resultado === "CORRECCION_REQUERIDA" ? (
                                    <p className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
                                        Se registró una discrepancia en la última constancia; la empresa debe subir una nueva antes de reenviar su solicitud.
                                    </p>
                                ) : (
                                    <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                                        La empresa aún no ha cargado la constancia fiscal.
                                    </p>
                                )}

                                {/* DEC-092: la última validada se conserva y se descarga. Pedir otra es manual, con «Solicitar nuevos cambios» */}
                                {constanciaFiscal.validada && (
                                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="text-sm">
                                            <p className="font-semibold text-gray-800">Última constancia validada</p>
                                            <p className="text-gray-600">
                                                Subida el {formatearInstante(constanciaFiscal.validada.subidaAt, "numerica")}
                                                {constanciaFiscal.validada.revisadaAt && ` · validada el ${formatearInstante(constanciaFiscal.validada.revisadaAt, "numerica")}`}
                                            </p>
                                        </div>
                                        <a
                                            href={`/api/admin/empresas/${empresa.id}/constancia-fiscal?version=validada`}
                                            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50"
                                        >
                                            <Download className="w-4 h-4" /> Descargar la validada
                                        </a>
                                    </div>
                                )}

                                {constanciaFiscal.disponible && empresa.estatus_verificacion === "PENDIENTE" && (
                                    <div className="flex flex-col sm:flex-row gap-3">
                                        <button
                                            type="button"
                                            onClick={() => handleRevisionConstancia(true)}
                                            disabled={loading}
                                            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                        >
                                            Datos coinciden y CSF tiene máximo 3 meses
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setMensaje(""); setModalDiscrepancia(true); }}
                                            disabled={loading}
                                            className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-bold text-orange-800 hover:bg-orange-100 disabled:opacity-50"
                                        >
                                            Registrar discrepancia
                                        </button>
                                    </div>
                                )}
                                {(!constanciaFiscalValidada || empresa.estatus_verificacion !== "PENDIENTE") && (
                                    <p className="text-xs text-gray-500">
                                        La aprobación se habilitará cuando el expediente esté enviado y la constancia tenga una revisión válida.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {tabActivo === 3 && (
                        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                           <h2 className="text-xl font-bold text-gray-900 border-b border-gray-100 pb-4">Datos del Reclutador (Gestor de Cuenta)</h2>
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                               <div className="min-w-0">
                                   <p className="text-sm text-gray-400 mb-1">Nombre y Apellidos</p>
                                   <p className="font-semibold text-gray-800 text-lg">{empresa.nombre} {empresa.apellidoPaterno} {empresa.apellidoMaterno}</p>
                                   
                                   <p className="text-sm text-gray-400 mb-1 mt-6">Cargo / Puesto</p>
                                   <p className="font-medium text-gray-600 bg-gray-50 border border-gray-100 py-1.5 px-3 rounded-lg inline-block">{empresa.cargo_contacto || "No especificado"}</p>
                               </div>
                               <div className="min-w-0">
                                   <p className="text-sm text-gray-400 mb-1">Teléfono Directo</p>
                                    <p className="font-semibold text-gray-800">{empresa.telefono_contacto || "Oculto"}</p>

                                    <p className="text-sm text-gray-400 mb-1 mt-6">Autorización para gestionar vacantes</p>
                                    <p className={`font-semibold ${empresa.contactoAutorizado ? "text-emerald-700" : "text-red-700"}`}>
                                        {empresa.contactoAutorizado
                                            ? `Confirmada${empresa.contactoAutorizadoAt ? ` el ${formatearInstante(empresa.contactoAutorizadoAt, "numerica")}` : ""}`
                                            : "No confirmada"}
                                    </p>

                                    <p className="text-sm text-gray-400 mb-1 mt-6">Correo de Contacto</p>
                                   {/* Un correo largo no tiene dónde cortarse: se parte para no salirse de la tarjeta */}
                                   <p className="font-semibold text-indigo-600 bg-indigo-50 border border-indigo-100 py-1.5 px-3 rounded-lg inline-block max-w-full break-all">
                                        {empresa.usuario?.correo || "No provisto"}
                                   </p>
                               </div>
                           </div>
                        </div>
                    )}
                </div>

                {/* Acciones de Revisión */}
                <div className="bg-white border border-gray-100 p-6 rounded-3xl shadow-sm flex flex-wrap gap-4 items-center justify-between">
                    <div>
                        <h3 className="text-gray-900 font-bold mb-1">Dictaminar Empresa</h3>
                        <p className="text-gray-500 text-xs">Selecciona el veredicto para habilitar la cuenta.</p>
                    </div>
                    
                    <div className="flex flex-wrap gap-3">
                        {puedeReabrir && (
                            <button 
                                onClick={() => { setMensaje(""); setModalReabrir(true); }} disabled={loading}
                                className="px-6 py-3 bg-gray-900 hover:bg-gray-800 text-white font-bold rounded-xl transition text-sm flex items-center gap-2"
                            >
                                Reabrir solicitud
                            </button>
                        )}

                        {acciones.pedirCambiosAprobada && (
                            <button
                                onClick={() => {
                                    setMensaje("");
                                    setPedirCsfNueva(false);
                                    setModalCambioPostAprobada(true);
                                }}
                                className="px-6 py-3 bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold rounded-xl transition text-sm flex items-center gap-2 border border-amber-100"
                            >
                                <MailWarning className="w-4 h-4" />
                                Solicitar nuevos cambios
                            </button>
                        )}

                        {acciones.pedirCorreccion && (
                            <button 
                                onClick={() => {
                                    setAsunto(""); setMensaje(""); 
                                    setModalCorreccion(true);
                                }}
                                className="px-6 py-3 bg-orange-50 hover:bg-orange-100 text-orange-600 font-bold rounded-xl transition text-sm flex items-center gap-2 border border-orange-100"
                            >
                                <AlertTriangle className="w-4 h-4" />
                                Prevenir / Regresar
                            </button>
                        )}

                        {acciones.rechazar && (
                            <button 
                                onClick={() => {
                                    setMensaje("");
                                    setModalRechazo(true);
                                }}
                                className="px-6 py-3 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-xl transition text-sm flex items-center gap-2 border border-red-100"
                            >
                                <XCircle className="w-4 h-4" />
                                Rechazar
                            </button>
                        )}

                        {acciones.aprobar && (
                            <button 
                                onClick={() => setModalAprobar(true)}
                                disabled={faltantesAprobar.length > 0}
                                className="px-8 py-3 bg-primary hover:bg-primary/90 text-white font-black rounded-xl transition text-sm flex items-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <CheckCircle className="w-5 h-5" />
                                Aprobar
                            </button>
                        )}

                        {sinDictamen && (
                            <p className="text-sm text-gray-500 max-w-sm">
                                {cuentaDesactivada
                                    ? "La cuenta está desactivada: para seguir con su solicitud, primero reactívala en «Sanciones»."
                                    : SIN_DICTAMEN[empresa.estatus_verificacion] ?? `No hay nada que dictaminar en este estado. ${PARA_SACARLA}`}
                            </p>
                        )}
                    </div>
                    {/* DEC-084: el rechazo es para la solicitud de registro. Texto provisional (fila 12) */}
                    {acciones.pedirCorreccion && !acciones.rechazar && (
                        <p className="w-full text-sm text-gray-500" role="note">
                            Esta empresa ya fue aprobada antes, así que no se rechaza: tiene vacantes y candidatos. Para sacarla, regrésala a correcciones y suspéndela, o desactiva su cuenta, en «Sanciones».
                        </p>
                    )}
                    {acciones.aprobar && faltantesAprobar.length > 0 && (
                        <div className="w-full rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
                            <p className="font-semibold">Para aprobar falta:</p>
                            <ul className="list-disc pl-5">
                                {faltantesAprobar.map((falta) => <li key={falta}>{falta}</li>)}
                            </ul>
                        </div>
                    )}
                </div>

            </div>

            {/* Columna Lateral: Historial Comunicación */}
            <div className="w-full lg:w-96 shrink-0">
                <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm sticky top-24 h-[calc(100vh-120px)] flex flex-col">
                    <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2">
                        <MessagesSquare className="w-5 h-5 text-primary" />
                        Historial de Ping-Pong
                    </h3>
                    <p className="text-xs text-gray-400 mb-6">Registro de correos y avisos emitidos.</p>

                    <div className="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar">
                        {empresa.comunicaciones.length === 0 ? (
                            <div className="text-center text-sm text-gray-400 py-10 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                Sin comunicaciones registradas aún.
                            </div>
                        ) : (
                            empresa.comunicaciones.map((com) => (
                                <div key={com.id} className="p-4 rounded-2xl bg-gray-50/50 border border-gray-100 relative pt-7">
                                    <span className={`absolute top-0 right-0 rounded-bl-xl rounded-tr-xl px-2 py-1 text-[9px] font-black tracking-wider uppercase
                                        ${com.tipo === "CORRECCION_DATOS" ? "bg-orange-100 text-orange-700" :
                                          com.tipo === "RECHAZO" ? "bg-red-100 text-red-700" :
                                          com.tipo === "SUSPENSION" ? "bg-gray-800 text-white" :
                                          "bg-primary/10 text-primary"}
                                    `}>
                                        {com.tipo.replace("_", " ")}
                                    </span>
                                    <p className="font-bold text-gray-800 text-sm mb-1 leading-tight">{com.asunto}</p>
                                    <p className="text-xs text-gray-500 leading-relaxed line-clamp-3">{com.mensaje}</p>

                                    <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
                                        <div className="flex items-center gap-1.5 text-[10px] font-medium text-gray-400">
                                            <div className="w-4 h-4 rounded-full bg-gray-200 flex items-center justify-center text-gray-600">{(com.adminNombre ?? "A").charAt(0)}</div>
                                            {com.adminNombre ?? "Un admin"}
                                        </div>
                                        <span className="text-[10px] text-gray-400 whitespace-nowrap">
                                            {formatearInstante(com.createdAt, "diaMes")}
                                        </span>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

            {/* MODAL SOLICITAR CORRECCIÓN */}
            {modalCorreccion && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-100 px-4 animate-in fade-in">
                    <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl relative">
                        <div className="w-16 h-16 bg-orange-100 text-orange-600 flex items-center justify-center rounded-2xl mb-6 shadow-inner mx-auto">
                            <MailWarning className="w-8 h-8" />
                        </div>
                        <h2 className="text-xl font-black text-center text-gray-900 mb-2">Solicitar Correcciones</h2>
                        <p className="text-gray-500 text-sm text-center mb-6">
                            Se enviará un correo a la empresa detallando qué datos legales o generales están mal. La empresa no será aprobada hasta que responda.
                        </p>
                        
                        <div className="space-y-4 mb-8">
                            <div>
                                <label className="text-xs font-bold text-gray-500 mb-1 block">Asunto del Correo</label>
                                <input 
                                    maxLength={MAX_CARACTERES_ASUNTO_REVISION}
                                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 outline-none transition"
                                    placeholder="Ej. Revisión de Documentación Legal UTCH"
                                    value={asunto} onChange={(e)=>setAsunto(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 mb-1 block">Cuerpo del Correo (Observaciones)</label>
                                <textarea maxLength={MAX_CARACTERES_MOTIVO_REVISION} 
                                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 outline-none min-h-[120px] resize-none transition"
                                    placeholder="Estimado equipo de recursos humanos, hemos notado que su RFC no coincide con la Razón Social colocada..."
                                    value={mensaje} onChange={(e)=>setMensaje(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <button onClick={() => setModalCorreccion(false)} className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition disabled:opacity-50" disabled={loading}>
                                Cancelar
                            </button>
                            <button onClick={handleCorreccion} className="flex-1 py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold transition shadow-sm shadow-orange-200 disabled:opacity-50" disabled={loading}>
                                {loading ? "Enviando..." : "Enviar Correo y Avisar"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL RECHAZO DEFINITIVO */}
            {modalRechazo && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-100 px-4 animate-in fade-in">
                    <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl relative">
                        <div className="absolute top-0 right-10 w-24 h-24 bg-red-100 rounded-full blur-2xl opacity-50 pointer-events-none"></div>
                        <div className="w-16 h-16 bg-red-100 text-red-600 flex items-center justify-center rounded-2xl mb-6 shadow-inner mx-auto relative z-10">
                            <XCircle className="w-8 h-8" />
                        </div>
                        <h2 className="text-xl font-black text-center text-gray-900 mb-2 relative z-10">Rechazar solicitud</h2>
                        <p className="text-gray-500 text-sm text-center mb-6 relative z-10">
                            ¿Por qué rechazas esta solicitud? La empresa verá el motivo en su panel y no podrá reenviarla.
                            Si después cambia la situación, la escuela puede reabrirla con «Reabrir solicitud».
                        </p>
                        
                        <div className="mb-8 relative z-10">
                            <textarea maxLength={MAX_CARACTERES_MOTIVO_REVISION} 
                                className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500/50 focus:border-red-500 outline-none min-h-[120px] resize-none transition"
                                placeholder="Motivo administrativo del rechazo..."
                                value={mensaje} onChange={(e)=>setMensaje(e.target.value)}
                            />
                        </div>

                        <div className="flex gap-3 relative z-10">
                            <button onClick={() => setModalRechazo(false)} className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition disabled:opacity-50" disabled={loading}>
                                Cancelar
                            </button>
                            <button onClick={handleRechazar} className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition shadow-sm shadow-red-200 disabled:opacity-50" disabled={loading}>
                                {loading ? "Procesando..." : "Confirmar Rechazo"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL APROBAR */}
            {modalAprobar && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-100 px-4 animate-in fade-in">
                    <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl relative">
                        <div className="absolute top-0 right-10 w-24 h-24 bg-emerald-100 rounded-full blur-2xl opacity-50 pointer-events-none"></div>
                        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 flex items-center justify-center rounded-2xl mb-6 shadow-inner mx-auto relative z-10">
                            <CheckCircle2 className="w-8 h-8" />
                        </div>
                        <h2 className="text-xl font-black text-center text-gray-900 mb-2 relative z-10">Aprobar Empresa</h2>
                        <p className="text-gray-500 text-sm text-center mb-8 relative z-10">
                            ¿Seguro que deseas aprobar esta empresa? Su información será pública, aparecerá verificada y podrá subir vacantes de empleo inmediatamente a la plataforma.
                        </p>
                        
                        <div className="flex gap-3 relative z-10">
                            <button onClick={() => setModalAprobar(false)} className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition disabled:opacity-50" disabled={loading}>
                                Cancelar
                            </button>
                            <button onClick={handleAprobar} className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition shadow-sm shadow-emerald-200 disabled:opacity-50" disabled={loading}>
                                {loading ? "Procesando..." : "Confirmar Aprobación"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL REABRIR SOLICITUD (RN-EMP-10, DEC-022) */}
            {modalReabrir && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-100 px-4 animate-in fade-in">
                    <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl relative">
                        <div className="absolute top-0 right-10 w-24 h-24 bg-blue-100 rounded-full blur-2xl opacity-50 pointer-events-none"></div>
                        <div className="w-16 h-16 bg-blue-100 text-blue-600 flex items-center justify-center rounded-2xl mb-6 mx-auto relative z-10">
                            <ShieldAlert className="w-8 h-8" />
                        </div>
                        <h2 className="text-xl font-black text-center text-gray-900 mb-2 relative z-10">Reabrir la solicitud</h2>
                        <p className="text-gray-500 text-sm text-center mb-6 relative z-10">
                            La empresa pasa a «Requiere cambios»: verá el motivo y deberá subir una constancia fiscal nueva antes de reenviar su solicitud.
                            {" "}Escribe el motivo: la empresa lo verá en su panel.
                        </p>

                        <textarea maxLength={MAX_CARACTERES_MOTIVO_REVISION}
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 outline-none min-h-[120px] resize-none transition relative z-10 mb-6"
                            placeholder="Motivo para reabrir la solicitud..."
                            value={mensaje}
                            onChange={(e) => setMensaje(e.target.value)}
                        />

                        <div className="flex gap-3 relative z-10">
                            <button onClick={() => { setModalReabrir(false); setMensaje(""); }} className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition disabled:opacity-50" disabled={loading}>
                                Cancelar
                            </button>
                            <button onClick={handleReabrir} className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition shadow-sm shadow-blue-200 disabled:opacity-50" disabled={loading}>
                                {loading ? "Procesando..." : "Sí, reabrir"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL DISCREPANCIA DE LA CSF (RN-EMP-18, DEC-020) */}
            {modalDiscrepancia && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-100 px-4 animate-in fade-in">
                    <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl relative">
                        <div className="w-16 h-16 bg-orange-100 text-orange-600 flex items-center justify-center rounded-2xl mb-6 mx-auto">
                            <FileCheck2 className="w-8 h-8" />
                        </div>
                        <h2 className="text-xl font-black text-center text-gray-900 mb-2">Registrar discrepancia</h2>
                        <p className="text-gray-500 text-sm text-center mb-6">
                            Escribe qué no coincide. La empresa pasará a «Requiere cambios», verá este motivo en su panel y recibirá un correo.
                        </p>
                        <textarea maxLength={MAX_CARACTERES_MOTIVO_REVISION}
                            aria-label="Qué no coincide"
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 outline-none min-h-[120px] resize-none transition mb-6"
                            placeholder="Ej. La razón social de la constancia no coincide con la registrada..."
                            value={mensaje}
                            onChange={(e) => setMensaje(e.target.value)}
                        />
                        <div className="flex gap-3">
                            <button onClick={() => { setModalDiscrepancia(false); setMensaje(""); }} className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition disabled:opacity-50" disabled={loading}>
                                Cancelar
                            </button>
                            <button onClick={() => handleRevisionConstancia(false)} className="flex-1 py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold transition disabled:opacity-50" disabled={loading || !mensaje.trim()}>
                                {loading ? "Registrando..." : "Registrar y regresar a correcciones"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL SOLICITAR CAMBIOS DESDE APROBADA */}
            {modalCambioPostAprobada && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-100 px-4 animate-in fade-in">
                    <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl relative">
                        <div className="absolute top-0 right-10 w-24 h-24 bg-amber-100 rounded-full blur-2xl opacity-50 pointer-events-none"></div>
                        <div className="w-16 h-16 bg-amber-100 text-amber-700 flex items-center justify-center rounded-2xl mb-6 mx-auto relative z-10">
                            <MailWarning className="w-8 h-8" />
                        </div>
                        <h2 className="text-xl font-black text-center text-gray-900 mb-2 relative z-10">Pedir nuevos cambios</h2>
                        <p className="text-gray-500 text-sm text-center mb-6 relative z-10">
                            La empresa volverá a «Requiere cambios» y verá el motivo en su panel. Sus vacantes abiertas se pausan: podrá rechazar candidatos o cerrar vacantes, pero no seleccionar. Su constancia fiscal sigue validada, salvo que marques la casilla o cambie su RFC o su razón social.
                        </p>

                        <textarea maxLength={MAX_CARACTERES_MOTIVO_REVISION}
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 outline-none min-h-[120px] resize-none transition relative z-10 mb-6"
                            placeholder="Motivo de los nuevos cambios..."
                            value={mensaje}
                            onChange={(e) => setMensaje(e.target.value)}
                        />
                        {/* PM, 2026-11-19 (DEC-021): otra CSF solo si la escuela la pide */}
                        <label className="flex items-start gap-2 text-sm text-gray-700 mb-6 relative z-10">
                            <input type="checkbox" className="mt-1 h-4 w-4" checked={pedirCsfNueva} onChange={(e) => setPedirCsfNueva(e.target.checked)} />
                            <span>Pedir también una constancia fiscal nueva</span>
                        </label>

                        <div className="flex gap-3 relative z-10">
                            <button onClick={() => { setModalCambioPostAprobada(false); setMensaje(""); }} className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition disabled:opacity-50" disabled={loading}>
                                Cancelar
                            </button>
                            <button onClick={handleSolicitarCambioPostAprobacion} className="flex-1 py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold transition shadow-sm shadow-amber-200 disabled:opacity-50" disabled={loading}>
                                {loading ? "Procesando..." : "Confirmar solicitud"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
