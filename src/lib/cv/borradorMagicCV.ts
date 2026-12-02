import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { RetoquesExperiencias } from "./experienciasMagicCV";

// El borrador del Magic Resume: plantilla, estilos, secciones visibles y los retoques de las experiencias (HZ-124).
// Lo usan el guardado automático y el guardado del PDF.

export type ConfigBorradorMagicCV = {
    templateId?: string;
    accentColor?: string;
    showPhoto?: boolean;
    sections?: { id: string; visible: boolean }[];
    fontSize?: string;
    lineSpacing?: string;
    fontFamily?: string;
    singlePage?: boolean;
    showCarrera?: boolean;
    hiddenExperiences?: number[];
    hiddenProjects?: number[];
    hiddenEducations?: number[];
};

function estadoDeLaConfig(config: ConfigBorradorMagicCV) {
    return {
        showPhoto: config.showPhoto,
        sections: config.sections,
        fontSize: config.fontSize,
        lineSpacing: config.lineSpacing,
        fontFamily: config.fontFamily,
        singlePage: config.singlePage,
        showCarrera: config.showCarrera,
        hiddenExperiences: config.hiddenExperiences || [],
        hiddenProjects: config.hiddenProjects || [],
        hiddenEducations: config.hiddenEducations || [],
    };
}

/**
 * Guarda lo que llega (la configuración, los retoques o los dos) sobre el borrador anterior; lo que no llega se queda
 * como estaba. Sin nada que guardar, no escribe.
 */
export async function guardarBorradorMagicCV(
    estudianteId: number,
    estadoPrevio: unknown,
    cambios: { config?: ConfigBorradorMagicCV; retoquesExperiencias?: RetoquesExperiencias },
): Promise<void> {
    const { config, retoquesExperiencias } = cambios;
    if (!config && !retoquesExperiencias) return;
    const previo = estadoPrevio && typeof estadoPrevio === "object" && !Array.isArray(estadoPrevio) ? estadoPrevio : {};
    const draftState = {
        ...previo,
        ...(config ? estadoDeLaConfig(config) : {}),
        ...(retoquesExperiencias ? { retoquesExperiencias } : {}),
    } as Prisma.InputJsonObject;
    const plantilla = config ? { templateId: config.templateId, colorAcento: config.accentColor } : {};
    await prisma.magicCVDraft.upsert({
        where: { estudianteId },
        update: { ...plantilla, draftState },
        create: { estudianteId, ...plantilla, draftState },
    });
}
