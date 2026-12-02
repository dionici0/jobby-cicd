-- KAN-41 (RN-POS-15, DEC-037): teléfono de contacto opcional del estudiante. La empresa lo ve en el
-- expediente solo cuando lo selecciona. Formato abierto (México, Belice, …), hasta 25 caracteres.
-- Solo agrega una columna opcional: no toca datos.

BEGIN;

-- AlterTable
ALTER TABLE "Estudiante" ADD COLUMN "telefono" VARCHAR(25);

COMMIT;
