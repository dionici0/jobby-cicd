import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";
import { nombreDeBase } from "../produccion/revision";

// Las opciones de `npm run demo:sembrar` y `demo:verificar`, y a qué base apuntan. Por omisión trabajan sobre la base
// local del `.env`; para producción hace falta `--produccion --confirmar <nombre de la base>`, como `produccion:migrar`.

export type Opciones = {
    produccion: boolean;
    confirmar: string | null;
    env: string | null;
    cuentas: string | null;
    credenciales: string | null;
    reemplazar: boolean;
    /** Borra la siembra y no siembra de nuevo. */
    quitar: boolean;
};

const CON_VALOR = ["--confirmar", "--env", "--cuentas", "--credenciales"] as const;
const SIN_VALOR = ["--produccion", "--reemplazar", "--quitar"] as const;

export function leerOpciones(argv: string[]): Opciones {
    const opciones: Opciones = { produccion: false, confirmar: null, env: null, cuentas: null, credenciales: null, reemplazar: false, quitar: false };
    for (let i = 0; i < argv.length; i++) {
        const opcion = argv[i];
        if ((SIN_VALOR as readonly string[]).includes(opcion)) {
            opciones[opcion.slice(2) as "produccion" | "reemplazar" | "quitar"] = true;
        } else if ((CON_VALOR as readonly string[]).includes(opcion)) {
            const valor = argv[++i];
            if (!valor || valor.startsWith("--")) throw new Error(`Falta el valor de ${opcion}.`);
            opciones[opcion.slice(2) as "confirmar" | "env" | "cuentas" | "credenciales"] = valor;
        } else {
            throw new Error(`Opción desconocida: ${opcion}. Ver docs/siembra-demo.md.`);
        }
    }
    if (opciones.quitar && opciones.reemplazar) throw new Error("Usa --quitar o --reemplazar, no los dos.");
    return opciones;
}

const HOSTS_LOCALES = ["localhost", "127.0.0.1", "::1", "[::1]", ""];

export type Destino = { ok: true; base: string; local: boolean } | { ok: false; mensaje: string };

/** Sin `--produccion` solo se toca una base de esta computadora; con él, solo la que se confirma por nombre. */
export function revisarDestino(opciones: Pick<Opciones, "produccion" | "confirmar">, url: string | undefined): Destino {
    let host: string;
    try {
        host = new URL(url ?? "").hostname;
    } catch {
        return { ok: false, mensaje: "DATABASE_URL no es una URL de PostgreSQL válida." };
    }
    const base = nombreDeBase(url);
    if (!base) return { ok: false, mensaje: "DATABASE_URL no dice el nombre de la base." };
    const local = HOSTS_LOCALES.includes(host);
    if (!opciones.produccion) {
        return local ? { ok: true, base, local } : { ok: false, mensaje: `La base «${base}» no está en esta computadora. Para producción usa --produccion --confirmar ${base}.` };
    }
    if (opciones.confirmar !== base) {
        return { ok: false, mensaje: `Para tocar la base «${base}» escribe --confirmar ${base}.` };
    }
    return { ok: true, base, local };
}

/** Carga el archivo de variables (`.env`, o `.env.produccion` con `--produccion`); sus valores ganan a los de la terminal. */
export function cargarEntorno(opciones: Pick<Opciones, "produccion" | "env">, raiz: string): string {
    const archivo = path.resolve(raiz, opciones.env ?? (opciones.produccion ? ".env.produccion" : ".env"));
    if (!fs.existsSync(archivo)) throw new Error(`No existe ${archivo}.`);
    for (const [nombre, valor] of Object.entries(parseEnv(fs.readFileSync(archivo, "utf8")))) process.env[nombre] = valor;
    return archivo;
}

/** Donde quedan las contraseñas de las cuentas de demostración: fuera del repositorio. */
export function archivoCredenciales(opciones: Pick<Opciones, "credenciales">, base: string): string {
    return opciones.credenciales ? path.resolve(opciones.credenciales) : path.join(os.homedir(), ".joby-demo", `credenciales-${base}.json`);
}
