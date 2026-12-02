BEGIN;

-- RN-GEN-03 (DEC-059): el CV solo se abre desde el perfil público si el estudiante activa «Compartir mi CV»
ALTER TABLE "Estudiante" ADD COLUMN     "compartir_cv" BOOLEAN NOT NULL DEFAULT false;

-- RN-EMP-14 (DEC-027): abrir el perfil público de una empresa ya no crea su perfil de comunidad; desde KAN-39 se crea
-- al aprobarla. Las empresas aprobadas que todavía no lo tienen lo reciben aquí, con los valores de una aprobada.
INSERT INTO "PerfilComunidad" ("empresaId", "presenciaSocialActiva", "permitirPropuestas", "mostrarEnInternet", "createdAt", "updatedAt")
SELECT e."id", true, true, true, (NOW() AT TIME ZONE 'UTC'), (NOW() AT TIME ZONE 'UTC')
FROM "Empresa" e
WHERE e."estatus_verificacion" = 'APROBADA'
  AND NOT EXISTS (SELECT 1 FROM "PerfilComunidad" p WHERE p."empresaId" = e."id");

COMMIT;
