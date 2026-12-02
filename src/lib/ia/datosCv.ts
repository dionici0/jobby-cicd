// Forma y límites de los datos de un CV analizado (KAN-48). Sin dependencias de servidor: lo usan `cv-upload` para
// acomodar lo que devuelve la IA, el importador del navegador para limitar lo que el estudiante edita e `importar-ia`
// para validar lo que llega. Así un CV largo no termina en un error al guardar, con el análisis ya gastado.

import { normalizarListaHabilidades } from "@/lib/habilidades";

export const LIMITES_IMPORTAR = {
    resumen: 2_000,
    habilidades: 50,
    idiomas: 20,
    /** Cada habilidad o idioma. */
    etiqueta: 100,
    experiencias: 30,
    empresa: 200,
    /** `ExperienciaEstudiante.puestoFuncion` es VarChar(140). */
    puesto: 140,
    logros: 20,
    logro: 1_000,
    estudios: 30,
    titulo: 200,
    institucion: 200,
    anioMinimo: 1950,
    anioMaximo: 2100,
} as const;

export interface ExperienciaCv {
    empresa: string;
    puesto: string;
    logros: string[];
    /** AAAA-MM-DD, o "" si la IA no la trajo clara: el estudiante la llena antes de guardar. */
    fechaInicio: string;
    fechaFin: string;
}

export interface EstudioCv {
    titulo: string;
    institucion: string;
    año: number | null;
}

export interface DatosCv {
    resumen: string;
    habilidades: string[];
    idiomas: string[];
    experiencias: ExperienciaCv[];
    educacion: EstudioCv[];
}

const FECHA = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

function texto(valor: unknown, max: number): string {
    return typeof valor === "string" ? valor.trim().slice(0, max) : "";
}

function lista(valor: unknown, maxElementos: number, maxCaracteres: number): string[] {
    if (!Array.isArray(valor)) return [];
    const vistos = new Set<string>();
    const resultado: string[] = [];
    for (const elemento of valor) {
        const limpio = texto(elemento, maxCaracteres);
        if (!limpio || vistos.has(limpio.toLowerCase())) continue;
        vistos.add(limpio.toLowerCase());
        resultado.push(limpio);
        if (resultado.length === maxElementos) break;
    }
    return resultado;
}

/** «2020», «2020-03» y «2020-03-15» pasan a AAAA-MM-DD; cualquier otra cosa (o una fecha que no existe) queda vacía. */
export function normalizarFecha(valor: unknown): string {
    const coincidencia = typeof valor === "string" ? FECHA.exec(valor.trim()) : null;
    if (!coincidencia) return "";
    const [, anio, mes = "01", dia = "01"] = coincidencia;
    const fecha = `${anio}-${mes}-${dia}`;
    const instante = new Date(`${fecha}T00:00:00Z`);
    return !Number.isNaN(instante.getTime()) && instante.toISOString().slice(0, 10) === fecha ? fecha : "";
}

function anio(valor: unknown): number | null {
    const numero = typeof valor === "string" ? Number(valor) : valor;
    return typeof numero === "number" && Number.isInteger(numero) &&
        numero >= LIMITES_IMPORTAR.anioMinimo && numero <= LIMITES_IMPORTAR.anioMaximo ? numero : null;
}

function objetos(valor: unknown, max: number): Record<string, unknown>[] {
    return Array.isArray(valor)
        ? valor.filter((e): e is Record<string, unknown> => !!e && typeof e === "object" && !Array.isArray(e)).slice(0, max)
        : [];
}

/** Acomoda cualquier respuesta de la IA a la forma esperada, con los límites de `LIMITES_IMPORTAR`. */
export function normalizarDatosCv(crudo: unknown): DatosCv {
    const datos = crudo && typeof crudo === "object" && !Array.isArray(crudo) ? crudo as Record<string, unknown> : {};
    const L = LIMITES_IMPORTAR;
    return {
        resumen: texto(datos.resumen, L.resumen),
        // DEC-089: la vista previa muestra lo que se va a guardar (forma del catálogo, sin repetidas, hasta 15)
        habilidades: normalizarListaHabilidades(lista(datos.habilidades, L.habilidades, L.etiqueta)),
        idiomas: lista(datos.idiomas, L.idiomas, L.etiqueta),
        experiencias: objetos(datos.experiencias, L.experiencias).map((exp) => ({
            empresa: texto(exp.empresa, L.empresa),
            puesto: texto(exp.puesto, L.puesto),
            logros: lista(exp.logros, L.logros, L.logro),
            fechaInicio: normalizarFecha(exp.fechaInicio),
            fechaFin: normalizarFecha(exp.fechaFin),
        })),
        educacion: objetos(datos.educacion, L.estudios).map((edu) => ({
            titulo: texto(edu.titulo, L.titulo),
            institucion: texto(edu.institucion, L.institucion),
            año: anio(edu.año),
        })),
    };
}

export function cvSinDatos(datos: DatosCv): boolean {
    return !datos.resumen && datos.habilidades.length === 0 && datos.idiomas.length === 0 &&
        datos.experiencias.length === 0 && datos.educacion.length === 0;
}
