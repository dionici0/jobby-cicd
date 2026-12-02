// components/DashboardShellEmpresa.tsx
"use client";

import { useState } from "react";
import SidebarEmpresa from "./SidebarEmpresa";
import { NotificacionesBellRoot, NotificacionesBellButton } from "@/components/notificaciones/CampanaNotificaciones";

export default function DashboardShellEmpresa({ children, perfil, funciones = { chat: false, comunidad: false, acreditaciones: false } }: {
    children: React.ReactNode,
    perfil: any,
    /** Interruptores del chat, la comunidad y las acreditaciones (RN-GEN-01, DEC-090). */
    funciones?: { chat: boolean; comunidad: boolean; acreditaciones: boolean },
}) {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <div className="flex min-h-screen bg-gray-50">
            {/* Fondo oscuro cuando el menú está abierto en móvil */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/40 z-40 md:hidden transition-opacity"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* Contenedor del Sidebar con animación para móvil */}
            <div className={`fixed inset-y-0 left-0 z-50 transform ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:relative md:translate-x-0 transition duration-300 ease-in-out`}>
                <SidebarEmpresa perfil={perfil} funciones={funciones} onClose={() => setSidebarOpen(false)} />
            </div>

            <main className="flex-1 flex flex-col w-full md:w-auto min-w-0">
                {/* RN-NOT-08 (KAN-43): la campana de la empresa, en celular y en computadora */}
                <NotificacionesBellRoot rutaTodas="/empresa/notificaciones">
                {/* Header móvil */}
                <header className="md:hidden bg-white border-b border-gray-200 p-4 flex justify-between items-center sticky top-0 z-10 shadow-sm">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold italic text-xs shadow-xs">UT</div>
                        <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-indigo-700 text-xl tracking-tight">Joby</span>
                            <span className="text-xs text-slate-500 font-medium">· UT Chetumal</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        <NotificacionesBellButton />
                        <button onClick={() => setSidebarOpen(true)} className="text-gray-500 hover:bg-gray-100 p-2 rounded-md" aria-label="Abrir navegación">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                        </button>
                    </div>
                </header>

                <header className="hidden md:flex sticky top-0 z-20 bg-white/80 backdrop-blur border-b border-gray-200 px-8 py-3 items-center justify-end">
                    <NotificacionesBellButton />
                </header>
                </NotificacionesBellRoot>

                <div className="p-4 md:p-8 flex-1 overflow-y-auto">
                    {/* El mismo ancho máximo que el panel del estudiante: con 896 px la tabla de candidatos cortaba «Ver» y «Decidir» */}
                    <div className="max-w-7xl mx-auto w-full">
                        {children}
                    </div>
                </div>
            </main>
        </div>
    );
}
