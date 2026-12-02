-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "EstatusEmpresa" AS ENUM ('SIN_ENVIAR', 'PENDIENTE', 'REQUIERE_CAMBIOS', 'APROBADA', 'RECHAZADA', 'SUSPENDIDA');

-- CreateEnum
CREATE TYPE "TipoComunicacion" AS ENUM ('CORRECCION_DATOS', 'RECHAZO', 'AVISO_GENERAL', 'SUSPENSION');

-- CreateEnum
CREATE TYPE "ResultadoRevisionConstanciaEmpresa" AS ENUM ('PENDIENTE', 'VALIDADA', 'CORRECCION_REQUERIDA');

-- CreateEnum
CREATE TYPE "EstatusAcademico" AS ENUM ('ACTIVO', 'EGRESADO', 'INACTIVO');

-- CreateEnum
CREATE TYPE "DisponibilidadReubicacion" AS ENUM ('NO_DISPONIBLE', 'DENTRO_DEL_ESTADO', 'NACIONAL', 'INTERNACIONAL');

-- CreateEnum
CREATE TYPE "TipoContrato" AS ENUM ('ESTADIA', 'MEDIO_TIEMPO', 'TIEMPO_COMPLETO');

-- CreateEnum
CREATE TYPE "ModalidadTrabajo" AS ENUM ('PRESENCIAL', 'HIBRIDO', 'REMOTO');

-- CreateEnum
CREATE TYPE "EstatusVacante" AS ENUM ('ABIERTA', 'PAUSADA', 'VENCIDA', 'CERRADA');

-- CreateEnum
CREATE TYPE "EstatusAsignacionPlaza" AS ENUM ('RESERVADA', 'CONFIRMADA', 'DECLINADA', 'VENCIDA');

-- CreateEnum
CREATE TYPE "RolUsuario" AS ENUM ('ESTUDIANTE', 'EMPRESA', 'ADMIN');

-- CreateEnum
CREATE TYPE "EstatusPostulacion" AS ENUM ('ENVIADA', 'VISTA', 'EN_REVISION', 'ACEPTADA', 'RECHAZADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "TipoNotificacion" AS ENUM ('REACCION_PUBLICACION', 'COMENTARIO_PUBLICACION', 'RESPUESTA_COMENTARIO', 'SOLICITUD_SEGUIMIENTO', 'SOLICITUD_SEGUIMIENTO_ACEPTADA', 'COMPARTO_PUBLICACION', 'GENERAL');

-- CreateEnum
CREATE TYPE "SubscriptionPlan" AS ENUM ('FREE', 'PREMIUM');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'PAST_DUE', 'CANCELED', 'UNPAID', 'INACTIVE');

-- CreateEnum
CREATE TYPE "AudienciaPublicacion" AS ENUM ('COMUNIDAD_JOBY', 'PUBLICA');

-- CreateEnum
CREATE TYPE "TipoDestinoReporte" AS ENUM ('PUBLICACION', 'PERFIL_ESTUDIANTE', 'PERFIL_EMPRESA', 'COMENTARIO', 'TESTIMONIO_EMPRESA', 'GRUPO_PUBLICACION');

-- CreateEnum
CREATE TYPE "TipoReporte" AS ENUM ('SPAM', 'ACOSO', 'SUPLANTACION', 'FRAUDE_O_COBRO', 'CONTENIDO_INAPROPIADO', 'EXPOSICION_DATOS', 'OTRO');

-- CreateEnum
CREATE TYPE "EstatusReporte" AS ENUM ('PENDIENTE', 'EN_REVISION', 'RESUELTO_SANCIONADO', 'DESCARTADO');

-- CreateEnum
CREATE TYPE "AccionModeracion" AS ENUM ('DESCARTE', 'ADVERTENCIA', 'OCULTAR_CONTENIDO', 'RESTRINGIR_PUBLICACIONES', 'SUSPENDER_PERFIL');

-- CreateEnum
CREATE TYPE "EstatusSolicitudSeguimiento" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "PlataformaCompartido" AS ENUM ('LINK_COPIADO', 'WHATSAPP', 'FACEBOOK', 'X', 'EMAIL', 'NATIVE_SHARE', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoContextoConversacion" AS ENUM ('POSTULACION', 'PROPUESTA_DIRECTA', 'CONEXION_ESTUDIANTIL');

-- CreateEnum
CREATE TYPE "EstatusSolicitudContacto" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA', 'CANCELADA', 'EXPIRADA');

-- CreateEnum
CREATE TYPE "EstatusConversacion" AS ENUM ('ACTIVA', 'ARCHIVADA', 'BLOQUEADA');

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('CV', 'PORTAFOLIO', 'KARDEX', 'CONSTANCIA', 'CERTIFICACION', 'OTRO');

-- CreateEnum
CREATE TYPE "EstatusPermisoDocumento" AS ENUM ('ACTIVO', 'REVOCADO', 'EXPIRADO');

-- CreateEnum
CREATE TYPE "EstatusConexion" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "TipoExperiencia" AS ENUM ('ESTADIA_PRACTICAS', 'SERVICIO_SOCIAL', 'EMPLEO_FORMAL', 'PROYECTO_INTEGRADOR', 'OTRO');

-- CreateEnum
CREATE TYPE "EstatusConfirmacionExperiencia" AS ENUM ('DECLARADA', 'SOLICITADA_EMPRESA', 'CONFIRMADA_EMPRESA', 'RECHAZADA_EMPRESA', 'CORRECCION_SOLICITADA', 'CONFIRMADA_INSTITUCION', 'ACREDITACION_AUTOMATICA');

-- CreateEnum
CREATE TYPE "TipoConfirmadorExperiencia" AS ENUM ('EMPRESA', 'INSTITUCION_ADMIN');

-- CreateEnum
CREATE TYPE "CategoriaPublicacionGrupo" AS ENUM ('GENERAL', 'PROYECTO', 'DUDA', 'CONVOCATORIA', 'RECURSO');

-- CreateEnum
CREATE TYPE "Polaridad" AS ENUM ('POSITIVA', 'NEUTRAL', 'NEGATIVA');

-- CreateTable
CREATE TABLE "Universidad" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "siglas" TEXT NOT NULL,
    "tipo_periodo" TEXT NOT NULL,

    CONSTRAINT "Universidad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Carrera" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,

    CONSTRAINT "Carrera_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "correo" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "rol" "RolUsuario" NOT NULL DEFAULT 'ESTUDIANTE',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "verifiedAt" TIMESTAMP(3),
    "otpCode" TEXT,
    "otpExpiresAt" TIMESTAMP(3),
    "ultimo_reenvio_at" TIMESTAMP(3),
    "intentos_reenvio" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "scheduledDeletionAt" TIMESTAMP(3),
    "aceptaTerminos" BOOLEAN NOT NULL DEFAULT false,
    "terminosAceptadosAt" TIMESTAMP(3),
    "aceptaNotificacionesEmpleo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Estudiante" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "universidadId" INTEGER NOT NULL,
    "carreraId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "apellidoPaterno" TEXT NOT NULL,
    "apellidoMaterno" TEXT,
    "matricula" TEXT NOT NULL,
    "foto_perfil_url" TEXT,
    "estado" TEXT DEFAULT 'Quintana Roo',
    "municipio" TEXT DEFAULT 'Othón P. Blanco',
    "tipos_contrato" "TipoContrato"[],
    "reubicacion" "DisponibilidadReubicacion" NOT NULL DEFAULT 'NO_DISPONIBLE',
    "bio" TEXT,
    "estatus_academico" "EstatusAcademico" NOT NULL DEFAULT 'ACTIVO',
    "periodo_academico" INTEGER,
    "habilidades" TEXT[],
    "idiomas" TEXT[],
    "enlaces" JSONB,
    "cv_url" TEXT,
    "perfil_completado_at" TIMESTAMP(3),
    "perfil_publico" BOOLEAN NOT NULL DEFAULT false,
    "compartir_experiencia" BOOLEAN NOT NULL DEFAULT true,
    "compartir_proyectos" BOOLEAN NOT NULL DEFAULT true,
    "compartir_habilidades" BOOLEAN NOT NULL DEFAULT true,
    "compartir_idiomas" BOOLEAN NOT NULL DEFAULT true,
    "compartir_educacion" BOOLEAN NOT NULL DEFAULT true,
    "cambio_carrera_usado" BOOLEAN NOT NULL DEFAULT false,
    "nombre_modificado_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Estudiante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Empresa" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "nombre_comercial" TEXT NOT NULL,
    "descripcion" TEXT,
    "logo_url" TEXT,
    "banner_url" TEXT,
    "sitio_web" TEXT,
    "enlaces" JSONB,
    "razon_social" TEXT,
    "rfc" TEXT,
    "estado" TEXT DEFAULT 'Quintana Roo',
    "municipio" TEXT DEFAULT 'Othón P. Blanco',
    "nombre" TEXT NOT NULL,
    "apellidoPaterno" TEXT NOT NULL,
    "apellidoMaterno" TEXT,
    "cargo_contacto" TEXT NOT NULL,
    "telefono_contacto" TEXT,
    "contactoAutorizado" BOOLEAN NOT NULL DEFAULT false,
    "contactoAutorizadoAt" TIMESTAMP(3),
    "fotos_empresa" TEXT[],
    "estatus_verificacion" "EstatusEmpresa" NOT NULL DEFAULT 'SIN_ENVIAR',
    "motivo_rechazo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Empresa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoVerificacionEmpresa" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "archivoBase64" TEXT,
    "archivoSubidoAt" TIMESTAMP(3),
    "resultado" "ResultadoRevisionConstanciaEmpresa" NOT NULL DEFAULT 'PENDIENTE',
    "revisadaAt" TIMESTAMP(3),
    "revisadaPorId" INTEGER,

    CONSTRAINT "DocumentoVerificacionEmpresa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Admin" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "apellidoPaterno" TEXT NOT NULL,
    "apellidoMaterno" TEXT,
    "telefono" TEXT,
    "esSuperAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vacante" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "tipo_contrato" "TipoContrato" NOT NULL,
    "modalidad" "ModalidadTrabajo" NOT NULL,
    "estado" TEXT,
    "municipio" TEXT,
    "horario" TEXT,
    "habilidades_req" TEXT[],
    "idiomas_req" TEXT[],
    "sueldo_min" INTEGER,
    "sueldo_max" INTEGER,
    "estatus" "EstatusVacante" NOT NULL DEFAULT 'ABIERTA',
    "fecha_limite" TIMESTAMP(3),
    "cerrada_en" TIMESTAMP(3),
    "numPosiciones" INTEGER NOT NULL DEFAULT 1,
    "procesoConcluidoAt" TIMESTAMP(3),
    "causaConclusion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vacante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Postulacion" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "vacanteId" INTEGER NOT NULL,
    "estatus" "EstatusPostulacion" NOT NULL DEFAULT 'ENVIADA',
    "editableHasta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,
    "primeraVistaAt" TIMESTAMP(3),
    "resueltaAt" TIMESTAMP(3),
    "canceladaAt" TIMESTAMP(3),
    "cv_url_snapshot" TEXT,
    "perfil_snapshot" JSONB,
    "vacante_snapshot" JSONB,
    "motivoResolucion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Postulacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PostulacionEvento" (
    "id" SERIAL NOT NULL,
    "postulacionId" INTEGER NOT NULL,
    "secuencia" INTEGER NOT NULL DEFAULT 1,
    "tipo" TEXT NOT NULL,
    "actorRol" "RolUsuario" NOT NULL,
    "actorId" INTEGER,
    "estatusAnterior" "EstatusPostulacion",
    "estatusNuevo" "EstatusPostulacion" NOT NULL,
    "mensajePublico" TEXT,
    "notaInterna" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostulacionEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notificacion" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "tipo" "TipoNotificacion" NOT NULL DEFAULT 'GENERAL',
    "titulo" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "enlace" TEXT,
    "datos" JSONB,
    "actorPerfilId" INTEGER,
    "leidaAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutboxEvento" (
    "id" SERIAL NOT NULL,
    "tipo" TEXT NOT NULL,
    "postulacionId" INTEGER,
    "destinatarioEmail" TEXT NOT NULL,
    "destinatarioNombre" TEXT,
    "asunto" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "enlace" TEXT,
    "enlaceTexto" TEXT,
    "tipoColor" TEXT NOT NULL DEFAULT 'INFO',
    "claveDeduplicacion" TEXT NOT NULL,
    "notBefore" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "ultimoError" TEXT,
    "bloqueadoHasta" TIMESTAMP(3),
    "proveedorId" TEXT,
    "procesadoAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutboxEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsignacionPlaza" (
    "id" SERIAL NOT NULL,
    "vacanteId" INTEGER NOT NULL,
    "postulacionId" INTEGER NOT NULL,
    "estatus" "EstatusAsignacionPlaza" NOT NULL DEFAULT 'RESERVADA',
    "expiraAt" TIMESTAMP(3) NOT NULL,
    "respondidaAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AsignacionPlaza_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BandejaEstado" (
    "usuarioId" INTEGER NOT NULL,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BandejaEstado_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateTable
CREATE TABLE "TrabajoCierre" (
    "id" SERIAL NOT NULL,
    "vacanteId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "cursorPostulacionId" INTEGER NOT NULL DEFAULT 0,
    "procesadas" INTEGER NOT NULL DEFAULT 0,
    "totalAfectadas" INTEGER NOT NULL DEFAULT 0,
    "ultimoError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrabajoCierre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Experiencia" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "puesto" TEXT NOT NULL,
    "empresa" TEXT NOT NULL,
    "logros" TEXT[],
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3),

    CONSTRAINT "Experiencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proyecto" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "puntos_clave" TEXT[],
    "url_enlace" TEXT,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3),

    CONSTRAINT "Proyecto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EducacionExtra" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "institucion" TEXT NOT NULL,
    "año" INTEGER,

    CONSTRAINT "EducacionExtra_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistorialComunicacion" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "adminId" INTEGER NOT NULL,
    "asunto" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "tipo" "TipoComunicacion" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistorialComunicacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MagicCVDraft" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "templateId" TEXT NOT NULL DEFAULT '1',
    "colorAcento" TEXT NOT NULL DEFAULT '#0F766E',
    "draftState" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MagicCVDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "stripeCustomerId" TEXT,
    "stripeSubscriptionId" TEXT,
    "plan" "SubscriptionPlan" NOT NULL DEFAULT 'FREE',
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'INACTIVE',
    "currentPeriodStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "currentPeriodEnd" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIUsageLog" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "modelUsed" TEXT NOT NULL,
    "tokensInput" INTEGER NOT NULL DEFAULT 0,
    "tokensOutput" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIUsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceLinkCode" (
    "id" SERIAL NOT NULL,
    "codigo" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usuarioId" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeviceLinkCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfilComunidad" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER,
    "empresaId" INTEGER,
    "presenciaSocialActiva" BOOLEAN NOT NULL DEFAULT false,
    "permitirPropuestas" BOOLEAN NOT NULL DEFAULT false,
    "mostrarEnInternet" BOOLEAN NOT NULL DEFAULT false,
    "biografiaCorta" VARCHAR(280),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PerfilComunidad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Seguimiento" (
    "id" SERIAL NOT NULL,
    "seguidorPerfilId" INTEGER NOT NULL,
    "seguidoPerfilId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Seguimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolicitudSeguimiento" (
    "id" SERIAL NOT NULL,
    "solicitantePerfilId" INTEGER NOT NULL,
    "receptorPerfilId" INTEGER NOT NULL,
    "estatus" "EstatusSolicitudSeguimiento" NOT NULL DEFAULT 'PENDIENTE',
    "mensaje" VARCHAR(200),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondidaAt" TIMESTAMP(3),

    CONSTRAINT "SolicitudSeguimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bloqueo" (
    "id" SERIAL NOT NULL,
    "bloqueadorPerfilId" INTEGER NOT NULL,
    "bloqueadoPerfilId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bloqueo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Publicacion" (
    "id" SERIAL NOT NULL,
    "autorPerfilId" INTEGER NOT NULL,
    "creadoPorUsuarioId" INTEGER NOT NULL,
    "empresaId" INTEGER,
    "contenido" TEXT NOT NULL,
    "audiencia" "AudienciaPublicacion" NOT NULL DEFAULT 'COMUNIDAD_JOBY',
    "vacanteId" INTEGER,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "ocultaPorModeracion" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "retiradaAt" TIMESTAMP(3),
    "motivoRetirada" TEXT,
    "conteoReacciones" INTEGER NOT NULL DEFAULT 0,
    "conteoComentarios" INTEGER NOT NULL DEFAULT 0,
    "conteoCompartidos" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "experienciaId" INTEGER,

    CONSTRAINT "Publicacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReaccionPublicacion" (
    "id" SERIAL NOT NULL,
    "publicacionId" INTEGER NOT NULL,
    "perfilId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReaccionPublicacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompartidoPublicacion" (
    "id" SERIAL NOT NULL,
    "publicacionId" INTEGER NOT NULL,
    "actorPerfilId" INTEGER NOT NULL,
    "plataforma" "PlataformaCompartido" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompartidoPublicacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reporte" (
    "id" SERIAL NOT NULL,
    "tipoDestino" "TipoDestinoReporte" NOT NULL,
    "publicacionId" INTEGER,
    "perfilReportadoId" INTEGER,
    "comentarioId" INTEGER,
    "testimonioId" INTEGER,
    "publicacionGrupoId" INTEGER,
    "denunciantePerfilId" INTEGER NOT NULL,
    "denuncianteUsuarioId" INTEGER NOT NULL,
    "tipo" "TipoReporte" NOT NULL,
    "motivoExplicacion" TEXT,
    "claveDeduplicacion" TEXT NOT NULL,
    "estatus" "EstatusReporte" NOT NULL DEFAULT 'PENDIENTE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reporte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReporteEvidencia" (
    "id" SERIAL NOT NULL,
    "reporteId" INTEGER NOT NULL,
    "contenidoTexto" TEXT NOT NULL,
    "metadatosSnapshot" JSONB NOT NULL,
    "capturadoEnServidorAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReporteEvidencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReporteEvento" (
    "id" SERIAL NOT NULL,
    "reporteId" INTEGER NOT NULL,
    "adminId" INTEGER NOT NULL,
    "accion" "AccionModeracion" NOT NULL,
    "estadoAnterior" "EstatusReporte" NOT NULL,
    "estadoNuevo" "EstatusReporte" NOT NULL,
    "motivoResolucion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReporteEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolicitudContacto" (
    "id" SERIAL NOT NULL,
    "emisorPerfilId" INTEGER NOT NULL,
    "receptorPerfilId" INTEGER NOT NULL,
    "contexto" "TipoContextoConversacion" NOT NULL,
    "postulacionId" INTEGER,
    "vacanteId" INTEGER,
    "mensaje" VARCHAR(300) NOT NULL,
    "estatus" "EstatusSolicitudContacto" NOT NULL DEFAULT 'PENDIENTE',
    "expiraAt" TIMESTAMP(3) NOT NULL,
    "respondidaAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SolicitudContacto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversacion" (
    "id" SERIAL NOT NULL,
    "solicitudId" INTEGER,
    "contexto" "TipoContextoConversacion" NOT NULL,
    "postulacionId" INTEGER,
    "vacanteId" INTEGER,
    "estatus" "EstatusConversacion" NOT NULL DEFAULT 'ACTIVA',
    "ultimaSecuencia" INTEGER NOT NULL DEFAULT 0,
    "ultimoMensajeAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParticipanteConversacion" (
    "id" SERIAL NOT NULL,
    "conversacionId" INTEGER NOT NULL,
    "perfilId" INTEGER NOT NULL,
    "ultimaLecturaSecuencia" INTEGER NOT NULL DEFAULT 0,
    "ultimaLecturaAt" TIMESTAMP(3),
    "silenciado" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParticipanteConversacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mensaje" (
    "id" SERIAL NOT NULL,
    "conversacionId" INTEGER NOT NULL,
    "emisorPerfilId" INTEGER NOT NULL,
    "emisorUsuarioId" INTEGER NOT NULL,
    "secuencia" INTEGER NOT NULL,
    "claveIdempotencia" TEXT NOT NULL,
    "cuerpo" TEXT NOT NULL,
    "documentoPermisoId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mensaje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoEstudiante" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "tipo" "TipoDocumento" NOT NULL,
    "titulo" TEXT NOT NULL,
    "archivoUrl" TEXT NOT NULL,
    "archivoNombre" TEXT NOT NULL,
    "archivoMime" TEXT NOT NULL,
    "archivoPesoBytes" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentoEstudiante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PermisoDocumento" (
    "id" SERIAL NOT NULL,
    "documentoId" INTEGER NOT NULL,
    "conversacionId" INTEGER NOT NULL,
    "otorgadoPorPerfilId" INTEGER NOT NULL,
    "beneficiarioPerfilId" INTEGER NOT NULL,
    "estatus" "EstatusPermisoDocumento" NOT NULL DEFAULT 'ACTIVO',
    "expiraAt" TIMESTAMP(3),
    "revocadoAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PermisoDocumento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConexionEstudiante" (
    "id" SERIAL NOT NULL,
    "solicitantePerfilId" INTEGER NOT NULL,
    "receptorPerfilId" INTEGER NOT NULL,
    "estatus" "EstatusConexion" NOT NULL DEFAULT 'PENDIENTE',
    "mensaje" VARCHAR(200),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondidaAt" TIMESTAMP(3),

    CONSTRAINT "ConexionEstudiante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComentarioPublicacion" (
    "id" SERIAL NOT NULL,
    "publicacionId" INTEGER NOT NULL,
    "parentId" INTEGER,
    "raizId" INTEGER,
    "autorPerfilId" INTEGER NOT NULL,
    "autorUsuarioId" INTEGER NOT NULL,
    "contenido" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ocultoPorModeracion" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComentarioPublicacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExperienciaEstudiante" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "perfilId" INTEGER NOT NULL,
    "empresaId" INTEGER,
    "empresaNombreExterno" TEXT,
    "tipo" "TipoExperiencia" NOT NULL DEFAULT 'ESTADIA_PRACTICAS',
    "puestoFuncion" VARCHAR(140) NOT NULL,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3),
    "esActual" BOOLEAN NOT NULL DEFAULT false,
    "actividades" TEXT,
    "habilidades" TEXT[],
    "aportacionLogro" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "estatusConfirmacion" "EstatusConfirmacionExperiencia" NOT NULL DEFAULT 'DECLARADA',
    "compartidaEnMuro" BOOLEAN NOT NULL DEFAULT false,
    "archivoEvidenciaUrl" TEXT,
    "evidenciaPrivada" BOOLEAN NOT NULL DEFAULT true,
    "postulacionId" INTEGER,
    "competenciasAcreditadas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ratingEmpresa" INTEGER,
    "comentarioEmpresa" TEXT,
    "recordatorioEnviadoAt" TIMESTAMP(3),
    "contadorRecordatorios" INTEGER NOT NULL DEFAULT 0,
    "acreditadaAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExperienciaEstudiante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfirmacionExperiencia" (
    "id" SERIAL NOT NULL,
    "experienciaId" INTEGER NOT NULL,
    "tipoConfirmador" "TipoConfirmadorExperiencia" NOT NULL,
    "confirmadorPerfilId" INTEGER,
    "confirmadorUsuarioId" INTEGER NOT NULL,
    "resultado" "EstatusConfirmacionExperiencia" NOT NULL,
    "motivo" TEXT,
    "versionConfirmada" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConfirmacionExperiencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrupoCarrera" (
    "id" SERIAL NOT NULL,
    "carreraId" INTEGER NOT NULL,
    "descripcion" TEXT,
    "reglas" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrupoCarrera_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicacionGrupoCarrera" (
    "id" SERIAL NOT NULL,
    "grupoId" INTEGER NOT NULL,
    "autorPerfilId" INTEGER NOT NULL,
    "autorUsuarioId" INTEGER NOT NULL,
    "categoria" "CategoriaPublicacionGrupo" NOT NULL DEFAULT 'GENERAL',
    "contenido" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ocultoPorModeracion" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicacionGrupoCarrera_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogoFrasesTestimonio" (
    "id" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "polaridad" "Polaridad" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogoFrasesTestimonio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestimonioEmpresa" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "experienciaId" INTEGER NOT NULL,
    "calidadAprendizaje" INTEGER NOT NULL,
    "apoyoTutorEmpresarial" INTEGER NOT NULL,
    "ambienteLaboral" INTEGER NOT NULL,
    "cumplimientoApoyos" INTEGER NOT NULL,
    "recomiendaEstadia" BOOLEAN NOT NULL DEFAULT true,
    "comentario" TEXT,
    "tagsSeleccionados" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "esAnonimo" BOOLEAN NOT NULL DEFAULT false,
    "archivadoEn" TIMESTAMP(3),
    "publicado" BOOLEAN NOT NULL DEFAULT true,
    "ocultoPorModeracion" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TestimonioEmpresa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_correo_key" ON "User"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "Estudiante_usuarioId_key" ON "Estudiante"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Estudiante_matricula_key" ON "Estudiante"("matricula");

-- CreateIndex
CREATE UNIQUE INDEX "Empresa_usuarioId_key" ON "Empresa"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Empresa_rfc_key" ON "Empresa"("rfc");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentoVerificacionEmpresa_empresaId_key" ON "DocumentoVerificacionEmpresa"("empresaId");

-- CreateIndex
CREATE UNIQUE INDEX "Admin_usuarioId_key" ON "Admin"("usuarioId");

-- CreateIndex
CREATE INDEX "Postulacion_vacanteId_estatus_createdAt_idx" ON "Postulacion"("vacanteId", "estatus", "createdAt");

-- CreateIndex
CREATE INDEX "Postulacion_estudianteId_createdAt_idx" ON "Postulacion"("estudianteId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Postulacion_estudianteId_vacanteId_key" ON "Postulacion"("estudianteId", "vacanteId");

-- CreateIndex
CREATE INDEX "PostulacionEvento_postulacionId_secuencia_idx" ON "PostulacionEvento"("postulacionId", "secuencia");

-- CreateIndex
CREATE INDEX "Notificacion_usuarioId_leidaAt_createdAt_idx" ON "Notificacion"("usuarioId", "leidaAt", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Notificacion_usuarioId_tipo_createdAt_idx" ON "Notificacion"("usuarioId", "tipo", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "OutboxEvento_claveDeduplicacion_key" ON "OutboxEvento"("claveDeduplicacion");

-- CreateIndex
CREATE INDEX "OutboxEvento_estado_notBefore_idx" ON "OutboxEvento"("estado", "notBefore");

-- CreateIndex
CREATE UNIQUE INDEX "AsignacionPlaza_postulacionId_key" ON "AsignacionPlaza"("postulacionId");

-- CreateIndex
CREATE INDEX "AsignacionPlaza_vacanteId_estatus_expiraAt_idx" ON "AsignacionPlaza"("vacanteId", "estatus", "expiraAt");

-- CreateIndex
CREATE INDEX "TrabajoCierre_vacanteId_estado_idx" ON "TrabajoCierre"("vacanteId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "MagicCVDraft_estudianteId_key" ON "MagicCVDraft"("estudianteId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_email_key" ON "PasswordResetToken"("email");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_usuarioId_key" ON "Subscription"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_stripeCustomerId_key" ON "Subscription"("stripeCustomerId");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_stripeSubscriptionId_key" ON "Subscription"("stripeSubscriptionId");

-- CreateIndex
CREATE INDEX "AIUsageLog_usuarioId_createdAt_idx" ON "AIUsageLog"("usuarioId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceLinkCode_codigo_key" ON "DeviceLinkCode"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "PerfilComunidad_estudianteId_key" ON "PerfilComunidad"("estudianteId");

-- CreateIndex
CREATE UNIQUE INDEX "PerfilComunidad_empresaId_key" ON "PerfilComunidad"("empresaId");

-- CreateIndex
CREATE INDEX "PerfilComunidad_presenciaSocialActiva_mostrarEnInternet_idx" ON "PerfilComunidad"("presenciaSocialActiva", "mostrarEnInternet");

-- CreateIndex
CREATE INDEX "Seguimiento_seguidoPerfilId_createdAt_idx" ON "Seguimiento"("seguidoPerfilId", "createdAt");

-- CreateIndex
CREATE INDEX "Seguimiento_seguidorPerfilId_createdAt_idx" ON "Seguimiento"("seguidorPerfilId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Seguimiento_seguidorPerfilId_seguidoPerfilId_key" ON "Seguimiento"("seguidorPerfilId", "seguidoPerfilId");

-- CreateIndex
CREATE INDEX "SolicitudSeguimiento_receptorPerfilId_estatus_idx" ON "SolicitudSeguimiento"("receptorPerfilId", "estatus");

-- CreateIndex
CREATE INDEX "SolicitudSeguimiento_solicitantePerfilId_estatus_idx" ON "SolicitudSeguimiento"("solicitantePerfilId", "estatus");

-- CreateIndex
CREATE UNIQUE INDEX "SolicitudSeguimiento_solicitantePerfilId_receptorPerfilId_key" ON "SolicitudSeguimiento"("solicitantePerfilId", "receptorPerfilId");

-- CreateIndex
CREATE INDEX "Bloqueo_bloqueadorPerfilId_idx" ON "Bloqueo"("bloqueadorPerfilId");

-- CreateIndex
CREATE INDEX "Bloqueo_bloqueadoPerfilId_idx" ON "Bloqueo"("bloqueadoPerfilId");

-- CreateIndex
CREATE UNIQUE INDEX "Bloqueo_bloqueadorPerfilId_bloqueadoPerfilId_key" ON "Bloqueo"("bloqueadorPerfilId", "bloqueadoPerfilId");

-- CreateIndex
CREATE INDEX "Publicacion_activa_ocultaPorModeracion_audiencia_createdAt_idx" ON "Publicacion"("activa", "ocultaPorModeracion", "audiencia", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Publicacion_autorPerfilId_audiencia_createdAt_idx" ON "Publicacion"("autorPerfilId", "audiencia", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Publicacion_empresaId_createdAt_idx" ON "Publicacion"("empresaId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReaccionPublicacion_publicacionId_perfilId_key" ON "ReaccionPublicacion"("publicacionId", "perfilId");

-- CreateIndex
CREATE INDEX "CompartidoPublicacion_publicacionId_createdAt_idx" ON "CompartidoPublicacion"("publicacionId", "createdAt");

-- CreateIndex
CREATE INDEX "CompartidoPublicacion_actorPerfilId_createdAt_idx" ON "CompartidoPublicacion"("actorPerfilId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Reporte_claveDeduplicacion_key" ON "Reporte"("claveDeduplicacion");

-- CreateIndex
CREATE INDEX "Reporte_estatus_createdAt_idx" ON "Reporte"("estatus", "createdAt");

-- CreateIndex
CREATE INDEX "Reporte_tipoDestino_estatus_idx" ON "Reporte"("tipoDestino", "estatus");

-- CreateIndex
CREATE UNIQUE INDEX "ReporteEvidencia_reporteId_key" ON "ReporteEvidencia"("reporteId");

-- CreateIndex
CREATE INDEX "ReporteEvento_reporteId_createdAt_idx" ON "ReporteEvento"("reporteId", "createdAt");

-- CreateIndex
CREATE INDEX "SolicitudContacto_receptorPerfilId_estatus_expiraAt_idx" ON "SolicitudContacto"("receptorPerfilId", "estatus", "expiraAt");

-- CreateIndex
CREATE INDEX "SolicitudContacto_emisorPerfilId_estatus_idx" ON "SolicitudContacto"("emisorPerfilId", "estatus");

-- CreateIndex
CREATE INDEX "SolicitudContacto_postulacionId_idx" ON "SolicitudContacto"("postulacionId");

-- CreateIndex
CREATE UNIQUE INDEX "Conversacion_solicitudId_key" ON "Conversacion"("solicitudId");

-- CreateIndex
CREATE INDEX "Conversacion_estatus_ultimoMensajeAt_idx" ON "Conversacion"("estatus", "ultimoMensajeAt");

-- CreateIndex
CREATE INDEX "Conversacion_postulacionId_idx" ON "Conversacion"("postulacionId");

-- CreateIndex
CREATE INDEX "ParticipanteConversacion_perfilId_idx" ON "ParticipanteConversacion"("perfilId");

-- CreateIndex
CREATE UNIQUE INDEX "ParticipanteConversacion_conversacionId_perfilId_key" ON "ParticipanteConversacion"("conversacionId", "perfilId");

-- CreateIndex
CREATE INDEX "Mensaje_conversacionId_createdAt_idx" ON "Mensaje"("conversacionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Mensaje_conversacionId_secuencia_key" ON "Mensaje"("conversacionId", "secuencia");

-- CreateIndex
CREATE UNIQUE INDEX "Mensaje_conversacionId_claveIdempotencia_key" ON "Mensaje"("conversacionId", "claveIdempotencia");

-- CreateIndex
CREATE INDEX "DocumentoEstudiante_estudianteId_activo_idx" ON "DocumentoEstudiante"("estudianteId", "activo");

-- CreateIndex
CREATE INDEX "PermisoDocumento_conversacionId_documentoId_idx" ON "PermisoDocumento"("conversacionId", "documentoId");

-- CreateIndex
CREATE INDEX "PermisoDocumento_beneficiarioPerfilId_estatus_idx" ON "PermisoDocumento"("beneficiarioPerfilId", "estatus");

-- CreateIndex
CREATE INDEX "ConexionEstudiante_receptorPerfilId_estatus_idx" ON "ConexionEstudiante"("receptorPerfilId", "estatus");

-- CreateIndex
CREATE INDEX "ConexionEstudiante_solicitantePerfilId_estatus_idx" ON "ConexionEstudiante"("solicitantePerfilId", "estatus");

-- CreateIndex
CREATE UNIQUE INDEX "ConexionEstudiante_solicitantePerfilId_receptorPerfilId_key" ON "ConexionEstudiante"("solicitantePerfilId", "receptorPerfilId");

-- CreateIndex
CREATE INDEX "ComentarioPublicacion_publicacionId_activo_createdAt_idx" ON "ComentarioPublicacion"("publicacionId", "activo", "createdAt");

-- CreateIndex
CREATE INDEX "ComentarioPublicacion_publicacionId_parentId_createdAt_idx" ON "ComentarioPublicacion"("publicacionId", "parentId", "createdAt");

-- CreateIndex
CREATE INDEX "ComentarioPublicacion_raizId_createdAt_idx" ON "ComentarioPublicacion"("raizId", "createdAt");

-- CreateIndex
CREATE INDEX "ComentarioPublicacion_autorPerfilId_createdAt_idx" ON "ComentarioPublicacion"("autorPerfilId", "createdAt");

-- CreateIndex
CREATE INDEX "ExperienciaEstudiante_estudianteId_createdAt_idx" ON "ExperienciaEstudiante"("estudianteId", "createdAt");

-- CreateIndex
CREATE INDEX "ExperienciaEstudiante_empresaId_estatusConfirmacion_idx" ON "ExperienciaEstudiante"("empresaId", "estatusConfirmacion");

-- CreateIndex
CREATE INDEX "ExperienciaEstudiante_perfilId_estatusConfirmacion_idx" ON "ExperienciaEstudiante"("perfilId", "estatusConfirmacion");

-- CreateIndex
CREATE INDEX "ConfirmacionExperiencia_experienciaId_createdAt_idx" ON "ConfirmacionExperiencia"("experienciaId", "createdAt");

-- CreateIndex
CREATE INDEX "ConfirmacionExperiencia_confirmadorPerfilId_createdAt_idx" ON "ConfirmacionExperiencia"("confirmadorPerfilId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GrupoCarrera_carreraId_key" ON "GrupoCarrera"("carreraId");

-- CreateIndex
CREATE INDEX "PublicacionGrupoCarrera_grupoId_createdAt_idx" ON "PublicacionGrupoCarrera"("grupoId", "createdAt");

-- CreateIndex
CREATE INDEX "PublicacionGrupoCarrera_autorPerfilId_createdAt_idx" ON "PublicacionGrupoCarrera"("autorPerfilId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TestimonioEmpresa_experienciaId_key" ON "TestimonioEmpresa"("experienciaId");

-- CreateIndex
CREATE INDEX "TestimonioEmpresa_empresaId_publicado_idx" ON "TestimonioEmpresa"("empresaId", "publicado");

-- CreateIndex
CREATE INDEX "TestimonioEmpresa_estudianteId_idx" ON "TestimonioEmpresa"("estudianteId");

-- AddForeignKey
ALTER TABLE "Estudiante" ADD CONSTRAINT "Estudiante_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Estudiante" ADD CONSTRAINT "Estudiante_universidadId_fkey" FOREIGN KEY ("universidadId") REFERENCES "Universidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Estudiante" ADD CONSTRAINT "Estudiante_carreraId_fkey" FOREIGN KEY ("carreraId") REFERENCES "Carrera"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Empresa" ADD CONSTRAINT "Empresa_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoVerificacionEmpresa" ADD CONSTRAINT "DocumentoVerificacionEmpresa_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoVerificacionEmpresa" ADD CONSTRAINT "DocumentoVerificacionEmpresa_revisadaPorId_fkey" FOREIGN KEY ("revisadaPorId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Admin" ADD CONSTRAINT "Admin_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vacante" ADD CONSTRAINT "Vacante_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postulacion" ADD CONSTRAINT "Postulacion_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postulacion" ADD CONSTRAINT "Postulacion_vacanteId_fkey" FOREIGN KEY ("vacanteId") REFERENCES "Vacante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostulacionEvento" ADD CONSTRAINT "PostulacionEvento_postulacionId_fkey" FOREIGN KEY ("postulacionId") REFERENCES "Postulacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacion" ADD CONSTRAINT "Notificacion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacion" ADD CONSTRAINT "Notificacion_actorPerfilId_fkey" FOREIGN KEY ("actorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsignacionPlaza" ADD CONSTRAINT "AsignacionPlaza_vacanteId_fkey" FOREIGN KEY ("vacanteId") REFERENCES "Vacante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsignacionPlaza" ADD CONSTRAINT "AsignacionPlaza_postulacionId_fkey" FOREIGN KEY ("postulacionId") REFERENCES "Postulacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandejaEstado" ADD CONSTRAINT "BandejaEstado_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrabajoCierre" ADD CONSTRAINT "TrabajoCierre_vacanteId_fkey" FOREIGN KEY ("vacanteId") REFERENCES "Vacante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Experiencia" ADD CONSTRAINT "Experiencia_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EducacionExtra" ADD CONSTRAINT "EducacionExtra_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistorialComunicacion" ADD CONSTRAINT "HistorialComunicacion_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistorialComunicacion" ADD CONSTRAINT "HistorialComunicacion_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MagicCVDraft" ADD CONSTRAINT "MagicCVDraft_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIUsageLog" ADD CONSTRAINT "AIUsageLog_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceLinkCode" ADD CONSTRAINT "DeviceLinkCode_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfilComunidad" ADD CONSTRAINT "PerfilComunidad_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfilComunidad" ADD CONSTRAINT "PerfilComunidad_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Seguimiento" ADD CONSTRAINT "Seguimiento_seguidorPerfilId_fkey" FOREIGN KEY ("seguidorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Seguimiento" ADD CONSTRAINT "Seguimiento_seguidoPerfilId_fkey" FOREIGN KEY ("seguidoPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudSeguimiento" ADD CONSTRAINT "SolicitudSeguimiento_solicitantePerfilId_fkey" FOREIGN KEY ("solicitantePerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudSeguimiento" ADD CONSTRAINT "SolicitudSeguimiento_receptorPerfilId_fkey" FOREIGN KEY ("receptorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bloqueo" ADD CONSTRAINT "Bloqueo_bloqueadorPerfilId_fkey" FOREIGN KEY ("bloqueadorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bloqueo" ADD CONSTRAINT "Bloqueo_bloqueadoPerfilId_fkey" FOREIGN KEY ("bloqueadoPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publicacion" ADD CONSTRAINT "Publicacion_autorPerfilId_fkey" FOREIGN KEY ("autorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publicacion" ADD CONSTRAINT "Publicacion_creadoPorUsuarioId_fkey" FOREIGN KEY ("creadoPorUsuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publicacion" ADD CONSTRAINT "Publicacion_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publicacion" ADD CONSTRAINT "Publicacion_vacanteId_fkey" FOREIGN KEY ("vacanteId") REFERENCES "Vacante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publicacion" ADD CONSTRAINT "Publicacion_experienciaId_fkey" FOREIGN KEY ("experienciaId") REFERENCES "ExperienciaEstudiante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReaccionPublicacion" ADD CONSTRAINT "ReaccionPublicacion_publicacionId_fkey" FOREIGN KEY ("publicacionId") REFERENCES "Publicacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReaccionPublicacion" ADD CONSTRAINT "ReaccionPublicacion_perfilId_fkey" FOREIGN KEY ("perfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompartidoPublicacion" ADD CONSTRAINT "CompartidoPublicacion_publicacionId_fkey" FOREIGN KEY ("publicacionId") REFERENCES "Publicacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompartidoPublicacion" ADD CONSTRAINT "CompartidoPublicacion_actorPerfilId_fkey" FOREIGN KEY ("actorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_publicacionId_fkey" FOREIGN KEY ("publicacionId") REFERENCES "Publicacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_perfilReportadoId_fkey" FOREIGN KEY ("perfilReportadoId") REFERENCES "PerfilComunidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_comentarioId_fkey" FOREIGN KEY ("comentarioId") REFERENCES "ComentarioPublicacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_testimonioId_fkey" FOREIGN KEY ("testimonioId") REFERENCES "TestimonioEmpresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_publicacionGrupoId_fkey" FOREIGN KEY ("publicacionGrupoId") REFERENCES "PublicacionGrupoCarrera"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_denunciantePerfilId_fkey" FOREIGN KEY ("denunciantePerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_denuncianteUsuarioId_fkey" FOREIGN KEY ("denuncianteUsuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReporteEvidencia" ADD CONSTRAINT "ReporteEvidencia_reporteId_fkey" FOREIGN KEY ("reporteId") REFERENCES "Reporte"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReporteEvento" ADD CONSTRAINT "ReporteEvento_reporteId_fkey" FOREIGN KEY ("reporteId") REFERENCES "Reporte"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReporteEvento" ADD CONSTRAINT "ReporteEvento_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudContacto" ADD CONSTRAINT "SolicitudContacto_emisorPerfilId_fkey" FOREIGN KEY ("emisorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudContacto" ADD CONSTRAINT "SolicitudContacto_receptorPerfilId_fkey" FOREIGN KEY ("receptorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudContacto" ADD CONSTRAINT "SolicitudContacto_postulacionId_fkey" FOREIGN KEY ("postulacionId") REFERENCES "Postulacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudContacto" ADD CONSTRAINT "SolicitudContacto_vacanteId_fkey" FOREIGN KEY ("vacanteId") REFERENCES "Vacante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversacion" ADD CONSTRAINT "Conversacion_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "SolicitudContacto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversacion" ADD CONSTRAINT "Conversacion_postulacionId_fkey" FOREIGN KEY ("postulacionId") REFERENCES "Postulacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversacion" ADD CONSTRAINT "Conversacion_vacanteId_fkey" FOREIGN KEY ("vacanteId") REFERENCES "Vacante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipanteConversacion" ADD CONSTRAINT "ParticipanteConversacion_conversacionId_fkey" FOREIGN KEY ("conversacionId") REFERENCES "Conversacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipanteConversacion" ADD CONSTRAINT "ParticipanteConversacion_perfilId_fkey" FOREIGN KEY ("perfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensaje" ADD CONSTRAINT "Mensaje_conversacionId_fkey" FOREIGN KEY ("conversacionId") REFERENCES "Conversacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensaje" ADD CONSTRAINT "Mensaje_emisorPerfilId_fkey" FOREIGN KEY ("emisorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensaje" ADD CONSTRAINT "Mensaje_emisorUsuarioId_fkey" FOREIGN KEY ("emisorUsuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensaje" ADD CONSTRAINT "Mensaje_documentoPermisoId_fkey" FOREIGN KEY ("documentoPermisoId") REFERENCES "PermisoDocumento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoEstudiante" ADD CONSTRAINT "DocumentoEstudiante_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermisoDocumento" ADD CONSTRAINT "PermisoDocumento_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "DocumentoEstudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermisoDocumento" ADD CONSTRAINT "PermisoDocumento_conversacionId_fkey" FOREIGN KEY ("conversacionId") REFERENCES "Conversacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermisoDocumento" ADD CONSTRAINT "PermisoDocumento_otorgadoPorPerfilId_fkey" FOREIGN KEY ("otorgadoPorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermisoDocumento" ADD CONSTRAINT "PermisoDocumento_beneficiarioPerfilId_fkey" FOREIGN KEY ("beneficiarioPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConexionEstudiante" ADD CONSTRAINT "ConexionEstudiante_solicitantePerfilId_fkey" FOREIGN KEY ("solicitantePerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConexionEstudiante" ADD CONSTRAINT "ConexionEstudiante_receptorPerfilId_fkey" FOREIGN KEY ("receptorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComentarioPublicacion" ADD CONSTRAINT "ComentarioPublicacion_publicacionId_fkey" FOREIGN KEY ("publicacionId") REFERENCES "Publicacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComentarioPublicacion" ADD CONSTRAINT "ComentarioPublicacion_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "ComentarioPublicacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComentarioPublicacion" ADD CONSTRAINT "ComentarioPublicacion_autorPerfilId_fkey" FOREIGN KEY ("autorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComentarioPublicacion" ADD CONSTRAINT "ComentarioPublicacion_autorUsuarioId_fkey" FOREIGN KEY ("autorUsuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExperienciaEstudiante" ADD CONSTRAINT "ExperienciaEstudiante_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExperienciaEstudiante" ADD CONSTRAINT "ExperienciaEstudiante_perfilId_fkey" FOREIGN KEY ("perfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExperienciaEstudiante" ADD CONSTRAINT "ExperienciaEstudiante_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExperienciaEstudiante" ADD CONSTRAINT "ExperienciaEstudiante_postulacionId_fkey" FOREIGN KEY ("postulacionId") REFERENCES "Postulacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfirmacionExperiencia" ADD CONSTRAINT "ConfirmacionExperiencia_experienciaId_fkey" FOREIGN KEY ("experienciaId") REFERENCES "ExperienciaEstudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfirmacionExperiencia" ADD CONSTRAINT "ConfirmacionExperiencia_confirmadorPerfilId_fkey" FOREIGN KEY ("confirmadorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfirmacionExperiencia" ADD CONSTRAINT "ConfirmacionExperiencia_confirmadorUsuarioId_fkey" FOREIGN KEY ("confirmadorUsuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrupoCarrera" ADD CONSTRAINT "GrupoCarrera_carreraId_fkey" FOREIGN KEY ("carreraId") REFERENCES "Carrera"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicacionGrupoCarrera" ADD CONSTRAINT "PublicacionGrupoCarrera_grupoId_fkey" FOREIGN KEY ("grupoId") REFERENCES "GrupoCarrera"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicacionGrupoCarrera" ADD CONSTRAINT "PublicacionGrupoCarrera_autorPerfilId_fkey" FOREIGN KEY ("autorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicacionGrupoCarrera" ADD CONSTRAINT "PublicacionGrupoCarrera_autorUsuarioId_fkey" FOREIGN KEY ("autorUsuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestimonioEmpresa" ADD CONSTRAINT "TestimonioEmpresa_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestimonioEmpresa" ADD CONSTRAINT "TestimonioEmpresa_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestimonioEmpresa" ADD CONSTRAINT "TestimonioEmpresa_experienciaId_fkey" FOREIGN KEY ("experienciaId") REFERENCES "ExperienciaEstudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- =============================================================================
-- Restricciones CHECK que prisma/schema.prisma no puede expresar.
-- Vienen de la migración 20260922_fase1_comunidad_moderacion. La de "Reporte"
-- (chk_reporte_destino_valido) no se conserva: impedía reportar comentarios y
-- testimonios, que el esquema ya permite (KAN-26).
-- =============================================================================

-- Un perfil de comunidad tiene exactamente un dueño: un estudiante o una empresa.
ALTER TABLE "PerfilComunidad"
ADD CONSTRAINT "chk_perfil_comunidad_owner_exclusivo"
CHECK (
  ("estudianteId" IS NOT NULL AND "empresaId" IS NULL) OR
  ("estudianteId" IS NULL AND "empresaId" IS NOT NULL)
);

-- Nadie se sigue a sí mismo.
ALTER TABLE "Seguimiento"
ADD CONSTRAINT "chk_seguimiento_no_auto"
CHECK ("seguidorPerfilId" <> "seguidoPerfilId");

-- Nadie se bloquea a sí mismo.
ALTER TABLE "Bloqueo"
ADD CONSTRAINT "chk_bloqueo_no_auto"
CHECK ("bloqueadorPerfilId" <> "bloqueadoPerfilId");
