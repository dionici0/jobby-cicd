/**
 * Strings centralizadas para la app móvil.
 *
 * Centralizar aquí TODOS los textos visibles al usuario en la app móvil
 * tiene dos objetivos:
 *   1. Hacer la UI más fácil de mantener (un solo lugar para copy).
 *   2. Preparar el terreno para i18n: cuando se quiera agregar otro
 *      idioma, basta con mover cada clave a `messages/es.json` y
 *      `messages/en.json` y leerlas via `next-intl` (u otro).
 *
 * Reglas:
 *   - NUNCA concatenar strings ("Hola " + nombre). Usar placeholders.
 *   - Claves agrupadas por pantalla / sección.
 *   - Tipar para evitar typos: `keyof typeof strings`.
 */

export const strings = {
  es: {
    // Login
    login: {
      titulo: "Joby Estudiantes",
      subtitulo: "Inicia sesión con tu correo institucional",
      placeholderCorreo: "Correo electrónico",
      placeholderContrasena: "Contraseña",
      botonEntrar: "Entrar",
      enlaceRegistro: "¿No tienes cuenta? Regístrate en Joby",
      enlaceRecuperar: "¿Olvidaste tu contraseña?",
      errorCredenciales: "Credenciales incorrectas.",
      cargando: "Verificando...",
    },

    // Recuperar contraseña
    recuperar: {
      titulo: "Recuperar contraseña",
      subtitulo: "Te enviaremos un código a tu correo institucional.",
      placeholderCorreo: "Tu correo electrónico",
      botonEnviar: "Enviar código",
      volver: "Volver al inicio de sesión",
      exito: "Revisa tu bandeja de entrada.",
    },

    // Banner legal persistente en chat
    chat: {
      alertaMonitoreo:
        "Esta conversación puede ser revisada por el equipo administrador de Joby para garantizar el uso apropiado de la plataforma. El uso indebido puede resultar en sanciones conforme a la legislación aplicable.",
      placeholderMensaje: "Escribe un mensaje...",
      botonEnviar: "Enviar",
      sinChats: "Aún no tienes conversaciones.",
      sinChatsSub:
        "Cuando alguien te escriba o invites a otro estudiante, aparecerá aquí.",
      botonNuevaConversacion: "Nueva conversación",
      tabEstudiantes: "Con estudiantes",
      tabEmpresas: "Con empresas",
      invitacionesPendientes: "Invitaciones pendientes",
      confirmarEnvioTitulo: "Confirmar envío",
      confirmarEnvioCuerpo:
        "Recuerda que esta conversación puede ser monitoreada por la administración de Joby. ¿Deseas continuar?",
    },

    // Comunidad
    comunidad: {
      tabMuro: "Muro",
      tabCarrera: "Mi carrera",
      tabRed: "Red estudiantil",
      botonPublicar: "Publicar",
      placeholderPublicar: "¿Qué quieres compartir con la comunidad?",
      sinPublicaciones: "Aún no hay publicaciones.",
      sinPublicacionesSub: "Sé el primero en compartir algo con tu comunidad.",
      publicarDeshabilitadoTitulo: "Publicar deshabilitado",
      publicarDeshabilitadoCuerpo:
        "Activa 'Permitir publicar en comunidad' en Configuración para poder crear publicaciones y comentar.",
      accionLike: "Me gusta",
      accionComentar: "Comentar",
      accionCompartir: "Compartir",
      accionReportar: "Reportar",
    },

    // Perfil
    perfil: {
      titulo: "Mi perfil",
      matricula: "Matrícula",
      carrera: "Carrera",
      universidad: "Universidad",
      correo: "Correo institucional",
      botonEditarCompleto: "Editar perfil completo",
      notaEditarCompleto:
        "La edición completa de tu perfil (CV, experiencias, proyectos) se realiza en la versión web de Joby.",
    },

    // Configuración
    config: {
      titulo: "Configuración",
      seccionComunidad: "Comunidad",
      togglePermitirPublicar: "Permitir publicar en comunidad",
      togglePermitirPublicarDesc:
        "Si está activo, puedes crear publicaciones y comentar en la comunidad.",
      seccionNotificaciones: "Notificaciones",
      toggleNotificacionesPush: "Notificaciones push",
      toggleNotificacionesPushDesc:
        "Recibe avisos cuando te escriban al chat o haya actividad relevante.",
      seccionLegal: "Legal",
      enlaceTerminos: "Términos y Condiciones",
      enlacePrivacidad: "Aviso de Privacidad",
      seccionSesion: "Sesión",
      botonCerrarSesion: "Cerrar sesión",
      botonEliminarCuenta: "Eliminar cuenta",
      botonEliminarCuentaDesc:
        "La eliminación de cuenta se gestiona desde la versión web de Joby.",
      versionApp: "Versión",
    },

    // Bottom nav
    nav: {
      vacantes: "Vacantes",
      postulaciones: "Postulaciones",
      comunidad: "Comunidad",
      chat: "Chat",
      perfil: "Perfil",
      config: "Config",
    },

    // Vacantes (DEC-095): el catálogo y el detalle con el botón de postular
    vacantes: {
      titulo: "Vacantes",
      buscar: "Buscar por puesto, empresa o palabra clave",
      filtros: "Filtros",
      filtrosTitulo: "Filtrar vacantes",
      modalidad: "Modalidad",
      contrato: "Tipo de contrato",
      todas: "Todas",
      todos: "Todos",
      aplicar: "Aplicar filtros",
      limpiar: "Limpiar",
      sinResultados: "No se encontraron vacantes",
      sinResultadosConFiltros: "Prueba con otra búsqueda o quita los filtros.",
      sinResultadosSinFiltros: "Por ahora no hay convocatorias abiertas. Vuelve más tarde.",
      anterior: "Anterior",
      siguiente: "Siguiente",
      yaPostulado: "Ya te postulaste",
      sueldoNoEspecificado: "Sueldo no especificado",
      sinUbicacion: "Sin ubicación",
      detalleTitulo: "Detalle de la vacante",
      descripcion: "Descripción",
      habilidades: "Habilidades solicitadas",
      idiomas: "Idiomas",
      horario: "Horario",
      sueldo: "Sueldo",
      ubicacion: "Ubicación",
      cierre: "Recibe postulaciones hasta",
      horaChetumal: "23:59, hora de Chetumal",
      postularme: "Postularme ahora",
      verMiPostulacion: "Ver mi postulación",
      noRecibe: "Esta vacante ya no recibe postulaciones.",
      completarPerfil: "Completar mi perfil en la web",
    },

    // Mis postulaciones (DEC-095): la lista, el detalle con la gracia de 5 minutos y la confirmación
    postulaciones: {
      titulo: "Mis postulaciones",
      vacias: "Aún no te has postulado a ninguna vacante",
      vaciasTexto: "Explora las vacantes y postúlate a las que te interesen.",
      vaciasFiltro: "No tienes postulaciones en esta pestaña",
      vaciasFiltroTexto: "Cambia de pestaña o postúlate a una vacante nueva.",
      soloAntiguas: "No tienes postulaciones recientes",
      soloAntiguasTexto: "Las que terminaron hace más de 30 días siguen en «No seleccionadas» y «Canceladas».",
      explorar: "Explorar vacantes",
      cargarMas: "Cargar más",
      detalleTitulo: "Mi postulación",
      enviadaEl: "Enviada el",
      verVacante: "Ver la vacante",
      cvEnviado: "CV que enviaste",
      abrirCv: "Abrir",
      mensajeEmpresa: "Mensaje",
      graciaTitulo: "5 minutos para arrepentirte",
      graciaTexto: "Puedes cancelarla mientras corre el tiempo. Después, la empresa ya la ve.",
      cancelar: "Cancelar postulación",
      confirmarCancelar: "¿Cancelar esta postulación?",
      confirmarCancelarTexto: "La empresa no la verá. Podrás reactivarla mientras queden los 5 minutos.",
      siCancelar: "Sí, cancelar",
      reactivar: "Reactivar postulación",
      reactivarTexto: "La cancelaste hace poco: todavía puedes reactivarla.",
      enviadaTitulo: "¡Postulación enviada!",
      enviadaTexto: "La empresa la verá cuando pasen los 5 minutos de gracia. Mientras, puedes cancelarla desde Mis postulaciones.",
      irPostulaciones: "Ver mis postulaciones",
      seguirBuscando: "Seguir buscando vacantes",
    },

    // Genéricos
    generico: {
      cargando: "Cargando...",
      error: "Algo salió mal. Intenta de nuevo.",
      sinConexion: "Sin conexión a internet.",
      reintentar: "Reintentar",
      cancelar: "Cancelar",
      confirmar: "Confirmar",
      aceptar: "Aceptar",
      cerrar: "Cerrar",
      volver: "Volver",
      guardar: "Guardar",
    },
  },
} as const;

export type Locale = keyof typeof strings;
export type StringKey = keyof typeof strings.es;

/**
 * Helper para leer un string. Hoy solo soporta `es`. Mañana, cuando se
 * integre i18n real, esto se reemplaza por una llamada a `next-intl`
 * (o similar) sin tocar los call sites.
 */
export function t(clave: string): string {
  const claves = clave.split(".");
  let actual: unknown = strings.es;
  for (const k of claves) {
    if (actual && typeof actual === "object" && k in actual) {
      actual = (actual as Record<string, unknown>)[k];
    } else {
      // Fallback defensivo: nunca romper la UI por una clave faltante.
      return `[[${clave}]]`;
    }
  }
  return typeof actual === "string" ? actual : `[[${clave}]]`;
}
