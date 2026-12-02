-- DEC-092: la última constancia fiscal validada se conserva mientras exista la cuenta.
BEGIN;

ALTER TABLE "DocumentoVerificacionEmpresa" ADD COLUMN "validadaBase64" TEXT,
ADD COLUMN "validadaRevisadaAt" TIMESTAMP(3),
ADD COLUMN "validadaSha256" TEXT,
ADD COLUMN "validadaSubidaAt" TIMESTAMP(3);

COMMIT;
