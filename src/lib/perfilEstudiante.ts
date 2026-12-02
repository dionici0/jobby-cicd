/**
 * Cálculo de progreso del perfil estudiantil (lógica compartida servidor/cliente).
 */

export type EstudianteParaProgreso = {
    estado: string | null;
    municipio: string | null;
    bio: string | null;
    habilidades: string[];
    foto_perfil_url: string | null;
    cvArchivoId: number | null;
    /** Modelo anterior; ya no se edita, pero sigue contando. */
    experiencias: unknown[];
    /** HZ-09: las experiencias que el estudiante agrega en `/perfil` (`ExperienciaEstudiante`). */
    experienciasAcreditadas: unknown[];
    proyectos: unknown[];
};

export type ResultadoProgresoEstudiante = {
    progreso: number;
    /** Con porcentajes — barra de completar perfil (antes del hito) */
    faltantes: string[];
    /** Sin porcentajes — avisos tras el hito de completado */
    faltantesAlerta: string[];
};

const LABELS = {
    ubicacion: { conPct: "Ubicación y Biografía (+20%)", sinPct: "Ubicación y Biografía" },
    habilidades: { conPct: "Habilidades (+20%)", sinPct: "Habilidades" },
    foto: { conPct: "Foto de Perfil (+15%)", sinPct: "Foto de Perfil" },
    cv: { conPct: "Currículum Vitae (+15%)", sinPct: "Currículum Vitae" },
    portafolio: { conPct: "Experiencia o Proyectos (+10%)", sinPct: "Experiencia o Proyectos" },
} as const;

export function calcularProgresoEstudiante(estudiante: EstudianteParaProgreso): ResultadoProgresoEstudiante {
    let progreso = 20;
    const faltantes: string[] = [];
    const faltantesAlerta: string[] = [];

    // La biografía cuenta como en los requisitos para postular: con texto, no solo espacios
    if (estudiante.estado && estudiante.municipio && estudiante.bio?.trim()) {
        progreso += 20;
    } else {
        faltantes.push(LABELS.ubicacion.conPct);
        faltantesAlerta.push(LABELS.ubicacion.sinPct);
    }

    if (estudiante.habilidades && estudiante.habilidades.length > 0) {
        progreso += 20;
    } else {
        faltantes.push(LABELS.habilidades.conPct);
        faltantesAlerta.push(LABELS.habilidades.sinPct);
    }

    if (estudiante.foto_perfil_url) {
        progreso += 15;
    } else {
        faltantes.push(LABELS.foto.conPct);
        faltantesAlerta.push(LABELS.foto.sinPct);
    }

    if (estudiante.cvArchivoId) {
        progreso += 15;
    } else {
        faltantes.push(LABELS.cv.conPct);
        faltantesAlerta.push(LABELS.cv.sinPct);
    }

    if (estudiante.experiencias.length > 0 || estudiante.experienciasAcreditadas.length > 0 || estudiante.proyectos.length > 0) {
        progreso += 10;
    } else {
        faltantes.push(LABELS.portafolio.conPct);
        faltantesAlerta.push(LABELS.portafolio.sinPct);
    }

    return { progreso, faltantes, faltantesAlerta };
}

/** Lo que mira la revisión para postular; nada más. */
export type EstudianteParaPostular = {
    estado: string | null;
    municipio: string | null;
    bio: string | null;
    habilidades: string[];
    cvArchivoId: number | null;
};

type RequisitoParaPostular = {
    clave: "ubicacion" | "bio" | "habilidad" | "cv";
    /** Para las listas: el aviso «Perfil Incompleto» y el del perfil con la vacante guardada. */
    etiqueta: string;
    /** Para la frase «Para postular te falta: …». */
    enFrase: string;
    cumple: (estudiante: EstudianteParaPostular) => boolean;
};

/**
 * RN-POS-02 (DEC-039): lo que el perfil actual debe tener para postular. Es la única lista: la usan la
 * acción de postular (también desde la app), el botón y los avisos de la vacante, el aviso del perfil y
 * el regreso a la vacante después del registro (RN-CTA-16). Foto y experiencia no se piden; la barra de
 * avance las sigue sugiriendo.
 */
export const REQUISITOS_PARA_POSTULAR: readonly RequisitoParaPostular[] = [
    { clave: "ubicacion", etiqueta: "Estado y municipio", enFrase: "estado y municipio", cumple: (e) => Boolean(e.estado && e.municipio) },
    { clave: "bio", etiqueta: "Biografía", enFrase: "biografía", cumple: (e) => Boolean(e.bio?.trim()) },
    { clave: "habilidad", etiqueta: "Al menos una habilidad", enFrase: "al menos una habilidad", cumple: (e) => (e.habilidades?.length ?? 0) > 0 },
    { clave: "cv", etiqueta: "CV", enFrase: "CV", cumple: (e) => Boolean(e.cvArchivoId) },
];

/** Los campos que piden los requisitos, para un `select` de Prisma. */
export const SELECT_REQUISITOS_PARA_POSTULAR = {
    estado: true, municipio: true, bio: true, habilidades: true, cvArchivoId: true,
} as const;

/** RN-POS-02: los requisitos que le faltan, en el orden de la lista. */
export function faltantesParaPostular(estudiante: EstudianteParaPostular): RequisitoParaPostular[] {
    return REQUISITOS_PARA_POSTULAR.filter((requisito) => !requisito.cumple(estudiante));
}

/** «Para postular te falta: biografía y CV.» */
export function mensajeFaltaParaPostular(faltantes: readonly { enFrase: string }[]): string {
    const partes = faltantes.map((f) => f.enFrase);
    const lista = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : partes[0] ?? "";
    return `Para postular te falta: ${lista}.`;
}

/**
 * El perfil actual tiene lo necesario para postular (RN-POS-02). Haber llegado al 100 % alguna vez ya no
 * basta (DEC-039): si borró su CV, no puede postular hasta subir otro.
 */
export function perfilListoParaPostular(estudiante: EstudianteParaPostular): boolean {
    return faltantesParaPostular(estudiante).length === 0;
}
