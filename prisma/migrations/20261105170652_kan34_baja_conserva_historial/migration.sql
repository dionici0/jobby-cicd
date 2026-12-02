-- KAN-34 (RN-CTA-12, RN-CTA-19, DEC-009; PM, 2026-11-05): al borrar la cuenta de un estudiante dado de
-- baja, sus postulaciones, conversaciones, mensajes, publicaciones, comentarios y reportes se conservan
-- sin autor (SET NULL) y se muestran como "Estudiante dado de baja". Los permisos sobre sus documentos se
-- borran con su perfil (CASCADE). Antes, varias relaciones RESTRICT impedían borrar la cuenta (HZ-37, HZ-65).

-- DropForeignKey
ALTER TABLE "ComentarioPublicacion" DROP CONSTRAINT "ComentarioPublicacion_autorPerfilId_fkey";

-- DropForeignKey
ALTER TABLE "ComentarioPublicacion" DROP CONSTRAINT "ComentarioPublicacion_autorUsuarioId_fkey";

-- DropForeignKey
ALTER TABLE "Mensaje" DROP CONSTRAINT "Mensaje_emisorPerfilId_fkey";

-- DropForeignKey
ALTER TABLE "Mensaje" DROP CONSTRAINT "Mensaje_emisorUsuarioId_fkey";

-- DropForeignKey
ALTER TABLE "PermisoDocumento" DROP CONSTRAINT "PermisoDocumento_beneficiarioPerfilId_fkey";

-- DropForeignKey
ALTER TABLE "PermisoDocumento" DROP CONSTRAINT "PermisoDocumento_otorgadoPorPerfilId_fkey";

-- DropForeignKey
ALTER TABLE "Postulacion" DROP CONSTRAINT "Postulacion_estudianteId_fkey";

-- DropForeignKey
ALTER TABLE "Publicacion" DROP CONSTRAINT "Publicacion_autorPerfilId_fkey";

-- DropForeignKey
ALTER TABLE "Publicacion" DROP CONSTRAINT "Publicacion_creadoPorUsuarioId_fkey";

-- DropForeignKey
ALTER TABLE "PublicacionGrupoCarrera" DROP CONSTRAINT "PublicacionGrupoCarrera_autorPerfilId_fkey";

-- DropForeignKey
ALTER TABLE "PublicacionGrupoCarrera" DROP CONSTRAINT "PublicacionGrupoCarrera_autorUsuarioId_fkey";

-- DropForeignKey
ALTER TABLE "Reporte" DROP CONSTRAINT "Reporte_denunciantePerfilId_fkey";

-- DropForeignKey
ALTER TABLE "Reporte" DROP CONSTRAINT "Reporte_denuncianteUsuarioId_fkey";

-- DropForeignKey
ALTER TABLE "Reporte" DROP CONSTRAINT "Reporte_perfilReportadoId_fkey";

-- DropForeignKey
ALTER TABLE "SolicitudContacto" DROP CONSTRAINT "SolicitudContacto_emisorPerfilId_fkey";

-- DropForeignKey
ALTER TABLE "SolicitudContacto" DROP CONSTRAINT "SolicitudContacto_receptorPerfilId_fkey";

-- AlterTable
ALTER TABLE "ComentarioPublicacion" ALTER COLUMN "autorPerfilId" DROP NOT NULL,
ALTER COLUMN "autorUsuarioId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Mensaje" ALTER COLUMN "emisorPerfilId" DROP NOT NULL,
ALTER COLUMN "emisorUsuarioId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Postulacion" ALTER COLUMN "estudianteId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Publicacion" ALTER COLUMN "autorPerfilId" DROP NOT NULL,
ALTER COLUMN "creadoPorUsuarioId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "PublicacionGrupoCarrera" ALTER COLUMN "autorPerfilId" DROP NOT NULL,
ALTER COLUMN "autorUsuarioId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Reporte" ALTER COLUMN "denunciantePerfilId" DROP NOT NULL,
ALTER COLUMN "denuncianteUsuarioId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "SolicitudContacto" ALTER COLUMN "emisorPerfilId" DROP NOT NULL,
ALTER COLUMN "receptorPerfilId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Postulacion" ADD CONSTRAINT "Postulacion_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publicacion" ADD CONSTRAINT "Publicacion_autorPerfilId_fkey" FOREIGN KEY ("autorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publicacion" ADD CONSTRAINT "Publicacion_creadoPorUsuarioId_fkey" FOREIGN KEY ("creadoPorUsuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_perfilReportadoId_fkey" FOREIGN KEY ("perfilReportadoId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_denunciantePerfilId_fkey" FOREIGN KEY ("denunciantePerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reporte" ADD CONSTRAINT "Reporte_denuncianteUsuarioId_fkey" FOREIGN KEY ("denuncianteUsuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudContacto" ADD CONSTRAINT "SolicitudContacto_emisorPerfilId_fkey" FOREIGN KEY ("emisorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudContacto" ADD CONSTRAINT "SolicitudContacto_receptorPerfilId_fkey" FOREIGN KEY ("receptorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensaje" ADD CONSTRAINT "Mensaje_emisorPerfilId_fkey" FOREIGN KEY ("emisorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensaje" ADD CONSTRAINT "Mensaje_emisorUsuarioId_fkey" FOREIGN KEY ("emisorUsuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermisoDocumento" ADD CONSTRAINT "PermisoDocumento_otorgadoPorPerfilId_fkey" FOREIGN KEY ("otorgadoPorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermisoDocumento" ADD CONSTRAINT "PermisoDocumento_beneficiarioPerfilId_fkey" FOREIGN KEY ("beneficiarioPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComentarioPublicacion" ADD CONSTRAINT "ComentarioPublicacion_autorPerfilId_fkey" FOREIGN KEY ("autorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComentarioPublicacion" ADD CONSTRAINT "ComentarioPublicacion_autorUsuarioId_fkey" FOREIGN KEY ("autorUsuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicacionGrupoCarrera" ADD CONSTRAINT "PublicacionGrupoCarrera_autorPerfilId_fkey" FOREIGN KEY ("autorPerfilId") REFERENCES "PerfilComunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicacionGrupoCarrera" ADD CONSTRAINT "PublicacionGrupoCarrera_autorUsuarioId_fkey" FOREIGN KEY ("autorUsuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
