-- KAN-45 · DEC-014: el estado de la cuenta se guarda en una sola columna.
-- Las cuentas existentes toman su estado de los campos sueltos antes de borrar `activo`:
--   activo = false            -> DESACTIVADA
--   deletedAt con fecha       -> BAJA_SOLICITADA (RN-CTA-19)
--   admin o correo verificado -> ACTIVA (los admins no verifican su correo, RN-CTA-03)
--   el resto                  -> PENDIENTE

-- CreateEnum
CREATE TYPE "EstadoCuenta" AS ENUM ('PENDIENTE', 'ACTIVA', 'BAJA_SOLICITADA', 'DESACTIVADA');

-- AlterTable
ALTER TABLE "User"
ADD COLUMN     "estadoCuenta" "EstadoCuenta" NOT NULL DEFAULT 'PENDIENTE',
ADD COLUMN     "estadoCuentaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "estadoCuentaMotivo" TEXT,
ADD COLUMN     "estadoCuentaPorId" INTEGER,
ADD COLUMN     "sesionVersion" INTEGER NOT NULL DEFAULT 0;

-- Backfill
UPDATE "User" SET "estadoCuenta" = CASE
    WHEN "activo" = false THEN 'DESACTIVADA'::"EstadoCuenta"
    WHEN "deletedAt" IS NOT NULL THEN 'BAJA_SOLICITADA'::"EstadoCuenta"
    WHEN "rol" = 'ADMIN' OR "verifiedAt" IS NOT NULL THEN 'ACTIVA'::"EstadoCuenta"
    ELSE 'PENDIENTE'::"EstadoCuenta"
END;

-- AlterTable
ALTER TABLE "User" DROP COLUMN "activo";

-- CreateIndex
CREATE INDEX "User_estadoCuenta_idx" ON "User"("estadoCuenta");
