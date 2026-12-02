import type { Metadata } from "next";
import { NextResponse } from "next/server";

/**
 * Interruptores de las funciones extra (RN-GEN-01, RN-GEN-02; DEC-058, DEC-060, DEC-085).
 *
 * Solo para el servidor: no se importa desde un componente "use client" (en el navegador estas
 * variables no existen y todo se vería encendido). Las páginas pasan el valor a sus componentes
 * cliente como prop, y las acciones y las APIs lo revisan antes de hacer nada, para que la pantalla
 * y la API nunca se contradigan.
 *
 * El reloj, las suscripciones, el CV con IA, el resumen diario de postulaciones y la cartelera `/tv` vienen encendidos
 * (PM, 2026-11-03, 2026-11-22 y 2026-11-29): la función se apaga
 * solo con un valor de apagado explícito (`VALORES_APAGADO`, sin distinguir mayúsculas ni espacios).
 * Si la variable no existe, está vacía o tiene cualquier otro valor, la función sigue como hoy.
 *
 * Los testimonios (DEC-085, PM 2026-11-20), el chat y la comunidad (PM 2026-11-24) y las acreditaciones e insignias
 * (DEC-090, PM 2026-11-29) vienen apagados: si la variable no existe o está vacía quedan apagados; se encienden con
 * cualquier valor que no sea de apagado (por ejemplo, `true`).
 *
 * Para agregar un interruptor (por ejemplo, el chat) basta una línea en `VARIABLES_INTERRUPTOR`.
 */

export const VARIABLES_INTERRUPTOR = {
    reloj: "INTERRUPTOR_RELOJ",
    suscripciones: "INTERRUPTOR_SUSCRIPCIONES",
    cvIa: "INTERRUPTOR_CV_IA",
    testimonios: "INTERRUPTOR_TESTIMONIOS",
    // KAN-43 (DEC-053): el resumen diario de postulaciones nuevas a cada empresa; viene encendido (PM, 2026-11-22)
    resumenPostulaciones: "INTERRUPTOR_RESUMEN_POSTULACIONES",
    // P-GEN-05 / DEC-058 (PM 2026-11-24): el chat y la comunidad vienen apagados hasta que se definan
    chat: "INTERRUPTOR_CHAT",
    comunidad: "INTERRUPTOR_COMUNIDAD",
    // DEC-087 (PM 2026-11-29): la cartelera pública `/tv`; viene encendida, para apagarla si no hay pantallas en el campus
    tv: "INTERRUPTOR_TV",
    // DEC-090 (PM 2026-11-29): la acreditación de estadías por la empresa y sus insignias; viene apagada hasta que se
    // defina su flujo (P-GEN-07). La trayectoria laboral del perfil (`ExperienciaEstudiante`) no depende de él
    acreditaciones: "INTERRUPTOR_ACREDITACIONES",
} as const;

export type Interruptor = keyof typeof VARIABLES_INTERRUPTOR;

/** DEC-085, PM 2026-11-24 y DEC-090: los que quedan apagados si la variable no existe o está vacía. */
export const APAGADOS_SI_NO_EXISTEN: readonly Interruptor[] = ["testimonios", "chat", "comunidad", "acreditaciones"];

export const VALORES_APAGADO: readonly string[] = ["false", "0", "off", "no", "apagado"];

export const MENSAJE_FUNCION_APAGADA = "Esta función no está disponible.";

/**
 * Sin valor (no existe o está vacía) toma `porDefecto`; con un valor de `VALORES_APAGADO` se apaga y con
 * cualquier otro se enciende.
 */
export function interpretarInterruptor(valor: string | undefined, porDefecto = true): boolean {
    const limpio = valor?.trim().toLowerCase();
    if (!limpio) return porDefecto;
    return !VALORES_APAGADO.includes(limpio);
}

/** Se lee en cada llamada: en Vercel, un cambio de variable se aplica en el siguiente despliegue. */
export function estaEncendido(interruptor: Interruptor): boolean {
    return interpretarInterruptor(
        process.env[VARIABLES_INTERRUPTOR[interruptor]],
        !APAGADOS_SI_NO_EXISTEN.includes(interruptor),
    );
}

/** Respuesta de una API cuya función está apagada: "no encontrado", como sus páginas. */
export function responderFuncionApagada() {
    return NextResponse.json({ error: MENSAJE_FUNCION_APAGADA }, { status: 404 });
}

/**
 * Los metadatos de una página que se apaga con un interruptor: con la función apagada la página responde "no
 * encontrado", y su título tampoco debe aparecer en la pestaña (RN-GEN-01, sin rastro). Se usa como
 * `export const generateMetadata = metadatosSiEncendido("chat", { title: "Mensajes" })`.
 */
export function metadatosSiEncendido(interruptor: Interruptor, metadatos: Metadata): () => Promise<Metadata> {
    return async () => (estaEncendido(interruptor) ? metadatos : {});
}
