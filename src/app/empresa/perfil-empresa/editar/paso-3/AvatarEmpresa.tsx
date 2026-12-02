"use client";

import { useState, useCallback } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { toast } from "sonner";
import { Camera, Trash2, Upload, X, AlertTriangle } from "lucide-react";
import { getCroppedImg } from "@/lib/cropImage";
import { actualizarLogoEmpresa, eliminarLogoEmpresa } from "@/actions/perfilEmpresa";
import { cn } from "@/lib/utils";

interface AvatarEmpresaProps {
    logoActualUrl: string | null;
    iniciales: string;
    editable?: boolean;
    /** DEC-017: la empresa aprobada cambia su logo, pero no lo quita. */
    puedeQuitar?: boolean;
}

export default function AvatarEmpresa({ logoActualUrl, iniciales, editable = true, puedeQuitar = true }: AvatarEmpresaProps) {
    const [modalAbierto, setModalAbierto] = useState(false);
    const [modalEliminar, setModalEliminar] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Estados para el recorte
    const [imageSrc, setImageSrc] = useState<string | null>(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);

    // 1. Cuando el usuario selecciona un archivo
    const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!editable) return;
        if (e.target.files && e.target.files.length > 0) {
            const file = e.target.files[0];

            if (!file.type.includes('image/')) {
                return toast.error("Solo se permiten imágenes");
            }
            if (file.size > 2 * 1024 * 1024) {
                return toast.error("La imagen no debe pesar más de 2MB");
            }

            const imageDataUrl = URL.createObjectURL(file);
            setImageSrc(imageDataUrl);
            setModalAbierto(true);
        }
    };

    const onCropComplete = useCallback((_croppedArea: Area, croppedAreaPixels: Area) => {
        setCroppedAreaPixels(croppedAreaPixels);
    }, []);

    // 2. Guardar el logo recortado
    const handleGuardarLogo = async () => {
        if (!editable || !imageSrc || !croppedAreaPixels) return;

        setIsSubmitting(true);
        const idCarga = toast.loading("Procesando y guardando logo...");

        try {
            const croppedFile = await getCroppedImg(imageSrc, croppedAreaPixels, 400, 400);

            const formData = new FormData();
            formData.append("logo", croppedFile);

            const result = await actualizarLogoEmpresa(formData);

            if (result.error) {
                toast.error(result.error, { id: idCarga });
            } else {
                toast.success("Logo de empresa actualizado", { id: idCarga });
                setModalAbierto(false);
                setImageSrc(null);
            }
        } catch {
            toast.error("Error al procesar la imagen", { id: idCarga });
        } finally {
            setIsSubmitting(false);
        }
    };

    // 3. Eliminar logo
    const handleEliminar = async () => {
        if (!editable) return;
        const idCarga = toast.loading("Eliminando logo...");
        const result = await eliminarLogoEmpresa();
        if (result.error) toast.error(result.error, { id: idCarga });
        else {
            toast.success("Logo eliminado", { id: idCarga });
            setModalEliminar(false);
        }
    };

    return (
        <>
            {/* EL AVATAR EN LA PÁGINA */}
            <div className="relative group shrink-0">
                <div className="w-24 h-24 rounded-2xl bg-white p-1.5 shadow-xl relative border-4 border-white overflow-hidden">
                    <div className="w-full h-full rounded-xl flex items-center justify-center overflow-hidden">
                        {logoActualUrl ? (
                            <img src={logoActualUrl} alt="Logo de empresa" className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full bg-teal-600 flex items-center justify-center">
                                <span className="text-3xl font-black text-white">{iniciales}</span>
                            </div>
                        )}
                    </div>

                    {/* Overlay que aparece al hacer hover */}
                    {editable && (
                        <div className="absolute inset-0 bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center rounded-2xl m-1 overflow-hidden">
                            <label className={cn(
                                "flex flex-col items-center justify-center w-full hover:bg-white/20 transition-colors cursor-pointer",
                                logoActualUrl && puedeQuitar ? "h-1/2 border-b border-white/10" : "h-full"
                            )}>
                                <Camera className="w-5 h-5 mb-0.5" />
                                <span className="text-[9px] font-black uppercase tracking-tighter">Cambiar</span>
                                <input type="file" aria-label="Cambiar logo" accept="image/png, image/jpeg, image/webp" className="hidden" onChange={onFileChange} />
                            </label>
                            {logoActualUrl && puedeQuitar && (
                                <button
                                    type="button"
                                    aria-label="Eliminar logo"
                                    onClick={() => setModalEliminar(true)}
                                    className="flex items-center justify-center gap-1.5 w-full h-1/2 hover:bg-red-600/60 transition-colors text-red-100"
                                >
                                    <Trash2 className="w-4 h-4" />
                                    <span className="text-[9px] font-black uppercase tracking-tighter">Eliminar</span>
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* MODAL DE RECORTE */}
            {editable && modalAbierto && imageSrc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col">

                        <div className="flex items-center justify-between p-4 border-b border-gray-100">
                            <h3 className="font-bold text-gray-800">Ajustar logo de empresa</h3>
                            <button type="button" onClick={() => { setModalAbierto(false); setImageSrc(null); }} className="text-gray-400 hover:text-gray-700">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Contenedor del Cropper */}
                        <div className="relative h-64 bg-gray-900 w-full">
                            <Cropper
                                image={imageSrc}
                                crop={crop}
                                zoom={zoom}
                                aspect={1}
                                cropShape="rect"
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={onCropComplete}
                            />
                        </div>

                        {/* Controles de Zoom */}
                        <div className="p-4 border-b border-gray-100">
                            <label className="text-xs font-medium text-gray-500 mb-2 block">Zoom</label>
                            <input
                                type="range"
                                value={zoom} min={1} max={3} step={0.1}
                                aria-labelledby="Zoom"
                                onChange={(e) => setZoom(Number(e.target.value))}
                                className="w-full accent-indigo-600"
                            />
                        </div>

                        <div className="flex justify-end gap-3 p-4 bg-gray-50">
                            <button type="button" onClick={() => { setModalAbierto(false); setImageSrc(null); }} className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200 rounded-lg">Cancelar</button>
                            <button type="button" onClick={handleGuardarLogo} disabled={isSubmitting} className="flex items-center px-4 py-2 text-sm font-bold bg-violet-600 text-white hover:bg-violet-700 rounded-lg disabled:opacity-50">
                                <Upload className="w-4 h-4 mr-2" /> {isSubmitting ? "Guardando..." : "Guardar logo"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL DE CONFIRMACIÓN PARA ELIMINAR */}
            {editable && puedeQuitar && modalEliminar && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in">
                    <div className="bg-white rounded-2xl w-full max-w-sm p-6 text-center shadow-2xl animate-in zoom-in-95">
                        <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
                            <AlertTriangle className="w-6 h-6" />
                        </div>
                        <h3 className="text-lg font-bold text-gray-900 mb-2">¿Eliminar logo actual?</h3>
                        <p className="text-sm text-gray-500 mb-6">Tu perfil volverá a mostrar las iniciales de tu empresa.</p>
                        <div className="flex gap-3">
                            <button type="button" onClick={() => setModalEliminar(false)} className="flex-1 px-4 py-2.5 text-sm font-medium bg-gray-100 hover:bg-gray-200 rounded-xl">Cancelar</button>
                            <button type="button" onClick={handleEliminar} className="flex-1 px-4 py-2.5 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl">Sí, eliminar</button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
