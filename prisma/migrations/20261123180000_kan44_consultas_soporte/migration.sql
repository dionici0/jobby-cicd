-- KAN-44 (RN-NOT-10, DEC-056): bandeja de consultas del Centro de ayuda. Solo crea; no toca datos.
BEGIN;

-- CreateEnum
CREATE TYPE "PerfilConsulta" AS ENUM ('ESTUDIANTE', 'EMPRESA', 'ADMINISTRATIVO', 'OTRO');

-- CreateTable
CREATE TABLE "ConsultaSoporte" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "perfil" "PerfilConsulta" NOT NULL,
    "mensaje" TEXT NOT NULL,
    "atendidaAt" TIMESTAMP(3),
    "atendidaPorAdminId" INTEGER,
    "atendidaPorNombre" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultaSoporte_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsultaSoporte_atendidaAt_createdAt_idx" ON "ConsultaSoporte"("atendidaAt", "createdAt");

-- AddForeignKey
ALTER TABLE "ConsultaSoporte" ADD CONSTRAINT "ConsultaSoporte_atendidaPorAdminId_fkey" FOREIGN KEY ("atendidaPorAdminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;


COMMIT;
