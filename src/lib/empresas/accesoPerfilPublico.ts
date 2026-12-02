// HZ-127: el bloque de accesos del perfil público de la empresa. Un solo botón según quién mira: antes había dos que al
// estudiante lo llevaban al mismo lugar, y al visitante sin sesión lo mandaban a `/inicio`, que lo redirige al login.

export type AccesoPerfilPublico = {
    /** «explorar» lleva a buscar vacantes; «panel», al panel de la empresa o del admin */
    tipo: "explorar" | "panel";
    titulo: string;
    texto: string;
    href: string;
};

export function elegirAccesoPerfilPublico(visitante: { conSesion: boolean; esEstudiante: boolean; panel: string }): AccesoPerfilPublico {
    if (!visitante.conSesion) return { tipo: "explorar", titulo: "Explorar vacantes", texto: "Ver todas las vacantes", href: "/vacantes" };
    if (visitante.esEstudiante) return { tipo: "explorar", titulo: "Explorar vacantes", texto: "Ver todas las vacantes", href: "/inicio" };
    return { tipo: "panel", titulo: "Mi panel", texto: "Ir a mi panel", href: visitante.panel };
}
