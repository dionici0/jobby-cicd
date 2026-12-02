-- KAN-37 · RN-EMP-08, RN-EMP-09, RN-ADM-04 (DEC-019, DEC-026): se guarda desde cuándo está suspendida una empresa; a
-- los 30 días de Chetumal la tarea diaria cierra sus vacantes y responde a sus candidatos. Todo en una transacción.
BEGIN;

ALTER TABLE "Empresa" ADD COLUMN     "suspendidaAt" TIMESTAMP(3);

-- Las que ya están suspendidas cuentan sus 30 días desde hoy: sus candidatos todavía no habían visto el aviso. La
-- columna no tiene zona horaria y Prisma la lee como UTC, así que se guarda la hora en UTC.
UPDATE "Empresa" SET "suspendidaAt" = (NOW() AT TIME ZONE 'UTC') WHERE "estatus_verificacion" = 'SUSPENDIDA';

-- RN-EMP-08: una empresa que no está aprobada no tiene vacantes abiertas. Antes, pedir cambios a una aprobada no las
-- pausaba (HZ-29); las que quedaron abiertas pasan a pausadas, como ya pasa al suspender.
UPDATE "Vacante" SET "estatus" = 'PAUSADA', "updatedAt" = (NOW() AT TIME ZONE 'UTC')
WHERE "estatus" = 'ABIERTA' AND "procesoConcluidoAt" IS NULL
  AND "empresaId" IN (SELECT "id" FROM "Empresa" WHERE "estatus_verificacion" <> 'APROBADA');

COMMIT;
