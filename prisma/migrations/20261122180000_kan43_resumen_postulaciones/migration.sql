-- KAN-43 (RN-NOT-03, DEC-053): hasta qué instante ya contó el resumen diario de postulaciones nuevas.
-- A las empresas que ya existen se les pone la hora de la migración, para que su primer resumen no cuente
-- postulaciones viejas. Prisma guarda los instantes como timestamp UTC sin zona.
BEGIN;

ALTER TABLE "Empresa" ADD COLUMN "resumenPostulacionesHasta" TIMESTAMP(3);

UPDATE "Empresa" SET "resumenPostulacionesHasta" = (NOW() AT TIME ZONE 'UTC');

COMMIT;
