import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// HZ-124: el Magic Resume toma las experiencias de «Mi Perfil» (`ExperienciaEstudiante`), no el modelo anterior
// `Experiencia`, que la web ya no escribe. Lo que el estudiante retoca en el Magic Resume (puesto, empresa, viñetas) se
// guarda en su borrador del CV, sin tocar el perfil: así no cambia la experiencia original ni su estado de confirmación.
// Cada retoque guarda solo el campo que cambió y la huella del texto del perfil del que partió: si después el estudiante
// cambia ese campo en «Mi Perfil», el CV muestra lo nuevo del perfil y el retoque deja de valer.

/** Lo que el CV necesita de cada experiencia del perfil. */
export const SELECT_EXPERIENCIA_CV = {
    id: true,
    puestoFuncion: true,
    empresaNombreExterno: true,
    fechaInicio: true,
    fechaFin: true,
    esActual: true,
    actividades: true,
    aportacionLogro: true,
    empresa: { select: { nombre_comercial: true } },
} satisfies Prisma.ExperienciaEstudianteSelect;

/**
 * Las del perfil, como en la copia del perfil al postular: las ligadas a una postulación (`postulacionId`, las que Joby
 * creaba al seleccionar hasta DEC-065) no cuentan.
 */
export function experienciasDelPerfil(estudianteId: number): Prisma.ExperienciaEstudianteWhereInput {
    return { estudianteId, postulacionId: null };
}

export const ORDEN_EXPERIENCIAS_CV = [{ fechaInicio: "desc" }, { id: "desc" }] satisfies Prisma.ExperienciaEstudianteOrderByWithRelationInput[];

type ExperienciaLeida = Prisma.ExperienciaEstudianteGetPayload<{ select: typeof SELECT_EXPERIENCIA_CV }>;

export type ExperienciaCV = {
    id: number;
    puesto: string;
    empresa: string;
    logros: string[];
    fechaInicio: Date;
    fechaFin: Date | null;
};

type Retoque<T> = { valor: T; desde: string };
/** Los campos que el estudiante cambió en el Magic Resume; `desde` es la huella del texto del perfil que tenía. */
export type RetoqueExperiencia = { puesto?: Retoque<string>; empresa?: Retoque<string>; logros?: Retoque<string[]> };
/** Los retoques del Magic Resume, por id de experiencia. */
export type RetoquesExperiencias = Record<string, RetoqueExperiencia>;

type TextosEditados = Pick<ExperienciaCV, "puesto" | "empresa" | "logros">;

// Mismo largo que la columna del puesto; holgados para lo demás, que en el perfil no tiene tope
const LARGO_MAXIMO_PUESTO = 140;
const LARGO_MAXIMO_EMPRESA = 200;
const LARGO_MAXIMO_VINETA = 2000;
const MAXIMO_VINETAS = 50;

/** Una viñeta por renglón de las actividades y del logro, sin guiones ni viñetas al inicio. */
function vinetas(...textos: (string | null)[]): string[] {
    return textos
        .flatMap((texto) => (texto ?? "").split(/\r?\n/))
        .map((renglon) => renglon.replace(/^\s*[-•*]\s*/, "").trim())
        .filter(Boolean);
}

function huella(valor: string | string[]): string {
    return createHash("sha256").update(JSON.stringify(valor)).digest("hex").slice(0, 16);
}

/** La experiencia del perfil como la muestra el CV, sin retoques. */
export function experienciaParaCV(experiencia: ExperienciaLeida): ExperienciaCV {
    return {
        id: experiencia.id,
        puesto: experiencia.puestoFuncion,
        empresa: experiencia.empresaNombreExterno ?? experiencia.empresa?.nombre_comercial ?? "",
        logros: vinetas(experiencia.actividades, experiencia.aportacionLogro),
        fechaInicio: experiencia.fechaInicio,
        fechaFin: experiencia.esActual ? null : experiencia.fechaFin,
    };
}

/** El valor retocado mientras el perfil siga como estaba al retocarlo; si cambió, manda el perfil. */
function vigente<T extends string | string[]>(retoque: Retoque<T> | undefined, delPerfil: T): T {
    return retoque && retoque.desde === huella(delPerfil) ? retoque.valor : delPerfil;
}

export function conRetoques(experiencia: ExperienciaCV, retoque: RetoqueExperiencia | undefined): ExperienciaCV {
    if (!retoque) return experiencia;
    return {
        ...experiencia,
        puesto: vigente(retoque.puesto, experiencia.puesto),
        empresa: vigente(retoque.empresa, experiencia.empresa),
        logros: vigente(retoque.logros, experiencia.logros),
    };
}

function textoValido(valor: unknown, largo: number): string | null {
    return typeof valor === "string" ? valor.slice(0, largo) : null;
}

function esLista(valor: unknown): valor is string[] {
    return Array.isArray(valor) && valor.every((v) => typeof v === "string");
}

function listaValida(valor: unknown): string[] | null {
    return esLista(valor) ? valor.slice(0, MAXIMO_VINETAS).map((v) => v.slice(0, LARGO_MAXIMO_VINETA)) : null;
}

function retoqueGuardado<T>(valor: unknown, validar: (v: unknown) => T | null): Retoque<T> | undefined {
    if (!valor || typeof valor !== "object") return undefined;
    const { valor: texto, desde } = valor as Record<string, unknown>;
    const valido = validar(texto);
    return valido !== null && typeof desde === "string" ? { valor: valido, desde } : undefined;
}

/** Los retoques guardados en el borrador; lo que no tenga la forma esperada se ignora. */
export function retoquesGuardados(estadoBorrador: unknown): RetoquesExperiencias {
    if (!estadoBorrador || typeof estadoBorrador !== "object" || Array.isArray(estadoBorrador)) return {};
    const guardados = (estadoBorrador as Record<string, unknown>).retoquesExperiencias;
    if (!guardados || typeof guardados !== "object" || Array.isArray(guardados)) return {};
    return Object.fromEntries(Object.entries(guardados).flatMap(([id, valor]) => {
        if (!valor || typeof valor !== "object") return [];
        const campos = valor as Record<string, unknown>;
        const retoque: RetoqueExperiencia = {
            puesto: retoqueGuardado(campos.puesto, (v) => textoValido(v, LARGO_MAXIMO_PUESTO)),
            empresa: retoqueGuardado(campos.empresa, (v) => textoValido(v, LARGO_MAXIMO_EMPRESA)),
            logros: retoqueGuardado(campos.logros, listaValida),
        };
        return retoque.puesto || retoque.empresa || retoque.logros ? [[id, retoque]] : [];
    }));
}

/** Lo que manda el editor, tal cual: se compara con el perfil antes de recortar nada. */
function textosEditados(fila: unknown): TextosEditados | null {
    if (!fila || typeof fila !== "object") return null;
    const { puesto, empresa, logros } = fila as Record<string, unknown>;
    return typeof puesto === "string" && typeof empresa === "string" && esLista(logros) ? { puesto, empresa, logros } : null;
}

/** Solo los campos que difieren del perfil, recortados a sus límites; sin diferencias no hay retoque. */
function retoqueContra(delPerfil: ExperienciaCV, editados: TextosEditados): RetoqueExperiencia | null {
    const retoque: RetoqueExperiencia = {};
    if (editados.puesto !== delPerfil.puesto) {
        retoque.puesto = { valor: editados.puesto.slice(0, LARGO_MAXIMO_PUESTO), desde: huella(delPerfil.puesto) };
    }
    if (editados.empresa !== delPerfil.empresa) {
        retoque.empresa = { valor: editados.empresa.slice(0, LARGO_MAXIMO_EMPRESA), desde: huella(delPerfil.empresa) };
    }
    if (huella(editados.logros) !== huella(delPerfil.logros)) {
        retoque.logros = { valor: listaValida(editados.logros) ?? [], desde: huella(delPerfil.logros) };
    }
    return retoque.puesto || retoque.empresa || retoque.logros ? retoque : null;
}

/**
 * Los retoques que manda el editor, solo de experiencias del perfil del estudiante (los ids vienen del navegador,
 * HZ-121). Cada experiencia que llega reemplaza su retoque anterior por lo que difiere del perfil; las que no llegan
 * conservan el suyo, y se olvidan los de las que ya borró.
 */
export function retoquesDelEditor(enviadas: unknown, perfil: ExperienciaCV[], previos: RetoquesExperiencias): RetoquesExperiencias {
    const porId = new Map(perfil.map((experiencia) => [experiencia.id, experiencia]));
    const retoques: RetoquesExperiencias = Object.fromEntries(
        Object.entries(previos).filter(([id]) => porId.has(Number(id))),
    );
    if (!Array.isArray(enviadas)) return retoques;
    for (const fila of enviadas) {
        const delPerfil = porId.get(Number((fila as { id?: unknown } | null)?.id));
        const editados = textosEditados(fila);
        if (!delPerfil || !editados) continue;
        const retoque = retoqueContra(delPerfil, editados);
        if (retoque) retoques[String(delPerfil.id)] = retoque;
        else delete retoques[String(delPerfil.id)];
    }
    return retoques;
}

/** Las experiencias del perfil del estudiante como las muestra su CV, sin retoques. */
export async function experienciasDelPerfilParaCV(estudianteId: number): Promise<ExperienciaCV[]> {
    const filas = await prisma.experienciaEstudiante.findMany({
        where: experienciasDelPerfil(estudianteId), select: SELECT_EXPERIENCIA_CV, orderBy: ORDEN_EXPERIENCIAS_CV,
    });
    return filas.map(experienciaParaCV);
}

/** Las experiencias del perfil con los retoques vigentes del borrador. */
export function aplicarRetoques(perfil: ExperienciaCV[], estadoBorrador: unknown): ExperienciaCV[] {
    const retoques = retoquesGuardados(estadoBorrador);
    return perfil.map((experiencia) => conRetoques(experiencia, retoques[String(experiencia.id)]));
}

/** Las experiencias del perfil del estudiante, como las muestra su CV, con los retoques vigentes de su borrador. */
export async function experienciasDelCV(estudianteId: number, estadoBorrador: unknown): Promise<ExperienciaCV[]> {
    return aplicarRetoques(await experienciasDelPerfilParaCV(estudianteId), estadoBorrador);
}
