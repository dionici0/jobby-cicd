import { getSecreto, SECRETOS_OBLIGATORIOS } from "../../lib/env";
import { APAGADOS_SI_NO_EXISTEN, interpretarInterruptor, VARIABLES_INTERRUPTOR, type Interruptor } from "../../lib/interruptores";
import { claveProveedorIa, nombreProveedorIa, proveedorIaDesconocido } from "../../lib/ia/proveedorIa";

// Revisiones de `npm run produccion:revisar` (ticket 28, docs/produccion.md), sin base de datos ni archivos, para poder
// probarlas. Nunca devuelven el valor de una variable: solo si está, si sirve y qué hacer.

type Entorno = Record<string, string | undefined>;

export type Estado = "ok" | "aviso" | "falta";
export type Revision = { nombre: string; estado: Estado; detalle: string };

const LOCALES = ["localhost", "127.0.0.1", "::1", "[::1]"];

/** «servidor/base» de una URL de PostgreSQL, sin usuario ni contraseña. */
export function describirBase(url: string | undefined): string {
    if (!url?.trim()) return "(sin DATABASE_URL)";
    try {
        const u = new URL(url);
        return `${u.hostname}${u.port ? `:${u.port}` : ""}/${u.pathname.replace(/^\//, "") || "(sin nombre)"}`;
    } catch {
        return "(DATABASE_URL no es una URL válida)";
    }
}

/** El nombre de la base de una URL de PostgreSQL (lo que hay que escribir para confirmar la migración). */
export function nombreDeBase(url: string | undefined): string | null {
    try {
        return new URL(url ?? "").pathname.replace(/^\//, "") || null;
    } catch {
        return null;
    }
}

const tiene = (entorno: Entorno, nombre: string) => !!entorno[nombre]?.trim();

export function revisarVariables(entorno: Entorno): Revision[] {
    const r: Revision[] = [];

    const url = entorno.DATABASE_URL;
    if (!tiene(entorno, "DATABASE_URL")) {
        r.push({ nombre: "DATABASE_URL", estado: "falta", detalle: "La conexión a la base de producción." });
    } else if (describirBase(url).startsWith("(")) {
        r.push({ nombre: "DATABASE_URL", estado: "falta", detalle: "No es una URL de PostgreSQL válida." });
    } else {
        const host = new URL(url!).hostname;
        if (LOCALES.includes(host)) {
            r.push({ nombre: "DATABASE_URL", estado: "aviso", detalle: "Apunta a esta computadora, no a la base de producción." });
        } else if (/pgbouncer=true|-pooler\./i.test(url!)) {
            r.push({ nombre: "DATABASE_URL", estado: "aviso", detalle: "Es la conexión con pooler: sirve para Vercel, pero para migrar usa la conexión directa." });
        } else {
            r.push({ nombre: "DATABASE_URL", estado: "ok", detalle: describirBase(url) });
        }
    }

    const app = entorno.NEXT_PUBLIC_APP_URL?.trim();
    if (!app) {
        r.push({ nombre: "NEXT_PUBLIC_APP_URL", estado: "falta", detalle: "La dirección pública (correos, QR, enlaces). Se incrusta al compilar." });
    } else if (!/^https:\/\//.test(app) || LOCALES.some((l) => app.includes(l))) {
        r.push({ nombre: "NEXT_PUBLIC_APP_URL", estado: "aviso", detalle: "En producción debe ser la dirección https de Vercel o del dominio." });
    } else {
        r.push({ nombre: "NEXT_PUBLIC_APP_URL", estado: "ok", detalle: app });
    }

    for (const nombre of SECRETOS_OBLIGATORIOS) {
        try {
            getSecreto(nombre, entorno);
            r.push({ nombre, estado: "ok", detalle: "Definida." });
        } catch (e) {
            r.push({ nombre, estado: "falta", detalle: (e as Error).message });
        }
    }
    if (tiene(entorno, "SESSION_SECRET") && entorno.SESSION_SECRET === entorno.POSTULAR_INTENT_SECRET) {
        r.push({ nombre: "POSTULAR_INTENT_SECRET", estado: "falta", detalle: "Debe ser distinta de SESSION_SECRET." });
    }

    r.push(tiene(entorno, "CRON_SECRET")
        ? { nombre: "CRON_SECRET", estado: "ok", detalle: "Definida." }
        : { nombre: "CRON_SECRET", estado: "falta", detalle: "Sin ella la tarea diaria responde 401 y no corre nada (vencimientos, cierres, correos)." });

    // DEC-066 y DEC-087: con las dos claves gana ZeptoMail; para la presentación los correos salen por Resend
    if (tiene(entorno, "ZEPTOMAIL_TOKEN")) {
        r.push({ nombre: "Correo", estado: "aviso", detalle: "Saldrá por ZeptoMail. Para la presentación (DEC-087) deja ZEPTOMAIL_TOKEN vacía y usa RESEND_API_KEY." });
    } else if (tiene(entorno, "RESEND_API_KEY")) {
        r.push({ nombre: "Correo", estado: "ok", detalle: "Saldrá por Resend, con el remitente de jobychetumal.online (CORREO_REMITENTE si se define)." });
    } else {
        r.push({ nombre: "Correo", estado: "falta", detalle: "Sin RESEND_API_KEY ni ZEPTOMAIL_TOKEN no sale ningún correo y nadie puede registrarse." });
    }

    const encendido = (i: Interruptor) => interpretarInterruptor(entorno[VARIABLES_INTERRUPTOR[i]], !APAGADOS_SI_NO_EXISTEN.includes(i));
    // DEC-094: la clave que se revisa es la del proveedor elegido con IA_PROVEEDOR
    if (encendido("cvIa")) {
        const clave = claveProveedorIa(entorno);
        const proveedor = nombreProveedorIa(entorno);
        if (proveedorIaDesconocido(entorno)) {
            r.push({ nombre: "IA_PROVEEDOR", estado: "aviso", detalle: `«${entorno.IA_PROVEEDOR}» no es un proveedor: se usará MiniMax. Usa «gemini» o déjala vacía.` });
        }
        if (tiene(entorno, clave)) {
            r.push({ nombre: "CV con IA", estado: "ok", detalle: `Usará ${proveedor}.` });
        } else {
            r.push({ nombre: clave, estado: "aviso", detalle: `El CV con IA está encendido con ${proveedor}, pero sin ${clave} sus botones aparecen y siempre fallan.` });
        }
    }
    // DEC-088: en producción el reloj y la cartelera van apagados
    for (const i of ["reloj", "tv"] as const) {
        if (encendido(i)) {
            r.push({ nombre: VARIABLES_INTERRUPTOR[i], estado: "aviso", detalle: "En producción va apagado (DEC-088): ponla en «apagado»." });
        }
    }
    const estados = (Object.keys(VARIABLES_INTERRUPTOR) as Interruptor[]).map((i) => `${i} ${encendido(i) ? "encendido" : "apagado"}`);
    r.push({ nombre: "Interruptores", estado: "ok", detalle: estados.join(", ") });

    return r;
}

export type Historial = { nombre: string; terminada: boolean; revertida: boolean }[];

export type EstadoMigraciones =
    | { caso: "vacia" }
    | { caso: "sin-historial" }
    | { caso: "a-medias"; migraciones: string[] }
    | { caso: "con-historial"; pendientes: string[]; desconocidas: string[] };

/**
 * Compara las migraciones del repo con las aplicadas en la base. `historial` es null si la base no tiene la tabla
 * `_prisma_migrations`; `tablas` cuenta las tablas del esquema `public`.
 */
export function compararMigraciones(locales: string[], historial: Historial | null, tablas: number): EstadoMigraciones {
    if (historial === null) return tablas === 0 ? { caso: "vacia" } : { caso: "sin-historial" };
    const aMedias = historial.filter((m) => !m.terminada && !m.revertida).map((m) => m.nombre);
    if (aMedias.length) return { caso: "a-medias", migraciones: aMedias };
    const aplicadas = new Set(historial.filter((m) => m.terminada).map((m) => m.nombre));
    return {
        caso: "con-historial",
        pendientes: locales.filter((m) => !aplicadas.has(m)),
        desconocidas: [...aplicadas].filter((m) => !locales.includes(m)),
    };
}
