-- KAN-42 · RN-POS-05 (DEC-042): cada archivo de CV se guarda una sola vez y el perfil y las postulaciones lo
-- referencian. HZ-67: el historial guarda quién escribió cada mensaje. Todo en una transacción.
BEGIN;

-- CreateEnum
CREATE TYPE "AutorMensaje" AS ENUM ('EMPRESA', 'JOBY', 'ESTUDIANTE');

-- CreateTable
CREATE TABLE "ArchivoCV" (
    "id" SERIAL NOT NULL,
    "estudianteId" INTEGER NOT NULL,
    "hash" CHAR(64) NOT NULL,
    "contenido" BYTEA NOT NULL,
    "tamano" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchivoCV_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Estudiante" ADD COLUMN "cvArchivoId" INTEGER;
ALTER TABLE "Postulacion" ADD COLUMN "cvArchivoId" INTEGER;
ALTER TABLE "PostulacionEvento" ADD COLUMN "autorMensaje" "AutorMensaje";

-- CreateIndex
CREATE UNIQUE INDEX "ArchivoCV_estudianteId_hash_key" ON "ArchivoCV"("estudianteId", "hash");
CREATE UNIQUE INDEX "Estudiante_cvArchivoId_key" ON "Estudiante"("cvArchivoId");
CREATE INDEX "Postulacion_cvArchivoId_idx" ON "Postulacion"("cvArchivoId");

-- AddForeignKey
ALTER TABLE "Estudiante" ADD CONSTRAINT "Estudiante_cvArchivoId_fkey" FOREIGN KEY ("cvArchivoId") REFERENCES "ArchivoCV"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Postulacion" ADD CONSTRAINT "Postulacion_cvArchivoId_fkey" FOREIGN KEY ("cvArchivoId") REFERENCES "ArchivoCV"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ArchivoCV" ADD CONSTRAINT "ArchivoCV_estudianteId_fkey" FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Datos: los CV guardados como data URL pasan a "ArchivoCV", uno por estudiante y contenido. El prefijo
-- 'data:application/pdf;base64,' tiene 28 caracteres. Un valor con otro formato (una ruta a un archivo local de
-- versiones viejas) no se puede leer desde aquí y se descarta: esos archivos no existen en Vercel.
CREATE TEMP TABLE "cv_migrado" ON COMMIT DROP AS
SELECT 'perfil'::text AS "origen", e."id" AS "filaId", e."id" AS "estudianteId",
       decode(substring(e."cv_url" FROM 29), 'base64') AS "contenido"
FROM "Estudiante" e
WHERE e."cv_url" LIKE 'data:application/pdf;base64,%'
UNION ALL
SELECT 'postulacion', p."id", p."estudianteId", decode(substring(p."cv_url_snapshot" FROM 29), 'base64')
FROM "Postulacion" p
WHERE p."estudianteId" IS NOT NULL AND p."cv_url_snapshot" LIKE 'data:application/pdf;base64,%';

ALTER TABLE "cv_migrado" ADD COLUMN "hash" CHAR(64);
UPDATE "cv_migrado" SET "hash" = encode(sha256("contenido"), 'hex');

INSERT INTO "ArchivoCV" ("estudianteId", "hash", "contenido", "tamano")
SELECT DISTINCT ON ("estudianteId", "hash") "estudianteId", "hash", "contenido", length("contenido")
FROM "cv_migrado";

UPDATE "Estudiante" e SET "cvArchivoId" = a."id"
FROM "cv_migrado" m JOIN "ArchivoCV" a ON a."estudianteId" = m."estudianteId" AND a."hash" = m."hash"
WHERE m."origen" = 'perfil' AND e."id" = m."filaId";

UPDATE "Postulacion" p SET "cvArchivoId" = a."id"
FROM "cv_migrado" m JOIN "ArchivoCV" a ON a."estudianteId" = m."estudianteId" AND a."hash" = m."hash"
WHERE m."origen" = 'postulacion' AND p."id" = m."filaId";

-- Datos: quién escribió cada mensaje que ya existe (HZ-67). Lo que hizo un admin, el «Vista» y los textos de Joby
-- (predeterminados de KAN-41, cierres y vencimiento) son de Joby; lo del estudiante, del estudiante.
UPDATE "PostulacionEvento" SET "autorMensaje" = CASE
    WHEN "actorRol" = 'ESTUDIANTE' THEN 'ESTUDIANTE'::"AutorMensaje"
    WHEN "actorRol" = 'ADMIN' OR "tipo" = 'VISTA'
        OR "mensajePublico" LIKE 'Convocatoria concluida:%'
        OR "mensajePublico" IN (
            'La empresa está revisando tu postulación',
            'Gracias por tu interés. En esta ocasión la empresa decidió continuar con otros candidatos',
            'Esta vacante se cerró y tu postulación ya no continuará. Gracias por tu interés; sigue explorando otras vacantes en Joby.',
            'La convocatoria terminó sin una respuesta de la empresa. Te invitamos a seguir postulando'
        ) THEN 'JOBY'::"AutorMensaje"
    ELSE 'EMPRESA'::"AutorMensaje"
END
WHERE "mensajePublico" IS NOT NULL;

-- AlterTable: ya no se guarda el PDF en base64
ALTER TABLE "Estudiante" DROP COLUMN "cv_url";
ALTER TABLE "Postulacion" DROP COLUMN "cv_url_snapshot";

COMMIT;
