// components/DashboardShell.tsx
"use client";

import { useState } from "react";
import Sidebar from "./Sidebar";
import { FloatingMessagingDock } from "@/components/chat/FloatingMessagingDock";
import { NotificacionesBellRoot, NotificacionesBellButton } from "@/components/notificaciones/CampanaNotificaciones";
import QueryProvider from "@/components/providers/QueryProvider";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function DashboardShell({
    children,
    perfil,
    chatInicial,
    funciones = { chat: false, comunidad: false },
}: {
    children: React.ReactNode;
    perfil: any;
    chatInicial?: any;
    /** Interruptores del chat y la comunidad (RN-GEN-01): apagados, sus menús y el chat flotante no aparecen. */
    funciones?: { chat: boolean; comunidad: boolean };
}) {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <QueryProvider>
            <div className="flex min-h-screen bg-background">
                {sidebarOpen && (
                    <div
                        className="fixed inset-0 bg-black/40 z-40 md:hidden transition-opacity"
                        onClick={() => setSidebarOpen(false)}
                    />
                )}

                <div
                    className={`fixed inset-y-0 left-0 z-50 transform ${
                        sidebarOpen ? "translate-x-0" : "-translate-x-full"
                    } md:relative md:translate-x-0 transition duration-300 ease-in-out`}
                >
                    <Sidebar perfil={perfil} funciones={funciones} onClose={() => setSidebarOpen(false)} />
                </div>

                <main className="flex-1 flex flex-col w-full md:w-auto min-w-0">
                    <NotificacionesBellRoot>
                        <header className="md:hidden bg-card border-b border-border p-4 flex justify-between items-center sticky top-0 z-10 shadow-sm">
                            <div className="flex items-center gap-2">
                                <div className="w-7 h-7 bg-emerald-600 rounded-lg flex items-center justify-center text-white font-bold italic text-xs shadow-xs">
                                    UT
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className="font-extrabold text-teal-800 dark:text-teal-300 text-xl tracking-tight">Joby</span>
                                    <span className="text-xs text-muted-foreground font-medium">· UT Chetumal</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                <ThemeToggle />
                                <NotificacionesBellButton />
                                <button
                                    onClick={() => setSidebarOpen(true)}
                                    className="text-muted-foreground hover:bg-muted p-2 rounded-md"
                                    aria-label="Abrir navegación"
                                >
                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                                    </svg>
                                </button>
                            </div>
                        </header>

                        <header className="hidden md:flex sticky top-0 z-20 bg-white/80 dark:bg-stone-900/80 backdrop-blur border-b border-stone-200 dark:border-stone-800 px-8 py-3 items-center justify-end">
                            <ThemeToggle className="mr-1" />
                            <NotificacionesBellButton />
                        </header>
                    </NotificacionesBellRoot>

                    <div className="p-4 md:p-8 flex-1 overflow-y-auto">
                        <div className="max-w-7xl mx-auto w-full">{children}</div>
                    </div>
                </main>

                {funciones.chat && chatInicial && <FloatingMessagingDock chatInicial={chatInicial} />}
            </div>
        </QueryProvider>
    );
}