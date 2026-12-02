"use client";

import React, { useState, useEffect } from "react";
import { obtenerMisDocumentosAction, subirDocumentoEstudianteAction, compartirDocumentoEnChatAction } from "@/actions/chat/documentos";
import { FileText, Upload, Check, AlertCircle, Loader2, X, Plus } from "lucide-react";
import { MAX_BYTES_ARCHIVO, ARCHIVO_MUY_GRANDE, TEXTO_MAX_ARCHIVO } from "@/lib/limitesSubida";

interface ModalCompartirDocumentoProps {
    isOpen: boolean;
    onClose: () => void;
    conversacionId: number;
    onDocumentoCompartido: () => void;
}

export function ModalCompartirDocumento({
    isOpen,
    onClose,
    conversacionId,
    onDocumentoCompartido
}: ModalCompartirDocumentoProps) {
    const [documentos, setDocumentos] = useState<any[]>([]);
    const [cargando, setCargando] = useState(true);
    const [compartiendoId, setCompartiendoId] = useState<number | null>(null);
    const [mostrarSubir, setMostrarSubir] = useState(false);
    
    // Estado de subida nuevo archivo
    const [titulo, setTitulo] = useState("");
    const [tipo, setTipo] = useState<string>("CV");
    const [archivo, setArchivo] = useState<File | null>(null);
    const [subiendo, setSubiendo] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            cargarDocumentos();
        }
    }, [isOpen]);

    async function cargarDocumentos() {
        setCargando(true);
        setError(null);
        try {
            const docs = await obtenerMisDocumentosAction();
            setDocumentos(docs);
        } catch (err) {
            console.error("Error al cargar biblioteca de documentos:", err);
            setError("No se pudieron cargar tus documentos.");
        } finally {
            setCargando(false);
        }
    }

    async function handleCompartir(documentoId: number) {
        setCompartiendoId(documentoId);
        setError(null);
        try {
            const res = await compartirDocumentoEnChatAction({
                documentoId,
                conversacionId
            });
            if (res.success) {
                onDocumentoCompartido();
                onClose();
            } else {
                setError(res.error || "Error al compartir el documento.");
            }
        } catch (err) {
            setError("Ocurrió un error inesperado al otorgar el permiso.");
        } finally {
            setCompartiendoId(null);
        }
    }

    async function handleSubirYCompartir(e: React.FormEvent) {
        e.preventDefault();
        if (!archivo || !titulo.trim()) {
            setError("Por favor completa el título y selecciona un archivo.");
            return;
        }
        if (archivo.size > MAX_BYTES_ARCHIVO) {
            setError(ARCHIVO_MUY_GRANDE);
            return;
        }

        setSubiendo(true);
        setError(null);
        try {
            const fd = new FormData();
            fd.append("archivo", archivo);
            fd.append("titulo", titulo.trim());
            fd.append("tipo", tipo);

            const resSubida = await subirDocumentoEstudianteAction(fd);
            if (!resSubida.success || !resSubida.documento) {
                setError(resSubida.error || "Error al subir archivo.");
                setSubiendo(false);
                return;
            }

            // Inmediatamente compartirlo en la conversación
            const resCompartir = await compartirDocumentoEnChatAction({
                documentoId: resSubida.documento.id,
                conversacionId
            });

            if (resCompartir.success) {
                onDocumentoCompartido();
                onClose();
            } else {
                setError(resCompartir.error || "Documento guardado pero no se pudo compartir.");
            }
        } catch (err) {
            setError("Error al procesar el archivo.");
        } finally {
            setSubiendo(false);
        }
    }

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-gray-100 overflow-hidden flex flex-col max-h-[90vh]">
                
                {/* Encabezado */}
                <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-teal-50/50 to-white">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-teal-100/80 text-teal-800 flex items-center justify-center font-bold">
                            <FileText className="w-5 h-5 text-teal-700" />
                        </div>
                        <div>
                            <h3 className="font-bold text-gray-900 text-lg">Compartir Documento</h3>
                            <p className="text-xs text-gray-500">Concede acceso temporal y revocable a la empresa</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 flex items-center justify-center transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {error && (
                    <div className="mx-6 mt-4 p-3.5 bg-red-50 text-red-700 rounded-2xl text-xs flex items-center gap-2 border border-red-100">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {/* Contenido */}
                <div className="p-6 overflow-y-auto flex-1 space-y-4">
                    
                    {!mostrarSubir ? (
                        <>
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                                    Mis Documentos Guardados ({documentos.length})
                                </span>
                                <button
                                    onClick={() => setMostrarSubir(true)}
                                    className="text-xs font-semibold text-teal-700 hover:text-teal-800 flex items-center gap-1 hover:underline"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Subir nuevo
                                </button>
                            </div>

                            {cargando ? (
                                <div className="py-12 text-center text-gray-400 flex flex-col items-center gap-2">
                                    <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                                    <span className="text-xs">Cargando biblioteca...</span>
                                </div>
                            ) : documentos.length === 0 ? (
                                <div className="py-10 text-center bg-gray-50 rounded-2xl p-6 border border-dashed border-gray-200">
                                    <FileText className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                                    <p className="text-sm font-semibold text-gray-700">Aún no tienes documentos en tu biblioteca</p>
                                    <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
                                        Puedes subir un CV actualizado, constancias académicas o tu portafolio.
                                    </p>
                                    <button
                                        onClick={() => setMostrarSubir(true)}
                                        className="mt-4 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm"
                                    >
                                        Subir mi primer documento
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {documentos.map((doc) => (
                                        <div
                                            key={doc.id}
                                            className="p-4 rounded-2xl border border-gray-100 hover:border-teal-200 hover:bg-teal-50/20 transition-all flex items-center justify-between gap-3 bg-white shadow-sm"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
                                                    <FileText className="w-4 h-4 text-teal-700" />
                                                </div>
                                                <div className="min-w-0">
                                                    <h4 className="text-sm font-bold text-gray-800 truncate">{doc.titulo}</h4>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span className="text-[10px] uppercase font-bold bg-teal-100 text-teal-800 px-2 py-0.5 rounded-md">
                                                            {doc.tipo}
                                                        </span>
                                                        <span className="text-[11px] text-gray-400">
                                                            {(doc.archivoPesoBytes / (1024 * 1024)).toFixed(1)} MB
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <button
                                                onClick={() => handleCompartir(doc.id)}
                                                disabled={compartiendoId !== null}
                                                className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-colors shrink-0 disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                                            >
                                                {compartiendoId === doc.id ? (
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                ) : (
                                                    <Check className="w-3.5 h-3.5" />
                                                )}
                                                Compartir
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <form onSubmit={handleSubirYCompartir} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                    Título del Documento *
                                </label>
                                <input
                                    type="text"
                                    value={titulo}
                                    onChange={(e) => setTitulo(e.target.value)}
                                    placeholder="Ej. CV Actualizado Septiembre 2026"
                                    className="w-full px-4 py-2.5 text-sm rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-teal-500 font-medium"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                    Tipo de Documento *
                                </label>
                                <select
                                    value={tipo}
                                    onChange={(e) => setTipo(e.target.value)}
                                    className="w-full px-4 py-2.5 text-sm rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-teal-500 font-medium bg-white"
                                >
                                    <option value="CV">Currículum Vitae (CV)</option>
                                    <option value="PORTAFOLIO">Portafolio / Muestra de Trabajo</option>
                                    <option value="KARDEX">Kardex / Historial de Calificaciones</option>
                                    <option value="CONSTANCIA">Constancia de Estudios</option>
                                    <option value="CERTIFICACION">Certificación / Título</option>
                                    <option value="OTRO">Otro Documento</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                    Archivo (PDF, DOCX, PNG o JPG hasta {TEXTO_MAX_ARCHIVO}) *
                                </label>
                                <div className="border-2 border-dashed border-gray-200 hover:border-teal-400 rounded-2xl p-4 text-center cursor-pointer transition-colors relative bg-gray-50/50">
                                    <input
                                        type="file"
                                        accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                                        onChange={(e) => setArchivo(e.target.files?.[0] || null)}
                                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                        required
                                    />
                                    <Upload className="w-8 h-8 text-teal-600 mx-auto mb-1" />
                                    {archivo ? (
                                        <p className="text-xs font-bold text-gray-800 truncate">{archivo.name}</p>
                                    ) : (
                                        <p className="text-xs text-gray-500 font-medium">Haz clic o arrastra un archivo aquí</p>
                                    )}
                                </div>
                            </div>

                            <div className="flex gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setMostrarSubir(false)}
                                    className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl transition-colors"
                                >
                                    Volver a biblioteca
                                </button>
                                <button
                                    type="submit"
                                    disabled={subiendo}
                                    className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
                                >
                                    {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                                    {subiendo ? "Subiendo..." : "Subir y Compartir"}
                                </button>
                            </div>
                        </form>
                    )}
                </div>

                {/* Pie explicativo */}
                <div className="px-6 py-3 bg-gray-50 border-t border-gray-100 text-[11px] text-gray-400">
                    💡 Podrás revocar el acceso a este documento en cualquier momento desde el chat o desde tu perfil.
                </div>
            </div>
        </div>
    );
}
