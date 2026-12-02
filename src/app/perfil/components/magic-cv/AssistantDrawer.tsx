"use client";

import { memo, useEffect, useRef } from "react";
import { Sparkles, X, Send, Loader2, RotateCcw } from "lucide-react";

export type AssistantSection = 'bio' | 'habilidades' | 'experiencias' | 'proyectos';

export interface PropuestaCambio {
    campo: 'bio' | 'habilidades' | 'experiencia_logro' | 'proyecto_punto';
    targetIndex?: number;
    subIndex?: number;
    valor: string;
}

export interface AssistantMessage {
    role: 'user' | 'assistant';
    text: string;
    propuestaCambio?: PropuestaCambio;
    propuestaAplicada?: boolean;
    /** Saludo, límite del día o error: se muestra, pero no se manda a la IA como parte de la conversación. */
    soloLocal?: boolean;
}

export interface AssistantDrawerProps {
    open: boolean;
    messages: AssistantMessage[];
    userInput: string;
    sendingChat: boolean;
    focusSection: AssistantSection;
    hasProyectos: boolean;
    onClose: () => void;
    onChangeUserInput: (value: string) => void;
    onSubmit: () => void;
    onChangeFocusSection: (section: AssistantSection) => void;
    onApplyProposal: (propuesta: PropuestaCambio, messageIndex: number) => void;
    onRevertProposal: (propuesta: PropuestaCambio, messageIndex: number) => void;
    /** RN-GEN-02 (KAN-48): cuántos mensajes quedan hoy; sin mensajes, la caja se desactiva. */
    uso?: { restantes: number; mensaje: string } | null;
}

function AssistantDrawerImpl({
    open,
    messages,
    userInput,
    sendingChat,
    focusSection,
    hasProyectos,
    onClose,
    onChangeUserInput,
    onSubmit,
    onChangeFocusSection,
    onApplyProposal,
    onRevertProposal,
    uso = null,
}: AssistantDrawerProps) {
    const sinMensajes = uso?.restantes === 0;
    const chatEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, sendingChat]);

    if (!open) return null;

    return (
        <div className="absolute right-0 top-0 bottom-0 w-full md:w-[400px] bg-white border-l border-gray-200 shadow-2xl z-30 flex flex-col animate-in slide-in-from-right duration-300">
            {/* Cabecera con gradiente violeta */}
            <div className="relative px-4 py-3.5 border-b border-violet-200/40 bg-gradient-to-r from-violet-50 via-purple-50 to-violet-50 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.1),transparent_60%)] pointer-events-none" />
                <div className="relative flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-md">
                            <Sparkles className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <h3 className="text-sm font-black text-gray-800">Asistente Joby IA</h3>
                            <p className="text-[9px] font-medium text-violet-700">Mejora tu currículum con IA</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 hover:bg-white/80 text-gray-400 hover:text-gray-700 rounded-lg transition-colors"
                        aria-label="Cerrar asistente"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* Selector de sección */}
            <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[9px] font-black text-gray-500 uppercase tracking-wider shrink-0">Sección:</span>
                <select
                    value={focusSection}
                    onChange={(e) => onChangeFocusSection(e.target.value as AssistantSection)}
                    className="text-xs bg-white border border-gray-200 rounded-lg px-2 py-1 focus:ring-2 focus:ring-violet-500 outline-none text-gray-700 font-semibold transition-shadow"
                >
                    <option value="bio">Perfil Profesional (Bio)</option>
                    <option value="habilidades">Habilidades Clave</option>
                    <option value="experiencias">Trayectoria Laboral</option>
                    {hasProyectos && <option value="proyectos">Proyectos Destacados</option>}
                </select>
            </div>

            {/* Historial */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gradient-to-b from-gray-50/50 to-white">
                {messages.map((msg, idx) => (
                    <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                        <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed font-medium shadow-sm ${msg.role === 'user'
                            ? 'bg-gradient-to-br from-teal-600 to-emerald-700 text-white rounded-tr-sm'
                            : 'bg-white text-gray-700 border border-gray-100 rounded-tl-sm'
                            }`}>
                            <p className="whitespace-pre-line">{msg.text}</p>

                            {msg.propuestaCambio && (
                                <div className="mt-3 p-2.5 bg-violet-50/80 border border-violet-100 rounded-xl text-left">
                                    <p className="text-[9px] font-black text-violet-800 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                                        <Sparkles className="w-3 h-3 text-violet-600 animate-pulse" />
                                        Cambio Sugerido
                                    </p>
                                    <p className="text-[11px] text-gray-700 italic bg-white p-2 rounded-lg border border-violet-50 leading-relaxed font-medium">
                                        &quot;{msg.propuestaCambio.valor}&quot;
                                    </p>
                                    <div className="mt-2.5 flex gap-2">
                                        {msg.propuestaAplicada ? (
                                            <button
                                                type="button"
                                                onClick={() => onRevertProposal(msg.propuestaCambio!, idx)}
                                                className="flex-1 py-1.5 px-2 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-lg text-[10px] transition-colors flex items-center justify-center gap-1"
                                            >
                                                <RotateCcw className="w-3 h-3" /> Revertir
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => onApplyProposal(msg.propuestaCambio!, idx)}
                                                className="flex-1 py-1.5 px-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-bold rounded-lg text-[10px] transition-all shadow-sm flex items-center justify-center gap-1"
                                            >
                                                <Sparkles className="w-3 h-3 animate-pulse" /> Aplicar a mi CV
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
                {sendingChat && (
                    <div className="flex items-start">
                        <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin text-violet-600" />
                            <span className="text-[11px] font-medium text-gray-500">Analizando y redactando consejos…</span>
                        </div>
                    </div>
                )}
                <div ref={chatEndRef} />
            </div>

            {/* Input */}
            <form
                onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
                className="p-3 border-t border-gray-200 bg-white shrink-0"
            >
                <div className="flex gap-2">
                    <input
                        type="text"
                        value={userInput}
                        onChange={(e) => onChangeUserInput(e.target.value)}
                        placeholder="Ej: ¿Cómo mejoro mi extracto?"
                        disabled={sendingChat || sinMensajes}
                        className="flex-1 text-xs p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500 text-gray-800 font-medium disabled:opacity-50 transition-colors"
                    />
                    <button
                        type="submit"
                        disabled={sendingChat || sinMensajes || !userInput.trim()}
                        className="p-2.5 bg-gradient-to-br from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center shadow-md disabled:shadow-none"
                    >
                        <Send className="w-4 h-4" />
                    </button>
                </div>
                {uso && (
                    <p className={`mt-2 text-[11px] font-medium ${sinMensajes ? "text-red-700" : "text-gray-500"}`} role="status">
                        {uso.mensaje}
                    </p>
                )}
            </form>
        </div>
    );
}

export const AssistantDrawer = memo(AssistantDrawerImpl);
