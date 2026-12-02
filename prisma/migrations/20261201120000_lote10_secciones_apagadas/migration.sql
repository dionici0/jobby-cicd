-- RN-GEN-03 (DEC-093): las secciones del perfil público vienen apagadas; el estudiante activa las que quiera mostrar.
-- Solo cambia el valor por defecto: lo que cada estudiante ya eligió se queda como está.
ALTER TABLE "Estudiante" ALTER COLUMN "compartir_experiencia" SET DEFAULT false,
ALTER COLUMN "compartir_proyectos" SET DEFAULT false,
ALTER COLUMN "compartir_habilidades" SET DEFAULT false,
ALTER COLUMN "compartir_idiomas" SET DEFAULT false,
ALTER COLUMN "compartir_educacion" SET DEFAULT false;
