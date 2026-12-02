-- AlterTable
ALTER TABLE "User" ADD COLUMN     "intentos_otp_fallidos" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ContadorIntentos" (
    "clave" TEXT NOT NULL,
    "correo" TEXT,
    "intentos" INTEGER NOT NULL,
    "ventanaInicio" TIMESTAMP(3) NOT NULL,
    "bloqueadoHasta" TIMESTAMP(3),
    "vence" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContadorIntentos_pkey" PRIMARY KEY ("clave")
);

-- CreateIndex
CREATE INDEX "ContadorIntentos_correo_idx" ON "ContadorIntentos"("correo");

-- CreateIndex
CREATE INDEX "ContadorIntentos_vence_idx" ON "ContadorIntentos"("vence");
