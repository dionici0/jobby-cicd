-- KAN-34: índices en las columnas de autor que el borrado de una cuenta deja en null (DEC-080). Sin
-- ellos, cada cuenta borrada recorría completas estas tablas.

-- CreateIndex
CREATE INDEX "ComentarioPublicacion_autorUsuarioId_idx" ON "ComentarioPublicacion"("autorUsuarioId");

-- CreateIndex
CREATE INDEX "Mensaje_emisorUsuarioId_idx" ON "Mensaje"("emisorUsuarioId");

-- CreateIndex
CREATE INDEX "Mensaje_emisorPerfilId_idx" ON "Mensaje"("emisorPerfilId");

-- CreateIndex
CREATE INDEX "Publicacion_creadoPorUsuarioId_idx" ON "Publicacion"("creadoPorUsuarioId");

-- CreateIndex
CREATE INDEX "PublicacionGrupoCarrera_autorUsuarioId_idx" ON "PublicacionGrupoCarrera"("autorUsuarioId");

-- CreateIndex
CREATE INDEX "Reporte_denunciantePerfilId_idx" ON "Reporte"("denunciantePerfilId");

-- CreateIndex
CREATE INDEX "Reporte_denuncianteUsuarioId_idx" ON "Reporte"("denuncianteUsuarioId");

-- CreateIndex
CREATE INDEX "Reporte_perfilReportadoId_idx" ON "Reporte"("perfilReportadoId");

