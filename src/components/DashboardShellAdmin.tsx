"use client";

import { useState } from "react";
import SidebarAdmin from "./SidebarAdmin";
import { Menu } from "lucide-react";
import { NotificacionesBellRoot, NotificacionesBellButton } from "@/components/notificaciones/CampanaNotificaciones";

interface DashboardShellAdminProps {
    children: React.ReactNode;
    admin: {
        nombre: string;
        apellido: string;
        esSuperAdmin: boolean;
    };
    /** DEC-096: la entrada de Moderación y sus reportes pendientes; `null` si no hay nada que moderar. */
    moderacion?: { pendientes: number } | null;
}

export default function DashboardShellAdmin({ children, admin, moderacion = null }: DashboardShellAdminProps) {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <div className="min-h-screen bg-gray-50 flex font-sans">
            {/* Sidebar Desktop */}
            <div className="hidden lg:block">
                <SidebarAdmin admin={admin} moderacion={moderacion} />
            </div>

            {/* Overlay para móvil */}
            {sidebarOpen && (
                <div 
                    className="fixed inset-0 bg-black/50 z-30 lg:hidden backdrop-blur-sm transition-opacity"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* Sidebar Móvil */}
            <div className={`fixed inset-y-0 left-0 z-40 transform transition-transform duration-300 ease-in-out lg:hidden ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <SidebarAdmin admin={admin} moderacion={moderacion} onClose={() => setSidebarOpen(false)} />
            </div>

            {/* Contenido Principal */}
            <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
                {/* RN-NOT-08 (KAN-43): la campana del admin, en celular y en computadora */}
                <NotificacionesBellRoot rutaTodas="/admin/notificaciones">
                {/* Header Móvil */}
                <header className="lg:hidden bg-white border-b border-gray-200 p-4 flex items-center justify-between sticky top-0 z-20">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-emerald-600 rounded-lg flex items-center justify-center text-white font-bold italic text-xs shadow-xs">UT</div>
                        <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-primary text-xl tracking-tight">Joby</span>
                            <span className="text-xs text-slate-500 font-medium">· UT Chetumal</span>
                        </div>
                        <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full ml-1">Admin</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <NotificacionesBellButton />
                        <button
                            onClick={() => setSidebarOpen(true)}
                            className="p-2 -mr-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                            aria-label="Abrir navegación"
                        >
                            <Menu className="w-6 h-6" />
                        </button>
                    </div>
                </header>

                <header className="hidden lg:flex sticky top-0 z-20 bg-white/80 backdrop-blur border-b border-gray-200 px-8 py-3 items-center justify-end">
                    <NotificacionesBellButton />
                </header>
                </NotificacionesBellRoot>

                <div className="flex-1 overflow-auto">
                    {children}
                </div>
            </main>
        </div>
    );
}
