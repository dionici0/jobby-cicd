import { CATALOGO_HABILIDADES } from "@/lib/data/habilidades";

// Normalización de las habilidades (etiquetas) del perfil y de las vacantes (DEC-089, HZ-123). Tres capas:
// 1. Clave: para comparar, sin mayúsculas, acentos, espacios ni signos («Node.js» = «nodejs» = «Node JS»), conservando
//    «#» y «+» (C#, C++). Se compara igual contra igual, nunca «contiene»: «Java» no coincide con «JavaScript».
// 2. Catálogo con alias: «React.js», «reactjs» y «react» son «React».
// 3. Forma de mostrar: lo que coincide con el catálogo se guarda con su forma correcta; lo demás, como se escribió
//    (sin espacios de más y con 40 caracteres como máximo).
// Lo usan el perfil, el formulario de vacante, la importación con IA, el Magic Resume, la app y las recomendaciones.

/** Habilidades por perfil y por vacante. */
export const MAX_HABILIDADES = 15;
/** Caracteres por habilidad. */
export const LARGO_MAXIMO_HABILIDAD = 40;
/** Una habilidad fuera del catálogo se sugiere cuando ya la usan al menos tantos perfiles o vacantes distintos. */
export const USOS_PARA_SUGERIR = 2;

export function claveHabilidad(texto: string): string {
    return texto
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9#+]/g, "");
}

// Clave (del nombre o de un alias) → nombre correcto del catálogo
const NOMBRE_POR_CLAVE = new Map<string, string>();
// Nombre del catálogo → claves por las que se encuentra al buscar (la suya y las de sus alias)
const CLAVES_DE_BUSQUEDA = new Map<string, string[]>();
for (const { nombre, alias = [] } of CATALOGO_HABILIDADES) {
    const claves = [nombre, ...alias].map(claveHabilidad);
    for (const clave of claves) NOMBRE_POR_CLAVE.set(clave, nombre);
    CLAVES_DE_BUSQUEDA.set(nombre, claves);
}

export const NOMBRES_CATALOGO: readonly string[] = CATALOGO_HABILIDADES.map((h) => h.nombre);

/** El nombre del catálogo que corresponde al texto, o null si no está en el catálogo. */
export function nombreEnCatalogo(texto: string): string | null {
    return NOMBRE_POR_CLAVE.get(claveHabilidad(texto)) ?? null;
}

/** La forma en que se guarda una habilidad: la del catálogo si corresponde; si no, el texto limpio. */
export function normalizarHabilidad(texto: string): string {
    // NFC: los acentos escritos como letra + marca se guardan como una sola letra. El corte es por caracteres, no por
    // unidades UTF-16, para no partir un emoji a la mitad
    const unificado = texto.normalize("NFC").replace(/\s+/g, " ").trim();
    const limpio = Array.from(unificado).slice(0, LARGO_MAXIMO_HABILIDAD).join("").trim();
    if (!claveHabilidad(limpio)) return "";
    return nombreEnCatalogo(limpio) ?? limpio;
}

/** La clave con la que se comparan dos habilidades: la del nombre del catálogo, para que un alias cuente igual. */
export function claveComparacion(texto: string): string {
    return claveHabilidad(nombreEnCatalogo(texto) ?? texto);
}

/** Normaliza una lista: quita vacías y repetidas (por clave, se queda la primera) y corta en `max`. */
export function normalizarListaHabilidades(lista: readonly string[], max = MAX_HABILIDADES): string[] {
    const vistas = new Set<string>();
    const resultado: string[] = [];
    for (const cruda of lista) {
        const habilidad = normalizarHabilidad(cruda);
        const clave = claveComparacion(habilidad);
        if (!habilidad || vistas.has(clave)) continue;
        vistas.add(clave);
        resultado.push(habilidad);
        if (resultado.length === max) break;
    }
    return resultado;
}

/** Las habilidades de `requeridas` que el estudiante tiene y las que le faltan, comparando por clave. */
export function compararHabilidades(delEstudiante: readonly string[], requeridas: readonly string[]): {
    coincidentes: string[];
    faltantes: string[];
} {
    const suyas = new Set(delEstudiante.map(claveComparacion));
    const coincidentes: string[] = [];
    const faltantes: string[] = [];
    for (const requerida of requeridas) {
        if (!claveHabilidad(requerida)) continue;
        (suyas.has(claveComparacion(requerida)) ? coincidentes : faltantes).push(requerida);
    }
    return { coincidentes, faltantes };
}

/**
 * Las sugerencias para lo que se está escribiendo: las opciones cuya clave (o la de alguno de sus alias) contiene la
 * clave escrita, sin las que ya se agregaron. Primero las que empiezan igual.
 */
export function sugerirHabilidades(entrada: string, opciones: readonly string[], yaAgregadas: readonly string[], max = 5): string[] {
    const buscada = claveHabilidad(entrada);
    if (!buscada) return [];
    const agregadas = new Set(yaAgregadas.map(claveComparacion));
    const candidatas = opciones.filter((opcion) => !agregadas.has(claveComparacion(opcion)));
    const clavesDe = (opcion: string) => CLAVES_DE_BUSQUEDA.get(opcion) ?? [claveHabilidad(opcion)];
    const empiezan = candidatas.filter((o) => clavesDe(o).some((c) => c.startsWith(buscada)));
    const contienen = candidatas.filter((o) => !empiezan.includes(o) && clavesDe(o).some((c) => c.includes(buscada)));
    return [...empiezan, ...contienen].slice(0, max);
}

/**
 * Las opciones de sugerencia: el catálogo y, después, las habilidades fuera del catálogo que ya usan al menos
 * `USOS_PARA_SUGERIR` perfiles o vacantes distintos (una mal escrita una vez no aparece). Las variantes de una misma
 * clave cuentan juntas y se sugiere su forma más usada.
 */
export function opcionesDeSugerencia(usadas: readonly { texto: string; usos: number }[]): string[] {
    const porClave = new Map<string, { usos: number; formas: Map<string, number> }>();
    for (const { texto, usos } of usadas) {
        const habilidad = normalizarHabilidad(texto);
        if (!habilidad || nombreEnCatalogo(habilidad)) continue;
        const clave = claveComparacion(habilidad);
        const grupo = porClave.get(clave) ?? { usos: 0, formas: new Map<string, number>() };
        grupo.usos += usos;
        grupo.formas.set(habilidad, (grupo.formas.get(habilidad) ?? 0) + usos);
        porClave.set(clave, grupo);
    }
    const libres = [...porClave.values()]
        .filter((grupo) => grupo.usos >= USOS_PARA_SUGERIR)
        .sort((a, b) => b.usos - a.usos)
        .map((grupo) => [...grupo.formas.entries()].sort((a, b) => b[1] - a[1])[0][0]);
    return [...NOMBRES_CATALOGO, ...libres];
}
