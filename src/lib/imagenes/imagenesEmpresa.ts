import { createHash } from "node:crypto";
import { encodeId } from "@/lib/hash";

// HZ-133: el logo, el banner y las fotos de la empresa se guardan en la base como `data:` en base64 (P-GEN-06). Dentro
// del HTML pesan el doble, porque van en la página y otra vez en los datos de React. Las vistas las piden por una
// dirección propia (`/api/imagenes/empresa/…`), que el navegador guarda en caché. Dónde se guardan no cambia: si después
// se mudan a disco o a un servicio de archivos, solo cambia la ruta.

export type ImagenEmpresa = "logo" | "banner" | `foto-${number}`;

const PREFIJO_DATOS = "data:";
// Los únicos tipos que guarda `guardarArchivo`; cualquier otra cosa no se sirve
const IMAGEN_GUARDADA = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
const FOTO = /^foto-(\d{1,3})$/;

/** Cambia cuando cambia la imagen: así la dirección se puede guardar en caché sin mostrar una imagen vieja. */
export function huellaImagen(valor: string): string {
    return createHash("sha256").update(valor).digest("hex").slice(0, 12);
}

/** La dirección para mostrar una imagen guardada de la empresa. Una dirección normal (http) se deja igual. */
export function urlImagenEmpresa(empresaId: number, imagen: ImagenEmpresa, valor: string | null | undefined): string | null {
    if (!valor) return null;
    if (!valor.startsWith(PREFIJO_DATOS)) return valor;
    return `/api/imagenes/empresa/${encodeId(empresaId)}/${imagen}?v=${huellaImagen(valor)}`;
}

/** Las direcciones de la galería; cada foto se pide por su lugar en la lista. */
export function urlsFotosEmpresa(empresaId: number, fotos: string[] | null | undefined): string[] {
    return (fotos ?? []).flatMap((foto, lugar) => {
        const url = urlImagenEmpresa(empresaId, `foto-${lugar}`, foto);
        return url ? [url] : [];
    });
}

/** De qué columna sale la imagen que pide la dirección («logo», «banner» o «foto-N»); `null` si no es ninguna. */
export type ImagenPedida = { columna: "logo_url" | "banner_url" } | { columna: "fotos_empresa"; lugar: number };

export function imagenPedida(imagen: string): ImagenPedida | null {
    if (imagen === "logo") return { columna: "logo_url" };
    if (imagen === "banner") return { columna: "banner_url" };
    const foto = FOTO.exec(imagen);
    return foto ? { columna: "fotos_empresa", lugar: Number(foto[1]) } : null;
}

/** La imagen guardada que corresponde a lo pedido, de la fila leída con esa columna. */
export function imagenGuardada(
    fila: { logo_url?: string | null; banner_url?: string | null; fotos_empresa?: string[] },
    pedida: ImagenPedida,
): string | null {
    if (pedida.columna === "fotos_empresa") return fila.fotos_empresa?.[pedida.lugar] ?? null;
    return fila[pedida.columna] ?? null;
}

/** El tipo y los bytes de una imagen guardada como `data:`; `null` si no es una imagen de las que se guardan. */
export function leerImagenGuardada(valor: string | null): { tipo: string; bytes: Buffer } | null {
    const partes = valor ? IMAGEN_GUARDADA.exec(valor) : null;
    return partes ? { tipo: partes[1], bytes: Buffer.from(partes[2], "base64") } : null;
}
