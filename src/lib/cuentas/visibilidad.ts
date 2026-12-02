import { EstadoCuenta, EstatusEmpresa, type Prisma } from "@prisma/client";
import { CUENTA_VISIBLE, USUARIO_NO_DISPONIBLE } from "@/lib/auth/estadoCuenta";

/*
 * RN-GEN-05 (DEC-069): a los demás solo se muestra una cuenta ACTIVA y, si es empresa, APROBADA.
 * - Listas y perfiles: la cuenta no aparece (filtros `*_VISIBLE` en el `where`).
 * - Historial (conversaciones, comentarios, postulaciones): aparece como USUARIO_NO_DISPONIBLE, sin foto
 *   ni enlace (predicados `*Visible` sobre lo que ya se leyó).
 * Nunca se aplica a la propia cuenta de quien mira.
 */

export { USUARIO_NO_DISPONIBLE };

/**
 * RN-CTA-12, RN-CTA-19 (DEC-009): cómo aparece un estudiante cuya cuenta ya se borró, en lo que se
 * conserva (postulaciones, conversaciones, comentarios, publicaciones y reportes), sin datos personales.
 */
export const ESTUDIANTE_DADO_DE_BAJA = "Estudiante dado de baja";

/** El nombre de un estudiante en un aviso o en su historial; si su cuenta ya se borró, ESTUDIANTE_DADO_DE_BAJA. */
export function nombreEstudianteOBaja(estudiante: { nombre: string; apellidoPaterno: string } | null | undefined): string {
    return estudiante ? `${estudiante.nombre} ${estudiante.apellidoPaterno}` : ESTUDIANTE_DADO_DE_BAJA;
}

/** Respuesta de una acción que intenta seguir, conectar, invitar, escribir o comentar a una cuenta oculta. */
export const AVISO_CUENTA_NO_DISPONIBLE = "Esta cuenta ya no está disponible.";

/** `where` de un estudiante que se puede mostrar a los demás. */
export const ESTUDIANTE_VISIBLE = { usuario: CUENTA_VISIBLE } satisfies Prisma.EstudianteWhereInput;

/** `where` de una empresa que se puede mostrar a los demás. */
export const EMPRESA_VISIBLE = {
    usuario: CUENTA_VISIBLE,
    estatus_verificacion: EstatusEmpresa.APROBADA,
} satisfies Prisma.EmpresaWhereInput;

/** `where` de un perfil de comunidad (de estudiante o de empresa) que se puede mostrar a los demás. */
export const PERFIL_VISIBLE = {
    OR: [{ estudiante: ESTUDIANTE_VISIBLE }, { empresa: EMPRESA_VISIBLE }],
} satisfies Prisma.PerfilComunidadWhereInput;

/** Lo mínimo que hay que leer para decidir con los predicados de abajo. */
export const SELECT_VISIBILIDAD_ESTUDIANTE = {
    usuario: { select: { estadoCuenta: true } },
} as const satisfies Prisma.EstudianteSelect;

export const SELECT_VISIBILIDAD_EMPRESA = {
    estatus_verificacion: true,
    usuario: { select: { estadoCuenta: true } },
} as const satisfies Prisma.EmpresaSelect;

/** Lo mínimo de un perfil de comunidad para decidir con `perfilVisible`. */
export const SELECT_VISIBILIDAD_PERFIL = {
    estudiante: { select: SELECT_VISIBILIDAD_ESTUDIANTE },
    empresa: { select: SELECT_VISIBILIDAD_EMPRESA },
} as const satisfies Prisma.PerfilComunidadSelect;

type EstudianteLeido = { usuario: { estadoCuenta: EstadoCuenta } | null } | null | undefined;
type EmpresaLeida = {
    estatus_verificacion: EstatusEmpresa;
    usuario: { estadoCuenta: EstadoCuenta } | null;
} | null | undefined;

export function estudianteVisible(estudiante: EstudianteLeido): boolean {
    return estudiante?.usuario?.estadoCuenta === EstadoCuenta.ACTIVA;
}

export function empresaVisible(empresa: EmpresaLeida): boolean {
    return empresa?.usuario?.estadoCuenta === EstadoCuenta.ACTIVA &&
        empresa.estatus_verificacion === EstatusEmpresa.APROBADA;
}

/** Un perfil de comunidad se muestra si su dueño (estudiante o empresa) se puede mostrar. */
export function perfilVisible(perfil: { estudiante?: EstudianteLeido; empresa?: EmpresaLeida } | null | undefined): boolean {
    if (!perfil) return false;
    if (perfil.estudiante) return estudianteVisible(perfil.estudiante);
    if (perfil.empresa) return empresaVisible(perfil.empresa);
    return false;
}
