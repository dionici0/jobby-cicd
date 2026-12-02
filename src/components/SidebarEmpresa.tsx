"use client";

import { enviarSolicitudVerificacion } from "@/actions/perfilEmpresa";
import EtiquetaBeta from "@/components/comunidad/EtiquetaBeta";
import { debeMostrarBarraProgreso, empresaAprobada } from "@/lib/perfilEmpresa";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Award, UserCog } from "lucide-react";
import { ModalSalir } from "./ModalSalir";

interface SidebarEmpresaProps {
    perfil?: {
        nombre_comercial: string;
        nombre_contacto: string;
        cargo_contacto: string;
        ubicacion: string | null;
        progreso: number;
        faltantes?: string[];
        faltantesAlerta?: string[];
        logoUrl?: string | null;
        estatus: "SIN_ENVIAR" | "PENDIENTE" | "REQUIERE_CAMBIOS" | "APROBADA" | "RECHAZADA" | "SUSPENDIDA";
    };
    onClose?: () => void;
    /**
     * Interruptores del chat, la comunidad y las acreditaciones (RN-GEN-01, DEC-090): apagados, «Mensajes», «Comunidad»
     * y «Acreditaciones» no aparecen.
     */
    funciones?: { chat: boolean; comunidad: boolean; acreditaciones: boolean };
}

export default function SidebarEmpresa({ perfil, onClose, funciones = { chat: false, comunidad: false, acreditaciones: false } }: SidebarEmpresaProps) {
    const pathname = usePathname();
    const [enviando, setEnviando] = useState(false);
    const [modalSalir, setModalSalir] = useState(false);

    const handleEnviarSolicitud = async () => {
        setEnviando(true);
        const idCarga = toast.loading("Enviando solicitud de verificación...");
        const result = await enviarSolicitudVerificacion();

        if (result?.error) {
            toast.dismiss(idCarga);
            toast.error(result.error);
        } else {
            toast.dismiss(idCarga);
            toast.success("¡Solicitud enviada! El equipo de la UTCH revisará tu cuenta.");
        }
        setEnviando(false);
    };

    // Colores del badge según estatus
    const estatusConfig = {
        SIN_ENVIAR: { text: "Perfil sin enviar", color: "text-gray-500" },
        PENDIENTE: { text: "En revisión", color: "text-amber-600" },
        REQUIERE_CAMBIOS: { text: "Corrección requerida", color: "text-orange-600" },
        APROBADA: { text: "Cuenta verificada", color: "text-emerald-600" },
        RECHAZADA: { text: "Solicitud rechazada", color: "text-red-600" },
        SUSPENDIDA: { text: "Cuenta suspendida", color: "text-red-800" },
    };

    const estatusActual = perfil ? estatusConfig[perfil.estatus] : null;
    const mostrarBarra = perfil && debeMostrarBarraProgreso(perfil.estatus) && perfil.progreso < 100;
    const aprobada = perfil && empresaAprobada(perfil.estatus);

    return (
        <>
            <aside className="flex flex-col w-80 bg-white border-r border-gray-200 h-screen sticky top-0 rounded-r-[20px] drop-shadow-sm z-40 overflow-y-auto no-scrollbar">
            <div className="p-6 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold italic text-xs shadow-xs">UT</div>
                    <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-indigo-700 text-xl tracking-tight">Joby</span>
                        <span className="text-xs text-slate-500 font-medium">· UT Chetumal</span>
                    </div>
                    <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider bg-indigo-50 px-2 py-0.5 rounded-full ml-1">Empresa</span>
                </div>
                {onClose && (
                    <button onClick={onClose} className="md:hidden text-gray-400 hover:text-gray-600">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                )}
            </div>

            {/* Información del Perfil */}
            <div className="px-6 pb-6 border-b border-gray-100 flex flex-col items-center">

                {/* Avatar */}
                <div className="w-20 h-20 bg-gradient-to-br from-violet-50 to-violet-100 rounded-full mb-4 flex items-center justify-center border-4 border-white shadow-sm relative">
                    {perfil?.logoUrl ? (
                        <img src={perfil.logoUrl} alt="Logo empresa" className="w-full h-full rounded-full object-cover" />
                    ) : (
                        <span className="text-2xl text-violet-700 font-bold">
                            {perfil ? perfil.nombre_comercial.charAt(0) : "E"}
                        </span>
                    )}
                    {/* Badge de estado */}
                    <div className={`absolute bottom-0 right-0 w-4 h-4 border-2 border-white rounded-full z-10 ${
                        perfil?.estatus === "APROBADA" ? 'bg-emerald-500' :
                        perfil?.estatus === "PENDIENTE" ? 'bg-amber-400' :
                        perfil?.estatus === "REQUIERE_CAMBIOS" ? 'bg-orange-400' :
                        perfil?.estatus === "RECHAZADA" || perfil?.estatus === "SUSPENDIDA" ? 'bg-red-400' :
                        'bg-gray-300'
                    }`} title={estatusActual?.text || ""}></div>
                </div>

                <h3 className="font-bold text-gray-800 text-center text-lg leading-tight">
                    {perfil ? perfil.nombre_comercial : "Cargando..."}
                </h3>
                <p className="text-xs font-medium text-violet-700/80 text-center mt-1.5 px-2">
                    {perfil ? perfil.cargo_contacto : "Cargando datos"}
                </p>

                {/* Datos de la empresa */}
                {perfil && (
                    <div className="w-full mt-5 bg-gray-50 rounded-2xl p-4 space-y-3.5 border border-gray-100/50">
                        
                        {/* Contacto */}
                        <div className="flex items-start gap-3 text-xs">
                            <svg className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                            <span className="font-medium text-gray-700">{perfil.nombre_contacto}</span>
                        </div>

                        {/* Ubicación */}
                        <div className="flex items-start gap-3 text-xs">
                            <svg className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                            <span className={perfil.ubicacion ? "font-medium text-gray-700" : "italic text-gray-400"}>
                                {perfil.ubicacion || "Ubicación pendiente"}
                            </span>
                        </div>

                        {/* Estado verificación */}
                        <div className="flex items-start gap-3 text-xs">
                            <svg className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                            <span className={`font-medium ${estatusActual?.color}`}>
                                {estatusActual?.text}
                            </span>
                        </div>
                    </div>
                )}

                {/* Progreso: barra solo en onboarding / correcciones */}
                {mostrarBarra && (
                    <div className="w-full mt-6 px-1.5">
                        <div className="flex justify-between items-end text-xs mb-2">
                            <span className="text-gray-500 font-medium tracking-tight">Completar perfil</span>
                            <span className="text-violet-600 font-black">{perfil.progreso}%</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden flex mb-2">
                            <div className="bg-gradient-to-r from-violet-400 to-violet-600 h-2 rounded-full transition-all duration-1000 ease-out relative" style={{ width: `${perfil.progreso}%` }}>
                                <div className="absolute top-0 right-0 bottom-0 w-4 bg-white/30 blur-[2px]"></div>
                            </div>
                        </div>
                        {perfil.faltantes && perfil.faltantes.length > 0 ? (
                            <div className="mt-3 bg-red-50/50 p-2.5 rounded-lg border border-red-100/50">
                                <p className="text-[10px] text-red-800 font-semibold mb-1.5 flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3" />
                                    Te falta por completar:
                                </p>
                                <ul className="text-[10px] text-red-600/90 list-disc list-inside space-y-0.5 ml-1">
                                    {perfil.faltantes.map((falta, i) => (
                                        <li key={i}>{falta}</li>
                                    ))}
                                </ul>
                            </div>
                        ) : (
                            <p className="text-[10px] text-gray-400 text-center">Un perfil completo genera más confianza en los candidatos.</p>
                        )}
                    </div>
                )}

                {/* Al 100%: Botón de enviar solicitud o estado */}
                {perfil && perfil.progreso === 100 && perfil.estatus === "SIN_ENVIAR" && (
                    <button
                        onClick={handleEnviarSolicitud}
                        disabled={enviando}
                        className="w-full mt-6 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                        {enviando ? "Enviando..." : "Enviar Solicitud"}
                    </button>
                )}
                {perfil && perfil.progreso === 100 && perfil.estatus === "REQUIERE_CAMBIOS" && (
                    <button
                        onClick={handleEnviarSolicitud}
                        disabled={enviando}
                        className="w-full mt-6 px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                        {enviando ? "Enviando..." : "Reenviar Solicitud"}
                    </button>
                )}
                {perfil && perfil.estatus === "PENDIENTE" && (
                    <div className="w-full mt-6 px-1.5 flex items-center justify-center gap-1.5 text-amber-600 bg-amber-50 py-2.5 rounded-xl border border-amber-100">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        <span className="text-xs font-bold tracking-tight">Solicitud Enviada</span>
                    </div>
                )}
                {perfil && (perfil.estatus === "RECHAZADA" || perfil.estatus === "SUSPENDIDA") && (
                    <div className="w-full mt-6 px-1.5 flex items-center justify-center gap-1.5 text-red-600 bg-red-50 py-2.5 rounded-xl border border-red-100">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                        <span className="text-xs font-bold tracking-tight">{estatusActual?.text}</span>
                    </div>
                )}
                {aprobada && (
                    <div className="w-full mt-6 px-1.5 space-y-2">
                        <div className="flex items-center justify-center gap-1.5 text-emerald-600 bg-emerald-50 py-2 rounded-xl border border-emerald-100">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span className="text-xs font-bold tracking-tight">Cuenta Verificada</span>
                        </div>
                        {perfil.faltantesAlerta && perfil.faltantesAlerta.length > 0 && (
                            <div className="bg-amber-50/80 p-2.5 rounded-lg border border-amber-100/80">
                                <p className="text-[10px] text-amber-900 font-semibold mb-1.5 flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    Tu perfil necesita atención:
                                </p>
                                <ul className="text-[10px] text-red-600/90 list-disc list-inside space-y-0.5 ml-1">
                                    {perfil.faltantesAlerta.map((falta, i) => (
                                        <li key={i}>{falta}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Navegación */}
            <nav className="flex-1 p-4 space-y-1.5 mt-2">
                <Link href="/empresa/inicio" className={`flex items-center gap-3 p-3.5 rounded-xl font-medium transition-all ${pathname === '/empresa/inicio' ? 'text-violet-800 bg-violet-50 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50 group'}`}>
                    <svg className={`w-5 h-5 ${pathname === '/empresa/inicio' ? 'text-violet-600' : 'text-gray-400 group-hover:text-gray-600 transition-colors'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                    Inicio
                </Link>

                <Link href="/empresa/perfil-empresa" className={`flex items-center gap-3 p-3.5 rounded-xl font-medium transition-all ${pathname?.startsWith('/empresa/perfil-empresa') ? 'text-violet-800 bg-violet-50 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50 group'}`}>
                    <svg className={`w-5 h-5 ${pathname?.startsWith('/empresa/perfil-empresa') ? 'text-violet-600' : 'text-gray-400 group-hover:text-gray-600 transition-colors'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                    Perfil Empresarial
                </Link>

                <Link href="/empresa/vacantes" className={`flex items-center gap-3 p-3.5 rounded-xl font-medium transition-all ${pathname === '/empresa/vacantes' ? 'text-violet-800 bg-violet-50 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50 group'}`}>
                    <svg className={`w-5 h-5 ${pathname === '/empresa/vacantes' ? 'text-violet-600' : 'text-gray-400 group-hover:text-gray-600 transition-colors'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                    Mis Vacantes
                </Link>

                {funciones.comunidad && <Link href="/empresa/comunidad" className={`flex items-center gap-3 p-3.5 rounded-xl font-medium transition-all ${pathname === '/empresa/comunidad' ? 'text-violet-800 bg-violet-50 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50 group'}`}>
                    <svg className={`w-5 h-5 ${pathname === '/empresa/comunidad' ? 'text-violet-600' : 'text-gray-400 group-hover:text-gray-600 transition-colors'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                    Comunidad
                    <EtiquetaBeta className="ml-auto" />
                </Link>}

                {funciones.acreditaciones && <Link href="/empresa/experiencias" className={`flex items-center gap-3 p-3.5 rounded-xl font-medium transition-all ${pathname?.startsWith('/empresa/experiencias') ? 'text-violet-800 bg-violet-50 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50 group'}`}>
                    <Award className={`w-5 h-5 ${pathname?.startsWith('/empresa/experiencias') ? 'text-violet-600' : 'text-gray-400 group-hover:text-gray-600 transition-colors'}`} />
                    Acreditaciones
                </Link>}


                {funciones.chat && <Link href="/empresa/mensajes" className={`flex items-center gap-3 p-3.5 rounded-xl font-medium transition-all ${pathname?.startsWith('/empresa/mensajes') ? 'text-violet-800 bg-violet-50 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50 group'}`}>
                    <svg className={`w-5 h-5 ${pathname?.startsWith('/empresa/mensajes') ? 'text-violet-600' : 'text-gray-400 group-hover:text-gray-600 transition-colors'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                    Mensajes
                </Link>}

                {/* RN-EMP-16: el correo de la cuenta y su cambio */}
                <Link href="/empresa/cuenta" className={`flex items-center gap-3 p-3.5 rounded-xl font-medium transition-all ${pathname?.startsWith('/empresa/cuenta') ? 'text-violet-800 bg-violet-50 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50 group'}`}>
                    <UserCog className={`w-5 h-5 ${pathname?.startsWith('/empresa/cuenta') ? 'text-violet-600' : 'text-gray-400 group-hover:text-gray-600 transition-colors'}`} />
                    Cuenta
                </Link>
            </nav>

            {/* Cerrar Sesión */}
            <div className="p-4 border-t border-gray-100">
                <button onClick={() => setModalSalir(true)} className="w-full flex items-center justify-center gap-2 p-3 text-red-600 hover:bg-red-50 rounded-xl font-medium transition-colors">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                    Cerrar sesión
                </button>
            </div>
        </aside>

        <ModalSalir open={modalSalir} onClose={() => setModalSalir(false)} />
        </>
    );
}
