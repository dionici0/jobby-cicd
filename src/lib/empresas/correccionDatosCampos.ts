import type { EstatusEmpresa } from "@prisma/client";

// DEC-092: lo que el admin corrige directo y en qué estados. Sin dependencias, para el formulario del panel.

export const CAMPOS_CORRECCION = {
    estado: "Estado",
    municipio: "Municipio",
    nombre: "Nombre del contacto",
    apellidoPaterno: "Apellido paterno del contacto",
    apellidoMaterno: "Apellido materno del contacto",
    cargo_contacto: "Cargo del contacto",
    telefono_contacto: "Teléfono",
} as const;

export type CampoCorreccion = keyof typeof CAMPOS_CORRECCION;

/** Cuando la empresa no puede corregirlo sola: en revisión, aprobada o suspendida. */
export const ESTADOS_CORRECCION_ADMIN: EstatusEmpresa[] = ["PENDIENTE", "APROBADA", "SUSPENDIDA"];
