import * as z from "zod";
import {
  esFechaCierreVacanteValida,
  getMinimaFechaCierreVacanteString,
  MENSAJE_FECHA_CIERRE_FUERA_DE_RANGO,
} from "@/lib/vacanteFechaLimite";
import { fechaGuardadaComoCalendario, type FechaCalendario } from "@/lib/fechasChetumal";

/** Rango de horario "HH:MM - HH:MM" en formato 24h. */
export const horarioRegex =
  /^([01][0-9]|2[0-3]):[0-5][0-9] - ([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** Sueldo como texto de input: vacío (sin sueldo) o solo dígitos (entero no negativo). */
const sueldoTextoSchema = z
  .string()
  .optional()
  .refine((val) => val === undefined || val.trim() === "" || /^\d+$/.test(val.trim()), {
    message: "Ingresa un sueldo entero no negativo o deja el campo vacío.",
  });

const camposVacanteForm = z.object({
  titulo: z
    .string()
    .trim()
    .min(5, "El título debe tener al menos 5 caracteres")
    .max(100, "Máximo 100 caracteres"),
  descripcion: z
    .string()
    .trim()
    .min(20, "La descripción debe ser más detallada (mín. 20 caracteres)"),
  tipo_contrato: z.enum(["ESTADIA", "MEDIO_TIEMPO", "TIEMPO_COMPLETO"], {
    message: "Selecciona un tipo de contrato",
  }),
  modalidad: z.enum(["PRESENCIAL", "HIBRIDO", "REMOTO"], {
    message: "Selecciona una modalidad",
  }),
  estado: z.string().min(2, "Selecciona un estado"),
  municipio: z.string().min(2, "Selecciona un municipio"),
  sueldo_min: sueldoTextoSchema,
  sueldo_max: sueldoTextoSchema,
  fecha_limite: z
    .string()
    .min(1, "Selecciona la fecha de cierre de la vacante")
    // RN-VAC-11: de mañana a 90 días, igual que el servidor
    .refine((fecha) => esFechaCierreVacanteValida(fecha), {
      message: MENSAJE_FECHA_CIERRE_FUERA_DE_RANGO,
    }),
});

type CamposVacanteForm = z.infer<typeof camposVacanteForm>;

/** Alineado con `vacanteSchema` del servidor (mismos límites y mensajes clave). */
export const vacanteFormSchema = camposVacanteForm.refine(
  (data) => {
    const min = parseSueldo(data.sueldo_min);
    const max = parseSueldo(data.sueldo_max);
    return min === null || max === null || min <= max;
  },
  {
    message: "El sueldo mínimo no puede ser mayor que el máximo.",
    path: ["sueldo_max"],
  },
);

export type VacanteFormValues = z.infer<typeof vacanteFormSchema>;

/** Acepta el valor tal como llega, con el mismo tipo que el campo que reemplaza. */
const sinValidar = <T,>() => z.custom<T>(() => true);

/**
 * RN-VAC-09: con postulantes, las condiciones están bloqueadas y se envían tal como están guardadas, así que
 * no se validan, igual que en el servidor. Una vacante antigua sin estado ni municipio, o con un sueldo en
 * otro formato, se puede editar igual.
 */
export const vacanteFormSchemaCondicionesFijas = camposVacanteForm.extend({
  tipo_contrato: sinValidar<CamposVacanteForm["tipo_contrato"]>(),
  modalidad: sinValidar<CamposVacanteForm["modalidad"]>(),
  estado: sinValidar<string>(),
  municipio: sinValidar<string>(),
  sueldo_min: sinValidar<CamposVacanteForm["sueldo_min"]>(),
  sueldo_max: sinValidar<CamposVacanteForm["sueldo_max"]>(),
});

/** Convierte el texto de un input numérico a número, o null si está vacío/no es finito. */
export function parseSueldo(raw: string | undefined): number | null {
  if (raw == null || String(raw).trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Fecha límite guardada como "AAAA-MM-DD" para el input de fecha. Se lee la fecha de calendario (en
 * UTC), no la del navegador, que la correría un día. Si la entrada es vacía o inválida, devuelve la
 * fecha mínima permitida (mañana en Chetumal).
 */
export function fechaLimiteParaFormulario(
  fechaInput: Date | string | number | null | undefined,
): FechaCalendario {
  if (fechaInput == null || fechaInput === "") return getMinimaFechaCierreVacanteString();
  if (Number.isNaN(new Date(fechaInput).getTime())) return getMinimaFechaCierreVacanteString();
  return fechaGuardadaComoCalendario(fechaInput);
}
