-- KAN-47: admins, superadmin y bitácora (RN-ADM-02, RN-ADM-07, RN-ADM-10). No borra datos.
BEGIN;

-- DEC-050: los cambios automáticos de una postulación quedan como SISTEMA. Se cambia el tipo de la columna sin
-- perder lo guardado: ESTUDIANTE, EMPRESA y ADMIN existen en los dos tipos.
CREATE TYPE "ActorEvento" AS ENUM ('ESTUDIANTE', 'EMPRESA', 'ADMIN', 'SISTEMA');
ALTER TABLE "PostulacionEvento" ALTER COLUMN "actorRol" TYPE "ActorEvento" USING ("actorRol"::text::"ActorEvento");

-- El nombre del admin en la fecha de la acción. Lo anterior se llena con el nombre de hoy.
ALTER TABLE "BitacoraAdmin" ADD COLUMN     "actorNombre" TEXT;
ALTER TABLE "HistorialComunicacion" ADD COLUMN     "adminNombre" TEXT;
UPDATE "BitacoraAdmin" b
SET "actorNombre" = NULLIF(TRIM(a."nombre" || ' ' || a."apellidoPaterno"), '')
FROM "Admin" a
WHERE b."adminId" = a."id";
UPDATE "HistorialComunicacion" h
SET "adminNombre" = NULLIF(TRIM(a."nombre" || ' ' || a."apellidoPaterno"), '')
FROM "Admin" a
WHERE h."adminId" = a."id";

-- RN-ADM-10 (DEC-051): cuándo envió la empresa su solicitud. A las que ya están en revisión se les pone su última
-- edición, que es lo más cercano que hay.
ALTER TABLE "Empresa" ADD COLUMN     "solicitudEnviadaAt" TIMESTAMP(3);
UPDATE "Empresa" SET "solicitudEnviadaAt" = "updatedAt" WHERE "estatus_verificacion" = 'PENDIENTE';

-- RN-ADM-02 (DEC-048): desde ahora, un admin sin verifiedAt es uno que todavía no crea su contraseña. Los admins que
-- ya entran (creados por script) quedan verificados desde su alta.
UPDATE "User" SET "verifiedAt" = "createdAt"
WHERE "rol" = 'ADMIN' AND "estadoCuenta" = 'ACTIVA' AND "verifiedAt" IS NULL;

COMMIT;
