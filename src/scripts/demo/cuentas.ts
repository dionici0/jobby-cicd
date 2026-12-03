import { randomBytes } from "node:crypto";
import { z } from "zod";
import { EMPRESAS_DEMO } from "./datos/empresas";
import { ESTUDIANTES_DEMO } from "./datos/estudiantes";

// Las cinco cuentas para exponer: dos estudiantes, dos empresas y una persona de la escuela. Por omisión usan los
// correos inventados de los datos y una contraseña al azar; `--cuentas <archivo.json>` les pone correos de verdad (el
// admin recibe un correo cada vez que una empresa envía su solicitud) y, si se quiere, la contraseña.

export const CUENTAS = ["admin", "empresa1", "empresa2", "estudiante1", "estudiante2"] as const;
export type ClaveCuenta = (typeof CUENTAS)[number];

export type CuentaDemo = { correo: string; password: string; passwordGenerada: boolean };
export type AdminDemo = CuentaDemo & { nombre: string; apellidoPaterno: string; apellidoMaterno: string | null };
export type CuentasDemo = { admin: AdminDemo } & Record<Exclude<ClaveCuenta, "admin">, CuentaDemo>;

export const ADMIN_POR_OMISION = {
    correo: "vinculacion@utchetumal-demo.invalid",
    nombre: "Rosa María",
    apellidoPaterno: "Ek",
    apellidoMaterno: "Chan",
};

const cuentaSchema = z.object({
    correo: z.string().trim().toLowerCase().email("Correo inválido"),
    password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres").optional(),
});
const archivoSchema = z.object({
    admin: cuentaSchema.extend({ nombre: z.string().trim().min(2).optional(), apellidoPaterno: z.string().trim().min(2).optional(), apellidoMaterno: z.string().trim().optional() }).optional(),
    empresa1: cuentaSchema.optional(),
    empresa2: cuentaSchema.optional(),
    estudiante1: cuentaSchema.optional(),
    estudiante2: cuentaSchema.optional(),
}).strict();

/** 18 caracteres al azar, legibles. */
export function generarPassword(): string {
    return `Joby-${randomBytes(12).toString("base64url")}`;
}

function correoDeDatos(clave: Exclude<ClaveCuenta, "admin">): string {
    const cuenta = clave.startsWith("empresa") ? EMPRESAS_DEMO.find((e) => e.demo === clave) : ESTUDIANTES_DEMO.find((e) => e.demo === clave);
    if (!cuenta) throw new Error(`Los datos no tienen la cuenta de demostración «${clave}».`);
    return cuenta.correo;
}

/** Las cuentas con lo que trae el archivo (`unknown`: el JSON tal cual) y lo demás por omisión. */
export function armarCuentas(archivo: unknown = {}): CuentasDemo {
    const resultado = archivoSchema.safeParse(archivo);
    if (!resultado.success) {
        const problema = resultado.error.issues[0];
        throw new Error(`El archivo de cuentas no es válido (${problema.path.join(".") || "raíz"}): ${problema.message}`);
    }
    const datos = resultado.data;
    const cuenta = (correo: string, password?: string): CuentaDemo =>
        ({ correo, password: password ?? generarPassword(), passwordGenerada: !password });
    const cuentas: CuentasDemo = {
        admin: {
            ...cuenta(datos.admin?.correo ?? ADMIN_POR_OMISION.correo, datos.admin?.password),
            nombre: datos.admin?.nombre ?? ADMIN_POR_OMISION.nombre,
            apellidoPaterno: datos.admin?.apellidoPaterno ?? ADMIN_POR_OMISION.apellidoPaterno,
            apellidoMaterno: datos.admin?.apellidoMaterno ?? (datos.admin ? null : ADMIN_POR_OMISION.apellidoMaterno),
        },
        empresa1: cuenta(datos.empresa1?.correo ?? correoDeDatos("empresa1"), datos.empresa1?.password),
        empresa2: cuenta(datos.empresa2?.correo ?? correoDeDatos("empresa2"), datos.empresa2?.password),
        estudiante1: cuenta(datos.estudiante1?.correo ?? correoDeDatos("estudiante1"), datos.estudiante1?.password),
        estudiante2: cuenta(datos.estudiante2?.correo ?? correoDeDatos("estudiante2"), datos.estudiante2?.password),
    };
    const correos = CUENTAS.map((c) => cuentas[c].correo);
    if (new Set(correos).size !== correos.length) throw new Error("Dos cuentas de demostración tienen el mismo correo.");
    return cuentas;
}

/** El correo final de cada empresa y estudiante: el de los datos, salvo en las cuentas de demostración. */
export function correoFinal(cuentas: CuentasDemo, cuenta: { correo: string; demo?: Exclude<ClaveCuenta, "admin"> }): string {
    return cuenta.demo ? cuentas[cuenta.demo].correo : cuenta.correo;
}
