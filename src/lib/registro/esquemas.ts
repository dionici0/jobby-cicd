// Reglas del registro compartidas por el formulario ("use client") y las acciones de servidor
// (RN-CTA-01, RN-CTA-02, RN-CTA-07). No importa nada de servidor: el navegador también lo carga.
import { z } from "zod";
import type { EstatusAcademico } from "@prisma/client";
import { correoEsInstitucional, MENSAJE_CORREO_NO_INSTITUCIONAL } from "@/lib/correoInstitucional";

/** Opciones de cuatrimestre que ofrece el formulario (1 a 11). */
export const CUATRIMESTRE_MAXIMO = 11;
/** RN-CTA-21 (DEC-013): Activo, con cuatrimestre, o Egresado. */
export const ESTATUS_ACADEMICOS_REGISTRO = ["ACTIVO", "EGRESADO"] as const satisfies readonly EstatusAcademico[];

/** RN-CTA-20: la matrícula tiene exactamente 10 números. */
export const MATRICULA_REGEX = /^\d{10}$/;
export const MENSAJE_MATRICULA_INVALIDA = "La matrícula debe tener exactamente 10 números";
/** RN-CTA-20: largo máximo del motivo con que la escuela corrige una matrícula. */
export const MAX_CARACTERES_MOTIVO_MATRICULA = 500;
/** Texto provisional (fila 10 de «Detalles por definir»). */
export const MENSAJE_MATRICULAS_DISTINTAS = "Las matrículas no coinciden. Revísala bien: después solo la escuela puede cambiarla.";
export const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;

/** Todo correo se guarda y se busca sin espacios y en minúsculas (RN-CTA-07). */
export function normalizarCorreo(correo: string): string {
    return correo.trim().toLowerCase();
}

function textoObligatorio(mensaje: string) {
    return z.string({ error: mensaje }).trim().min(2, mensaje);
}

function aceptacionObligatoria(mensaje: string) {
    return z.boolean({ error: mensaje }).refine((valor) => valor === true, mensaje);
}

/** Correo de cualquier dominio: el de las empresas (RN-CTA-02, RN-EMP-02). */
export const correoSchema = z.string({ error: "Ingresa tu correo." }).trim().toLowerCase().email("Correo inválido");

/** Estudiantes y egresados solo con el correo institucional (RN-CTA-01). */
export const correoInstitucionalSchema = correoSchema.refine(correoEsInstitucional, MENSAJE_CORREO_NO_INSTITUCIONAL);

const passwordSchema = z
    .string({ error: "La contraseña es obligatoria" })
    .min(8, "La contraseña debe tener al menos 8 caracteres");

const apellidoMaternoSchema = z.string({ error: "Apellido materno inválido" }).trim().optional();

/** Campos del registro de estudiante, sin reglas entre campos: el formulario los extiende. */
export const camposRegistroEstudiante = z.object({
    correo: correoInstitucionalSchema,
    password: passwordSchema,
    nombre: textoObligatorio("Tu nombre es requerido"),
    apellidoPaterno: textoObligatorio("Tu apellido paterno es requerido"),
    apellidoMaterno: apellidoMaternoSchema,
    matricula: z
        .string({ error: "La matrícula es obligatoria" })
        .trim()
        .regex(MATRICULA_REGEX, MENSAJE_MATRICULA_INVALIDA),
    // RN-CTA-20 (PM, 2026-11-05): se escribe dos veces, sin pegar, antes de crear la cuenta
    matriculaConfirmacion: z.string({ error: "Confirma tu matrícula" }).trim(),
    carreraId: z.string({ error: "Selecciona tu carrera" }).trim().regex(/^[1-9]\d{0,8}$/, "Selecciona tu carrera"),
    estatus_academico: z.enum(ESTATUS_ACADEMICOS_REGISTRO, { error: "Selecciona un estatus académico válido" }),
    periodo_academico: z.string({ error: "Selecciona en qué cuatrimestre estás" }).trim().optional(),
    aceptaTerminos: aceptacionObligatoria("Debes aceptar el Aviso de Privacidad y Términos para crear tu cuenta"),
});

type DatosPeriodo = { estatus_academico: string; periodo_academico?: string };

/** RN-CTA-20: la matrícula y su confirmación coinciden. */
export function validarConfirmacionMatricula(datos: { matricula: string; matriculaConfirmacion: string }, ctx: z.RefinementCtx) {
    if (datos.matricula.trim() === datos.matriculaConfirmacion.trim()) return;
    ctx.addIssue({ code: "custom", message: MENSAJE_MATRICULAS_DISTINTAS, path: ["matriculaConfirmacion"] });
}

/** Un estudiante `ACTIVO` indica su cuatrimestre (1 a 11); un egresado no. */
export function validarPeriodoAcademico(datos: DatosPeriodo, ctx: z.RefinementCtx) {
    if (datos.estatus_academico !== "ACTIVO") return;
    const periodo = Number(datos.periodo_academico);
    if (datos.periodo_academico && Number.isInteger(periodo) && periodo >= 1 && periodo <= CUATRIMESTRE_MAXIMO) return;
    ctx.addIssue({ code: "custom", message: "Selecciona en qué cuatrimestre estás", path: ["periodo_academico"] });
}

export const registroEstudianteSchema = camposRegistroEstudiante.superRefine((datos, ctx) => {
    validarConfirmacionMatricula(datos, ctx);
    validarPeriodoAcademico(datos, ctx);
});

/**
 * RN-CTA-21 (DEC-013): lo que el estudiante cambia de su estatus en Configuración. Un egresado puede
 * volver a Activo, por ejemplo al seguir con la ingeniería (PM, 2026-11-05).
 */
export const estatusAcademicoSchema = z.object({
    estatus_academico: z.enum(ESTATUS_ACADEMICOS_REGISTRO, { error: "Selecciona un estatus académico válido" }),
    periodo_academico: z.string({ error: "Selecciona en qué cuatrimestre estás" }).trim().optional(),
}).superRefine(validarPeriodoAcademico);

export type DatosRegistroEstudiante = z.input<typeof registroEstudianteSchema>;
export type RegistroEstudiante = z.output<typeof registroEstudianteSchema>;

/** Campos del registro de empresa. El RFC es opcional, pero si se escribe debe ser válido. */
export const camposRegistroEmpresa = z.object({
    correo: correoSchema,
    password: passwordSchema,
    nombre_comercial: textoObligatorio("El nombre comercial es requerido"),
    rfc: z
        .union([
            z.string().trim().toUpperCase().regex(RFC_REGEX, "RFC inválido (Ej: XAXX010101000)"),
            z.literal(""),
        ], { error: "RFC inválido (Ej: XAXX010101000)" })
        .optional(),
    nombre: textoObligatorio("El nombre del contacto es requerido"),
    apellidoPaterno: textoObligatorio("El apellido paterno es requerido"),
    apellidoMaterno: apellidoMaternoSchema,
    cargo_contacto: textoObligatorio("El cargo es requerido"),
    aceptaTerminos: aceptacionObligatoria("La empresa debe aceptar el Aviso de Privacidad y los Términos del Servicio"),
});

export const registroEmpresaSchema = camposRegistroEmpresa;

export type DatosRegistroEmpresa = z.input<typeof registroEmpresaSchema>;
export type RegistroEmpresa = z.output<typeof registroEmpresaSchema>;

/** Une los mensajes distintos de una validación fallida para decir qué falta (RN-CTA-07). */
export function describirErroresRegistro(error: z.ZodError): string {
    const mensajes = [...new Set(error.issues.map((issue) => issue.message.replace(/\.$/, "")))];
    return `Revisa los datos del registro: ${mensajes.join("; ")}.`;
}
