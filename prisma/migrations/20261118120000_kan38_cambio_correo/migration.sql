-- KAN-38 (RN-EMP-16, DEC-018): cambio de correo pedido por la empresa, con su código y su escalera de reenvíos.
BEGIN;

-- CreateTable
CREATE TABLE "CambioCorreoPendiente" (
    "usuarioId" INTEGER NOT NULL,
    "correoNuevo" TEXT NOT NULL,
    "codigoHash" TEXT NOT NULL,
    "expiraAt" TIMESTAMP(3) NOT NULL,
    "intentosFallidos" INTEGER NOT NULL DEFAULT 0,
    "reenvios" INTEGER NOT NULL DEFAULT 0,
    "ultimoEnvioAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CambioCorreoPendiente_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateIndex
CREATE INDEX "CambioCorreoPendiente_ultimoEnvioAt_idx" ON "CambioCorreoPendiente"("ultimoEnvioAt");

-- AddForeignKey
ALTER TABLE "CambioCorreoPendiente" ADD CONSTRAINT "CambioCorreoPendiente_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


COMMIT;
