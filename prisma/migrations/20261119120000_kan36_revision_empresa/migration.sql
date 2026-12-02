-- KAN-36 · RN-EMP-04, RN-ADM-03 (DEC-047, DEC-063): se guarda que la empresa ya fue aprobada y el estado desde
-- el que se la suspendió. HZ-51: estado y municipio dejan de tener valor por defecto. Todo en una transacción.
BEGIN;

ALTER TABLE "Empresa" ADD COLUMN     "estatusAntesDeSuspension" "EstatusEmpresa",
ADD COLUMN     "primeraAprobacionAt" TIMESTAMP(3),
ALTER COLUMN "estado" DROP DEFAULT,
ALTER COLUMN "municipio" DROP DEFAULT;

-- Las aprobadas y las suspendidas ya fueron aprobadas (antes solo se suspendía desde APROBADA).
UPDATE "Empresa" SET "primeraAprobacionAt" = "updatedAt"
WHERE "estatus_verificacion" IN ('APROBADA', 'SUSPENDIDA') AND "primeraAprobacionAt" IS NULL;

-- Las que la escuela regresó a correcciones estando aprobadas recibieron este mensaje.
UPDATE "Empresa" e SET "primeraAprobacionAt" = h."primero"
FROM (
    SELECT "empresaId", MIN("createdAt") AS "primero" FROM "HistorialComunicacion"
    WHERE "asunto" = 'Acción Requerida: Cambios en tu cuenta aprobada' GROUP BY "empresaId"
) h
WHERE e."id" = h."empresaId" AND e."primeraAprobacionAt" IS NULL;

UPDATE "Empresa" SET "estatusAntesDeSuspension" = 'APROBADA'
WHERE "estatus_verificacion" = 'SUSPENDIDA' AND "estatusAntesDeSuspension" IS NULL;

-- Antes solo se suspendía a una aprobada, y crear vacantes exigía estar aprobada: también ya fueron aprobadas
-- las que tienen una suspensión en su historial o alguna vacante.
UPDATE "Empresa" e SET "primeraAprobacionAt" = e."updatedAt"
WHERE e."primeraAprobacionAt" IS NULL AND (
    EXISTS (SELECT 1 FROM "HistorialComunicacion" h WHERE h."empresaId" = e."id" AND h."tipo" = 'SUSPENSION')
    OR EXISTS (SELECT 1 FROM "Vacante" v WHERE v."empresaId" = e."id")
);

-- RN-EMP-13, DEC-016: en revisión la empresa ya no sube su CSF. Las que quedaron en PENDIENTE sin una constancia
-- que se pueda revisar (por la reactivación o la discrepancia anteriores) pasan a correcciones para subirla.
UPDATE "Empresa" e SET "estatus_verificacion" = 'REQUIERE_CAMBIOS',
    "motivo_rechazo" = 'Adjunta una Constancia de Situación Fiscal nueva y vuelve a enviar tu solicitud.'
WHERE e."estatus_verificacion" = 'PENDIENTE' AND NOT EXISTS (
    SELECT 1 FROM "DocumentoVerificacionEmpresa" d
    WHERE d."empresaId" = e."id" AND (d."resultado" = 'VALIDADA' OR d."archivoBase64" IS NOT NULL)
);

COMMIT;
