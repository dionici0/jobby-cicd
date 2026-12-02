import type { PerfilConsulta } from "@prisma/client";

// RN-NOT-10 (DEC-056, KAN-44): datos de la consulta que también usan los componentes y la cola, sin tocar la base.

export const PERFILES_CONSULTA = ["ESTUDIANTE", "EMPRESA", "ADMINISTRATIVO", "OTRO"] as const satisfies readonly PerfilConsulta[];

/** Las mismas etiquetas que las opciones del formulario. */
export const ETIQUETA_PERFIL_CONSULTA: Record<PerfilConsulta, string> = {
    ESTUDIANTE: "Estudiante o egresado",
    EMPRESA: "Reclutador de una empresa",
    ADMINISTRATIVO: "Personal administrativo UTCH",
    OTRO: "Otro",
};

/** La página de la consulta, a la que llevan el aviso de la campana y el correo. */
export function rutaConsulta(consultaId: number): string {
    return `/admin/consultas/${consultaId}`;
}

/** La clave del correo de una consulta a un admin. La cola la lee para no mandar el de una consulta ya atendida. */
export function claveCorreoAlAdmin(consultaId: number, adminUsuarioId: number): string {
    return `consulta-soporte:${consultaId}:${adminUsuarioId}`;
}

export function consultaDelCorreoAlAdmin(clave: string): number | null {
    const coincidencia = /^consulta-soporte:(\d+):\d+$/.exec(clave);
    return coincidencia ? Number(coincidencia[1]) : null;
}
