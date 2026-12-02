// HZ-113: Vercel no acepta peticiones de más de 4.5 MB (responde 413 antes de llegar a Joby). Un archivo que se sube con
// una acción del servidor llega hasta 4 MB, con margen para el resto del formulario. Sin dependencias de servidor: lo
// usan también las pantallas, para avisar antes de enviar.

export const MAX_BYTES_ARCHIVO = 4 * 1024 * 1024;
export const TEXTO_MAX_ARCHIVO = "4 MB";
export const ARCHIVO_MUY_GRANDE = `El archivo no debe pesar más de ${TEXTO_MAX_ARCHIVO}.`;
