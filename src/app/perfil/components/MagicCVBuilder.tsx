"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { pdf } from "@react-pdf/renderer";
import { Loader2, Edit2, Eye, Save } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useScrollLock } from "@/hooks/useScrollLock";
import { useDebouncedObject } from "@/hooks/useDebouncedObject";
import { useAutoSave } from "@/hooks/useAutoSave";
import { getEstudianteCVDataAction, saveMagicCVAction, saveMagicCVDraftAction } from "@/actions/cvGenerator";
import { PlantillaCV, type CVData } from "@/lib/pdf/PlantillaCV";
import { cn } from "@/lib/utils";

import {
    MagicCVHeader,
    TemplateSelector,
    VisualSettings,
    SectionOrder,
    BioSection,
    ExperienciasSection,
    ProyectosSection,
    EducacionSection,
    MagicCVPreview,
    AssistantDrawer,
    type PlantillaConfig,
    type SectionConfig,
    type FontFamily,
    type FontSize,
    type LineSpacing,
    type AssistantSection,
    type AssistantMessage,
    type PropuestaCambio,
} from "./magic-cv";

const PLANTILLAS_CONFIG: PlantillaConfig[] = [
    { id: '1', nombre: 'Moderno Clásico', desc: 'A 2 columnas, balance', base: 'moderno', variante: 'classic' },
    { id: '2', nombre: 'Moderno Compacto', desc: 'Espacios reducidos', base: 'moderno', variante: 'compact' },
    { id: '3', nombre: 'Moderno Invertido', desc: 'Columna derecha', base: 'moderno', variante: 'inverted' },
    { id: '4', nombre: 'Ejecutivo Estándar', desc: 'Estructura formal', base: 'ejecutivo', variante: 'classic' },
    { id: '5', nombre: 'Ejecutivo Limpio', desc: 'Sin líneas rígidas', base: 'ejecutivo', variante: 'clean' },
    { id: '6', nombre: 'Ejecutivo Espacioso', desc: 'Alto margen', base: 'ejecutivo', variante: 'spacious' },
    { id: '7', nombre: 'Min. Centrado', desc: 'Foto al centro', base: 'minimalista', variante: 'centered' },
    { id: '8', nombre: 'Min. Izquierda', desc: 'Alineación pura', base: 'minimalista', variante: 'left' },
    { id: '9', nombre: 'Min. Bloques', desc: 'Encabezado sólido', base: 'minimalista', variante: 'block' },
    { id: '10', nombre: 'Joby Star', desc: 'Diseño asimétrico', base: 'moderno', variante: 'creative' },
    { id: '11', nombre: 'Creativo Visual', desc: 'Tarjetas encuadradas', base: 'creativo', variante: 'cards' },
    { id: '12', nombre: 'Minimalista Centrado', desc: 'Sofisticado y espacioso', base: 'minimalista_centrado', variante: 'clean' },
    { id: '13', nombre: 'Tradicional Acad.', desc: 'Serif puro sin foto', base: 'tradicional', variante: 'serif' },
];

const DEFAULT_SECTIONS: SectionConfig[] = [
    { id: 'bio', label: 'Perfil Profesional', visible: true },
    { id: 'habilidades', label: 'Habilidades (Keywords)', visible: true },
    { id: 'experiencias', label: 'Trayectoria Laboral', visible: true },
    { id: 'proyectos', label: 'Proyectos', visible: true },
    { id: 'educacion_extra', label: 'Formación Académica', visible: true },
];

interface MagicCVBuilderProps {
    /** Interruptor del CV con IA (RN-GEN-02). Apagado no muestra el asistente. */
    asistenteDisponible: boolean;
    onClose: () => void;
}

function checkPerfilVacio(est: Pick<CVData, 'bio' | 'habilidades' | 'idiomas' | 'experiencias' | 'proyectos' | 'educacion_extra'>) {
    const hasBio = !!est.bio?.trim();
    const hasHabilidades = est.habilidades && est.habilidades.length > 0;
    const hasIdiomas = est.idiomas && est.idiomas.length > 0;
    const hasExperiencias = est.experiencias && est.experiencias.length > 0;
    const hasProyectos = est.proyectos && est.proyectos.length > 0;
    const hasEducacion = est.educacion_extra && est.educacion_extra.length > 0;
    return !hasBio && !hasHabilidades && !hasIdiomas && !hasExperiencias && !hasProyectos && !hasEducacion;
}

async function saveMagicCVActionOnly(updatedData: Parameters<typeof saveMagicCVDraftAction>[0]): Promise<{ success: boolean; error?: string }> {
    try {
        const res = await saveMagicCVDraftAction(updatedData);
        return res;
    } catch (e: any) {
        return { success: false, error: e?.message || 'Error en auto-save' };
    }
}

export default function MagicCVBuilder({ asistenteDisponible, onClose }: MagicCVBuilderProps) {
    useScrollLock();

    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    const router = useRouter();

    // Estados principales
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [isProfileEmpty, setIsProfileEmpty] = useState(false);

    // Configuración visual
    const [accentColor, setAccentColor] = useState('#0F766E');
    const [showPhoto, setShowPhoto] = useState(true);
    const [selectedTemplate, setSelectedTemplate] = useState('1');
    const [sections, setSections] = useState<SectionConfig[]>(DEFAULT_SECTIONS);
    const [fontSize, setFontSize] = useState<FontSize>('md');
    const [lineSpacing, setLineSpacing] = useState<LineSpacing>('normal');
    const [fontFamily, setFontFamily] = useState<FontFamily>('Helvetica');
    const [singlePage, setSinglePage] = useState(false);
    const [showCarrera, setShowCarrera] = useState(true);
    const [hiddenExperiences, setHiddenExperiences] = useState<number[]>([]);
    const [hiddenProjects, setHiddenProjects] = useState<number[]>([]);
    const [hiddenEducations, setHiddenEducations] = useState<number[]>([]);

    // UI
    const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');
    const [showAssistant, setShowAssistant] = useState(false);
    const [chatMessages, setChatMessages] = useState<AssistantMessage[]>([
        {
            role: 'assistant',
            text: '¡Hola! Soy tu Asistente de Perfil Joby. Selecciona una sección arriba y pregúntame cómo mejorarla o corregirla. ¡Puedo sugerir cambios redactados y ayudarte a aplicarlos en un clic!',
            soloLocal: true,
        },
    ]);
    const [userInput, setUserInput] = useState('');
    const [sendingChat, setSendingChat] = useState(false);
    // RN-GEN-02 (KAN-48): mensajes que quedan hoy con el asistente
    const [usoAsistente, setUsoAsistente] = useState<{ restantes: number; mensaje: string } | null>(null);
    const refrescarUsoAsistente = useCallback(async () => {
        try {
            const respuesta = await fetch('/api/cv-assistant', { cache: 'no-store' });
            if (!respuesta.ok) return;
            const datos = await respuesta.json();
            if (typeof datos?.restantes === 'number' && typeof datos?.mensaje === 'string') {
                setUsoAsistente({ restantes: datos.restantes, mensaje: datos.mensaje });
            }
        } catch {
            // Sin el dato, el servidor sigue aplicando el límite
        }
    }, []);
    const [focusSection, setFocusSection] = useState<AssistantSection>('bio');
    const backupsRef = useRef<Record<string, any>>({});

    // Refs para callbacks (evita re-renders por identidad)
    const dataRef = useRef(data);
    dataRef.current = data;

    // ============================================================================
    // Debounce UNIFICADO para el preview del PDF (400ms).
    // Antes había 13 `useDebouncedValue` independientes → 13 timers corriendo por
    // cada keystroke. Ahora un solo `useDebouncedObject` programa un único timer
    // compartido, reduciendo scheduling y re-renders en ~12x.
    // ============================================================================
    const debounced = useDebouncedObject({
        data,
        accentColor,
        showPhoto,
        sections,
        fontSize,
        lineSpacing,
        fontFamily,
        singlePage,
        showCarrera,
        hiddenExperiences,
        hiddenProjects,
        hiddenEducations,
        selectedTemplate,
    }, 400);

    const debouncedData = debounced.data;
    const debouncedAccentColor = debounced.accentColor;
    const debouncedShowPhoto = debounced.showPhoto;
    const debouncedSections = debounced.sections;
    const debouncedFontSize = debounced.fontSize;
    const debouncedLineSpacing = debounced.lineSpacing;
    const debouncedFontFamily = debounced.fontFamily;
    const debouncedSinglePage = debounced.singlePage;
    const debouncedShowCarrera = debounced.showCarrera;
    const debouncedHiddenExperiences = debounced.hiddenExperiences;
    const debouncedHiddenProjects = debounced.hiddenProjects;
    const debouncedHiddenEducations = debounced.hiddenEducations;
    const debouncedSelectedTemplate = debounced.selectedTemplate;

    // ============================================================================
    // Auto-save con debounce de 3s
    // Guarda los cambios de data + configuración de borrador (sin regenerar PDF).
    // IMPORTANTE: el hook se declara ANTES del useEffect de loadData para que
    // markReady() esté disponible al finalizar la carga inicial.
    // ============================================================================
    const { status: autoSaveStatus, hasUnsavedChanges, saveNow, markReady } = useAutoSave({
        enabled: !!data && !loading && !isProfileEmpty,
        delay: 3000,
        data: useMemo(() => ({
            bio: data?.bio,
            carrera: data?.carrera,
            experiencias: data?.experiencias,
            proyectos: data?.proyectos,
            educacion_extra: data?.educacion_extra,
            habilidades: data?.habilidades,
            idiomas: data?.idiomas,
            draftConfig: {
                templateId: selectedTemplate,
                colorAcento: accentColor,
                showPhoto,
                sections,
                fontSize,
                lineSpacing,
                fontFamily,
                singlePage,
                showCarrera,
                hiddenExperiences,
                hiddenProjects,
                hiddenEducations,
            },
        }), [data?.bio, data?.carrera, data?.experiencias, data?.proyectos,
              data?.educacion_extra, data?.habilidades, data?.idiomas,
              selectedTemplate, accentColor, showPhoto, sections,
              fontSize, lineSpacing, fontFamily, singlePage, showCarrera,
              hiddenExperiences, hiddenProjects, hiddenEducations]),
        save: async (payload) => {
            try {
                const res = await saveMagicCVActionOnly(payload);
                return res;
            } catch (e: any) {
                return { success: false, error: e?.message || 'Error' };
            }
        },
    });

    // ============================================================================
    // Carga inicial
    // ============================================================================
    // onClose se captura por ref para que el efecto NO se re-ejecute si el padre
    // pasa una nueva función (por ejemplo al re-renderizar GestionCV). Combinado
    // con el flag `cancelled` garantiza que la carga inicial corra una sola vez
    // y se cancele limpiamente al desmontar el modal.
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        let cancelled = false;

        async function loadData() {
            const res = await getEstudianteCVDataAction();
            if (cancelled) return;
            if (res?.success) {
                if (checkPerfilVacio(res.data)) {
                    setIsProfileEmpty(true);
                    setLoading(false);
                    return;
                }
                setData(res.data);
                const cfg = res.data?.draftConfig;
                if (cfg) {
                    setAccentColor(cfg.colorAcento || '#0F766E');
                    setSelectedTemplate(cfg.templateId || '1');
                    setShowPhoto(cfg.showPhoto ?? true);
                    setFontSize(cfg.fontSize || 'md');
                    setLineSpacing(cfg.lineSpacing || 'normal');
                    setFontFamily(cfg.fontFamily || 'Helvetica');
                    setSinglePage(cfg.singlePage ?? false);
                    if (cfg.sections) setSections(cfg.sections);
                    setShowCarrera(cfg.showCarrera ?? true);
                    setHiddenExperiences(cfg.hiddenExperiences || []);
                    setHiddenProjects(cfg.hiddenProjects || []);
                    setHiddenEducations(cfg.hiddenEducations || []);
                }
                // Marca el estado como listo SOLO después de cargar todos los datos,
                // para que el auto-save no se dispare por los cambios de inicialización.
                requestAnimationFrame(() => {
                    if (!cancelled) markReady();
                });
            } else {
                toast.error("Error al cargar datos del estudiante");
                onCloseRef.current();
            }
            if (!cancelled) setLoading(false);
        }
        loadData();
        return () => {
            cancelled = true;
        };
    }, [markReady]);

    // ============================================================================
    // Template
    // ============================================================================
    const currentTemplateObj = useMemo(
        () => PLANTILLAS_CONFIG.find(t => t.id === selectedTemplate) || PLANTILLAS_CONFIG[0],
        [selectedTemplate]
    );

    // ============================================================================
    // (debounce ya está arriba, antes de useAutoSave)
    // ============================================================================

    // ============================================================================
    // Preview data memoizado (solo se calcula con valores debounced)
    // ============================================================================
    const previewData = useMemo(() => {
        if (!debouncedData) return null;
        return {
            data: debouncedData as CVData,
            accentColor: debouncedAccentColor,
            showPhoto: debouncedShowPhoto,
            templateInfo: {
                base: PLANTILLAS_CONFIG.find(t => t.id === debouncedSelectedTemplate)?.base || 'moderno',
                variante: PLANTILLAS_CONFIG.find(t => t.id === debouncedSelectedTemplate)?.variante || 'classic',
                sections: debouncedSections,
            },
            styling: {
                fontSize: debouncedFontSize,
                lineSpacing: debouncedLineSpacing,
                fontFamily: debouncedFontFamily,
                singlePage: debouncedSinglePage,
                showCarrera: debouncedShowCarrera,
                hiddenExperiences: debouncedHiddenExperiences,
                hiddenProjects: debouncedHiddenProjects,
                hiddenEducations: debouncedHiddenEducations,
            },
        };
    }, [debouncedData, debouncedAccentColor, debouncedShowPhoto, debouncedSections,
        debouncedFontSize, debouncedLineSpacing, debouncedFontFamily, debouncedSinglePage,
        debouncedShowCarrera, debouncedHiddenExperiences, debouncedHiddenProjects,
        debouncedHiddenEducations, debouncedSelectedTemplate]);

    // ============================================================================
    // Handlers
    // ============================================================================
    const handleManualSave = useCallback(async () => {
        if (!data) return;
        setSaving(true);
        const idToast = toast.loading("Renderizando PDF y guardando…");
        try {
            const doc = (
                <PlantillaCV
                    data={data}
                    accentColor={accentColor}
                    showPhoto={showPhoto}
                    templateInfo={{ base: currentTemplateObj.base, variante: currentTemplateObj.variante, sections }}
                    styling={{ fontSize, lineSpacing, fontFamily, singlePage, showCarrera, hiddenExperiences, hiddenProjects, hiddenEducations }}
                />
            );
            const blob = await pdf(doc).toBlob();
            const formData = new FormData();
            formData.append("pdfBlob", blob, "magic-cv.pdf");
            formData.append("updatedData", JSON.stringify({
                bio: data.bio,
                carrera: data.carrera,
                experiencias: data.experiencias,
                proyectos: data.proyectos,
                educacion_extra: data.educacion_extra,
                habilidades: data.habilidades,
                idiomas: data.idiomas,
                draftConfig: {
                    templateId: selectedTemplate,
                    accentColor,
                    showPhoto,
                    sections,
                    fontSize,
                    lineSpacing,
                    fontFamily,
                    singlePage,
                    showCarrera,
                    hiddenExperiences,
                    hiddenProjects,
                    hiddenEducations,
                },
            }));
            const res = await saveMagicCVAction(formData);
            if (res.error) {
                toast.error(res.error, { id: idToast });
            } else {
                toast.success("¡Documento guardado y PDF generado!", { id: idToast });
                router.refresh();
                onClose();
            }
        } catch (e: any) {
            toast.error("Error al generar PDF: " + (e?.message || 'desconocido'), { id: idToast });
        } finally {
            setSaving(false);
        }
    }, [data, accentColor, showPhoto, currentTemplateObj, sections, fontSize, lineSpacing, fontFamily, singlePage, showCarrera, hiddenExperiences, hiddenProjects, hiddenEducations, selectedTemplate, router, onClose]);

    // ============================================================================
    // Editores de campos (todos pasan por setData → activa el debounce → preview)
    // ============================================================================
    const handleBioChange = useCallback((value: string) => {
        setData((prev: any) => prev ? { ...prev, bio: value } : prev);
    }, []);

    const handleExperienciaChange = useCallback((index: number, field: string, value: string) => {
        setData((prev: any) => {
            if (!prev) return prev;
            const newExps = [...prev.experiencias];
            newExps[index] = { ...newExps[index], [field]: value };
            return { ...prev, experiencias: newExps };
        });
    }, []);

    const handleLogroChange = useCallback((expIndex: number, logroIndex: number, value: string) => {
        setData((prev: any) => {
            if (!prev) return prev;
            const newExps = [...prev.experiencias];
            const newLogros = [...newExps[expIndex].logros];
            newLogros[logroIndex] = value;
            newExps[expIndex] = { ...newExps[expIndex], logros: newLogros };
            return { ...prev, experiencias: newExps };
        });
    }, []);

    const handleProyectoChange = useCallback((index: number, field: string, value: string) => {
        setData((prev: any) => {
            if (!prev) return prev;
            const newProjs = [...prev.proyectos];
            newProjs[index] = { ...newProjs[index], [field]: value };
            return { ...prev, proyectos: newProjs };
        });
    }, []);

    const handleProyectoPuntoChange = useCallback((projIndex: number, puntoIndex: number, value: string) => {
        setData((prev: any) => {
            if (!prev) return prev;
            const newProjs = [...prev.proyectos];
            const newPuntos = [...newProjs[projIndex].puntos_clave];
            newPuntos[puntoIndex] = value;
            newProjs[projIndex] = { ...newProjs[projIndex], puntos_clave: newPuntos };
            return { ...prev, proyectos: newProjs };
        });
    }, []);

    const handleEducacionChange = useCallback((index: number, field: string, value: string) => {
        setData((prev: any) => {
            if (!prev) return prev;
            const newEdus = [...prev.educacion_extra];
            newEdus[index] = { ...newEdus[index], [field]: value };
            return { ...prev, educacion_extra: newEdus };
        });
    }, []);

    // Visibilidad
    const toggleItemVisibility = useCallback((section: 'experiencias' | 'proyectos' | 'educacion', id: number) => {
        if (section === 'experiencias') {
            setHiddenExperiences(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
        } else if (section === 'proyectos') {
            setHiddenProjects(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
        } else {
            setHiddenEducations(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
        }
    }, []);

    // Drag & drop / orden
    const handleReorder = useCallback((draggedIndex: number, dropIndex: number) => {
        setSections(prev => {
            const newSections = [...prev];
            if (draggedIndex < 0 || draggedIndex >= newSections.length) return prev;
            if (dropIndex < 0 || dropIndex >= newSections.length) return prev;
            const [draggedItem] = newSections.splice(draggedIndex, 1);
            newSections.splice(dropIndex, 0, draggedItem);
            return newSections;
        });
    }, []);

    const handleMoveUp = useCallback((index: number) => {
        if (index <= 0) return;
        setSections(prev => {
            const newSections = [...prev];
            [newSections[index - 1], newSections[index]] = [newSections[index], newSections[index - 1]];
            return newSections;
        });
    }, []);

    const handleMoveDown = useCallback((index: number) => {
        setSections(prev => {
            if (index >= prev.length - 1) return prev;
            const newSections = [...prev];
            [newSections[index], newSections[index + 1]] = [newSections[index + 1], newSections[index]];
            return newSections;
        });
    }, []);

    const handleToggleSection = useCallback((id: string) => {
        setSections(prev => prev.map(s => s.id === id ? { ...s, visible: !s.visible } : s));
    }, []);

    // ============================================================================
    // Asistente IA
    // ============================================================================
    const handleSendChatMessage = useCallback(async () => {
        if (!userInput.trim() || sendingChat) return;
        const userMsg = userInput.trim();
        setUserInput('');
        const updatedMessages = [...chatMessages, { role: 'user' as const, text: userMsg }];
        setChatMessages(updatedMessages);
        setSendingChat(true);

        let activeSectionData: any = null;
        let activeSectionName = '';

        if (focusSection === 'bio') {
            activeSectionData = { bio: dataRef.current?.bio };
            activeSectionName = 'Perfil Profesional (Biografía)';
        } else if (focusSection === 'habilidades') {
            activeSectionData = { habilidades: dataRef.current?.habilidades };
            activeSectionName = 'Habilidades clave';
        } else if (focusSection === 'experiencias') {
            activeSectionData = { experiencias: dataRef.current?.experiencias };
            activeSectionName = 'Trayectoria y Experiencia Laboral';
        } else if (focusSection === 'proyectos') {
            activeSectionData = { proyectos: dataRef.current?.proyectos };
            activeSectionName = 'Proyectos destacados';
        }

        try {
            const response = await fetch('/api/cv-assistant', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: updatedMessages.filter(m => !m.soloLocal), activeSectionData, activeSectionName }),
            });
            const result = await response.json().catch(() => ({}));
            void refrescarUsoAsistente();
            if (!response.ok) {
                // El límite del día o el asistente sin responder: se muestra el mensaje del servidor
                setChatMessages(prev => [...prev, {
                    role: 'assistant',
                    text: typeof result?.message === 'string' ? result.message : 'Lo siento, he tenido problemas para conectarme. Por favor, intenta de nuevo.',
                    soloLocal: true,
                }]);
                return;
            }
            if (result.success && result.data) {
                setChatMessages(prev => [...prev, {
                    role: 'assistant',
                    text: result.data.mensaje,
                    propuestaCambio: result.data.propuestaCambio,
                }]);
            } else {
                throw new Error(result.error || 'Respuesta inválida');
            }
        } catch {
            toast.error('Ocurrió un error al consultar al asistente');
            setChatMessages(prev => [...prev, {
                role: 'assistant',
                text: 'Lo siento, he tenido problemas para conectarme. Por favor, intenta de nuevo.',
                soloLocal: true,
            }]);
        } finally {
            setSendingChat(false);
        }
    }, [userInput, sendingChat, chatMessages, focusSection, refrescarUsoAsistente]);

    useEffect(() => {
        if (showAssistant) void refrescarUsoAsistente();
    }, [showAssistant, refrescarUsoAsistente]);

    const aplicarPropuesta = useCallback((propuesta: PropuestaCambio, messageIndex: number) => {
        const { campo, targetIndex, subIndex, valor } = propuesta;
        setData((prev: any) => {
            if (!prev) return prev;
            const nuevoEstado = structuredClone(prev);

            if (campo === 'bio') {
                backupsRef.current[`bio_${messageIndex}`] = prev.bio || '';
                nuevoEstado.bio = valor;
            } else if (campo === 'habilidades') {
                if (!nuevoEstado.habilidades || targetIndex === undefined || targetIndex < 0 || targetIndex >= nuevoEstado.habilidades.length) {
                    toast.error("Índice de habilidad inválido.");
                    return prev;
                }
                backupsRef.current[`habilidad_${targetIndex}_${messageIndex}`] = prev.habilidades[targetIndex];
                nuevoEstado.habilidades[targetIndex] = valor;
            } else if (campo === 'experiencia_logro') {
                if (targetIndex === undefined || subIndex === undefined) return prev;
                if (!nuevoEstado.experiencias?.[targetIndex]) {
                    toast.error("Índice de experiencia inválido.");
                    return prev;
                }
                if (!nuevoEstado.experiencias[targetIndex].logros || subIndex < 0 || subIndex >= nuevoEstado.experiencias[targetIndex].logros.length) {
                    toast.error("Sub-índice de logro inválido.");
                    return prev;
                }
                backupsRef.current[`exp_${targetIndex}_${subIndex}_${messageIndex}`] = nuevoEstado.experiencias[targetIndex].logros[subIndex];
                nuevoEstado.experiencias[targetIndex].logros[subIndex] = valor;
            } else if (campo === 'proyecto_punto') {
                if (targetIndex === undefined || subIndex === undefined) return prev;
                if (!nuevoEstado.proyectos?.[targetIndex]) {
                    toast.error("Índice de proyecto inválido.");
                    return prev;
                }
                if (!nuevoEstado.proyectos[targetIndex].puntos_clave || subIndex < 0 || subIndex >= nuevoEstado.proyectos[targetIndex].puntos_clave.length) {
                    toast.error("Sub-índice inválido.");
                    return prev;
                }
                backupsRef.current[`proj_${targetIndex}_${subIndex}_${messageIndex}`] = nuevoEstado.proyectos[targetIndex].puntos_clave[subIndex];
                nuevoEstado.proyectos[targetIndex].puntos_clave[subIndex] = valor;
            }

            toast.success("¡Propuesta aplicada!");
            return nuevoEstado;
        });
        setChatMessages(prev => prev.map((msg, idx) => idx === messageIndex ? { ...msg, propuestaAplicada: true } : msg));
    }, []);

    const deshacerPropuesta = useCallback((propuesta: PropuestaCambio, messageIndex: number) => {
        const { campo, targetIndex, subIndex } = propuesta;
        setData((prev: any) => {
            if (!prev) return prev;
            const nuevoEstado = structuredClone(prev);

            if (campo === 'bio') {
                const backupVal = backupsRef.current[`bio_${messageIndex}`];
                if (backupVal !== undefined) nuevoEstado.bio = backupVal;
            } else if (campo === 'habilidades') {
                if (targetIndex === undefined) return prev;
                const backupVal = backupsRef.current[`habilidad_${targetIndex}_${messageIndex}`];
                if (backupVal !== undefined) nuevoEstado.habilidades[targetIndex] = backupVal;
            } else if (campo === 'experiencia_logro') {
                if (targetIndex === undefined || subIndex === undefined) return prev;
                const backupVal = backupsRef.current[`exp_${targetIndex}_${subIndex}_${messageIndex}`];
                if (backupVal !== undefined) nuevoEstado.experiencias[targetIndex].logros[subIndex] = backupVal;
            } else if (campo === 'proyecto_punto') {
                if (targetIndex === undefined || subIndex === undefined) return prev;
                const backupVal = backupsRef.current[`proj_${targetIndex}_${subIndex}_${messageIndex}`];
                if (backupVal !== undefined) nuevoEstado.proyectos[targetIndex].puntos_clave[subIndex] = backupVal;
            }
            toast.success("Cambio revertido.");
            return nuevoEstado;
        });
        setChatMessages(prev => prev.map((msg, idx) => idx === messageIndex ? { ...msg, propuestaAplicada: false } : msg));
    }, []);

    // ============================================================================
    // Render
    // ============================================================================
    if (loading) {
        if (!mounted) return null;
        return createPortal(
            <div className="fixed inset-0 z-50 bg-gradient-to-br from-slate-900/80 via-slate-800/80 to-slate-900/80 backdrop-blur-md flex items-center justify-center animate-in fade-in">
                <div className="bg-white p-8 rounded-3xl flex flex-col items-center gap-4 shadow-2xl border border-gray-100">
                    <div className="relative">
                        <div className="absolute inset-0 bg-teal-400 blur-2xl opacity-40 animate-pulse rounded-full" />
                        <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-700 flex items-center justify-center shadow-xl">
                            <Loader2 className="w-7 h-7 animate-spin text-white" />
                        </div>
                    </div>
                    <div className="text-center">
                        <p className="font-black text-gray-800">Preparando tu Magic Builder</p>
                        <p className="text-xs text-gray-500 mt-1">Cargando tu perfil y plantillas…</p>
                    </div>
                </div>
            </div>,
            document.body
        );
    }

    if (isProfileEmpty) {
        if (!mounted) return null;
        return createPortal(
            <div className="fixed inset-0 z-50 bg-gradient-to-br from-slate-900/70 via-slate-800/70 to-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
                <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-gray-100 animate-in zoom-in-95 duration-300">
                    <div className="flex flex-col items-center text-center">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-100 to-pink-100 text-rose-500 flex items-center justify-center mb-4 shadow-lg">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                        </div>
                        <h3 className="text-xl font-black text-gray-900 mb-2">¡Tu perfil está muy vacío!</h3>
                        <p className="text-sm text-gray-500 mb-5 leading-relaxed">
                            Para generar tu currículum necesitas tener al menos uno de los siguientes apartados completos:
                        </p>
                        <div className="w-full text-left space-y-1.5 bg-gray-50 p-4 rounded-xl mb-6 text-xs text-gray-700 font-medium">
                            {['Biografía / Acerca de mí', 'Habilidades clave', 'Proyectos destacados', 'Formación académica adicional'].map(t => (
                                <div key={t} className="flex items-center gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                                    <span>{t}</span>
                                </div>
                            ))}
                        </div>
                        <div className="flex gap-3 w-full">
                            <button
                                type="button"
                                onClick={onClose}
                                className="flex-1 py-3 px-4 border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-xl transition-colors text-sm"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => { onClose(); router.push("/perfil/editar/paso-1"); }}
                                className="flex-1 py-3 px-4 bg-gradient-to-r from-teal-600 to-emerald-700 hover:from-teal-700 hover:to-emerald-800 text-white font-bold rounded-xl transition-all text-sm shadow-md"
                            >
                                Editar Perfil
                            </button>
                        </div>
                    </div>
                </div>
            </div>,
            document.body
        );
    }

    if (!mounted) return null;

    return createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-md flex items-center justify-center p-2 sm:p-6 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full h-full max-w-[1400px] flex flex-col overflow-hidden border border-gray-200/60 animate-in zoom-in-95 duration-300">
                <MagicCVHeader
                    autoSaveStatus={autoSaveStatus}
                    hasUnsavedChanges={hasUnsavedChanges}
                    saving={saving}
                    asistenteDisponible={asistenteDisponible}
                    showAssistant={showAssistant}
                    onToggleAssistant={() => setShowAssistant(v => !v)}
                    onClose={onClose}
                    onManualSave={handleManualSave}
                />

                {/* Mobile Tabs */}
                <div className="flex xl:hidden bg-gray-50 border-b border-gray-200">
                    <button
                        onClick={() => setActiveTab('edit')}
                        className={cn(
                            "flex-1 py-3 text-xs font-bold flex items-center justify-center gap-2 transition-colors",
                            activeTab === 'edit'
                                ? 'text-teal-700 border-b-2 border-teal-700 bg-white'
                                : 'text-gray-500 hover:bg-gray-100'
                        )}
                    >
                        <Edit2 className="w-3.5 h-3.5" /> Editor
                    </button>
                    <button
                        onClick={() => setActiveTab('preview')}
                        className={cn(
                            "flex-1 py-3 text-xs font-bold flex items-center justify-center gap-2 transition-colors",
                            activeTab === 'preview'
                                ? 'text-teal-700 border-b-2 border-teal-700 bg-white'
                                : 'text-gray-500 hover:bg-gray-100'
                        )}
                    >
                        <Eye className="w-3.5 h-3.5" /> Live Preview
                    </button>
                </div>

                <div className="flex-1 flex overflow-hidden relative bg-gray-100">
                    {/* Editor */}
                    <div className={cn(
                        "w-full xl:w-[500px] 2xl:w-[600px] bg-gray-50 border-r border-gray-200 flex flex-col",
                        activeTab !== 'edit' && 'hidden xl:flex'
                    )}>
                        <div className="flex-1 overflow-y-auto p-4 lg:p-5 space-y-5">
                            <TemplateSelector
                                templates={PLANTILLAS_CONFIG}
                                selectedId={selectedTemplate}
                                onSelect={setSelectedTemplate}
                            />

                            <hr className="border-gray-200" />

                            <VisualSettings
                                accentColor={accentColor}
                                showPhoto={showPhoto}
                                singlePage={singlePage}
                                fontSize={fontSize}
                                lineSpacing={lineSpacing}
                                fontFamily={fontFamily}
                                onAccentColorChange={setAccentColor}
                                onShowPhotoChange={setShowPhoto}
                                onSinglePageChange={setSinglePage}
                                onFontSizeChange={setFontSize}
                                onLineSpacingChange={setLineSpacing}
                                onFontFamilyChange={setFontFamily}
                            />

                            <hr className="border-gray-200" />

                            <SectionOrder
                                sections={sections}
                                onReorder={handleReorder}
                                onMoveUp={handleMoveUp}
                                onMoveDown={handleMoveDown}
                                onToggle={handleToggleSection}
                            />

                            <hr className="border-gray-200" />

                            <BioSection
                                carrera={data.carrera}
                                bio={data.bio}
                                showCarrera={showCarrera}
                                onToggleCarrera={() => setShowCarrera(v => !v)}
                                onBioChange={handleBioChange}
                            />

                            <ExperienciasSection
                                experiencias={data.experiencias}
                                hiddenIds={hiddenExperiences}
                                onChange={handleExperienciaChange}
                                onLogroChange={handleLogroChange}
                                onToggleVisibility={(id) => toggleItemVisibility('experiencias', id)}
                            />

                            <ProyectosSection
                                proyectos={data.proyectos}
                                hiddenIds={hiddenProjects}
                                onChange={handleProyectoChange}
                                onPuntoChange={handleProyectoPuntoChange}
                                onToggleVisibility={(id) => toggleItemVisibility('proyectos', id)}
                            />

                            <EducacionSection
                                educacion={data.educacion_extra}
                                hiddenIds={hiddenEducations}
                                onChange={handleEducacionChange}
                                onToggleVisibility={(id) => toggleItemVisibility('educacion', id)}
                            />

                            <div className="pb-4" />
                        </div>

                        {/* Action bar */}
                        <div className="p-4 bg-white border-t border-gray-200 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-10 shrink-0">
                            <button
                                onClick={handleManualSave}
                                disabled={saving}
                                className="w-full py-3.5 bg-gradient-to-r from-teal-600 via-emerald-600 to-teal-700 hover:from-teal-700 hover:via-emerald-700 hover:to-teal-800 text-white font-bold rounded-xl shadow-lg hover:shadow-teal-900/30 transition-all flex items-center justify-center gap-2 group disabled:opacity-70 text-sm relative overflow-hidden"
                            >
                                <div className="absolute inset-0 bg-[linear-gradient(45deg,transparent_25%,rgba(255,255,255,0.15)_50%,transparent_75%)] bg-[length:200%_200%] group-hover:animate-[shimmer_2s_infinite] pointer-events-none" />
                                {saving ? (
                                    <Loader2 className="w-5 h-5 animate-spin relative z-10" />
                                ) : (
                                    <Save className="w-5 h-5 group-hover:scale-110 transition-transform relative z-10" />
                                )}
                                <span className="relative z-10">{saving ? "Generando PDF y guardando…" : "Guardar Diseño y Generar PDF"}</span>
                            </button>
                        </div>
                    </div>

                    {/* Preview */}
                    <div className={cn(
                        "flex-1 bg-gradient-to-br from-slate-200 via-gray-200 to-slate-300 relative",
                        activeTab !== 'preview' && 'hidden xl:block'
                    )}>
                        <MagicCVPreview previewData={previewData} />
                    </div>

                    {/* Assistant Drawer */}
                    {asistenteDisponible && (
                        <AssistantDrawer
                            open={showAssistant}
                            messages={chatMessages}
                            userInput={userInput}
                            sendingChat={sendingChat}
                            focusSection={focusSection}
                            hasProyectos={!!(data?.proyectos && data.proyectos.length > 0)}
                            onClose={() => setShowAssistant(false)}
                            onChangeUserInput={setUserInput}
                            onSubmit={handleSendChatMessage}
                            onChangeFocusSection={setFocusSection}
                            onApplyProposal={aplicarPropuesta}
                            onRevertProposal={deshacerPropuesta}
                            uso={usoAsistente}
                        />
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}
