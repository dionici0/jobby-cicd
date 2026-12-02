-- KAN-35 (RN-CTA-20, RN-CTA-21, DEC-013, RN-ADM-07, DEC-050):
-- - Se quita el estatus académico INACTIVO. No hay usuarios reales (DEC-013); por si una base de prueba
--   lo tuviera, pasa a ACTIVO antes de cambiar el tipo. Se compara como texto para que se pueda repetir.
-- - Bitácora de las acciones de los admins, que estrena la corrección de la matrícula.
-- Todo va en una sola transacción: si algo falla, no queda a medias.

BEGIN;

UPDATE "Estudiante" SET "estatus_academico" = 'ACTIVO' WHERE "estatus_academico"::text = 'INACTIVO';

-- AlterEnum
CREATE TYPE "EstatusAcademico_new" AS ENUM ('ACTIVO', 'EGRESADO');
ALTER TABLE "public"."Estudiante" ALTER COLUMN "estatus_academico" DROP DEFAULT;
ALTER TABLE "Estudiante" ALTER COLUMN "estatus_academico" TYPE "EstatusAcademico_new" USING ("estatus_academico"::text::"EstatusAcademico_new");
ALTER TYPE "EstatusAcademico" RENAME TO "EstatusAcademico_old";
ALTER TYPE "EstatusAcademico_new" RENAME TO "EstatusAcademico";
DROP TYPE "public"."EstatusAcademico_old";
ALTER TABLE "Estudiante" ALTER COLUMN "estatus_academico" SET DEFAULT 'ACTIVO';
-- CreateTable
CREATE TABLE "BitacoraAdmin" (
    "id" SERIAL NOT NULL,
    "actorTipo" TEXT NOT NULL DEFAULT 'ADMIN',
    "adminId" INTEGER,
    "accion" TEXT NOT NULL,
    "objetivoTipo" TEXT NOT NULL,
    "objetivoId" INTEGER NOT NULL,
    "motivo" TEXT,
    "antes" JSONB,
    "despues" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BitacoraAdmin_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "BitacoraAdmin_objetivoTipo_objetivoId_createdAt_idx" ON "BitacoraAdmin"("objetivoTipo", "objetivoId", "createdAt");
-- CreateIndex
CREATE INDEX "BitacoraAdmin_adminId_createdAt_idx" ON "BitacoraAdmin"("adminId", "createdAt");
-- AddForeignKey
ALTER TABLE "BitacoraAdmin" ADD CONSTRAINT "BitacoraAdmin_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
