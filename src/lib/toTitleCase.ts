/**
 * Capitaliza la primera letra de cada palabra: "diego beltran" → "Diego Beltran". Una palabra empieza en cualquier
 * letra, también con acento (HZ-122: con `\w`, «Ángel» quedaba «ÁNgel»).
 */
export function toTitleCase(str: string): string {
    return str.trim().replace(/\p{L}\S*/gu, (txt) =>
        txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase()
    );
}
