# Revisión · KAN-42 · Lo que ve cada lado de una postulación

**Rama:** `feat/kan-42-lo-que-ve-cada-lado` contra `develop`

**Commits revisados:**
- `6fbd31b` feat(postulaciones): el CV se guarda una sola vez y cada lado recibe solo lo que le toca
- `89b4c10` docs(spec): registra KAN-42 con su PRD y marca RN-POS-05, 12 y 14

El commit `8e74893` solo registra el ticket 16 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES. No hubo problemas de severidad alta ni huecos de permisos
o fugas de datos. El de severidad media quedó resuelto con su prueba contra PostgreSQL. De los de severidad baja,
cuatro se corrigieron y dos quedan anotados: el orden del despliegue (va en el ticket 28) y que las suites de
integración no deben correr en paralelo.

## Resumen de la revisión

- **Rutas del CV:** la empresa solo abre el CV de su vacante con la gracia terminada, con las mismas reglas del
  expediente para canceladas y estudiantes ocultos (RN-GEN-05); también el estudiante dueño y un admin. Para
  cualquier otro responde 404, sin caché y con `nosniff`.
- **Lo que llega al navegador:** «Mis postulaciones» y «Candidatos» mandan solo lo que muestran: sin notas
  internas, RFC, PDF ni copia completa del perfil. Ningún archivo de `src` lee las columnas quitadas.
- **Migración:** aplicada sobre datos de prueba. Cada CV queda una vez por estudiante y contenido, y las
  referencias apuntan al archivo correcto. Las rutas locales viejas y las postulaciones sin estudiante se
  descartan, `autorMensaje` queda bien asignado y el esquema final coincide con `schema.prisma`.
- **Mensajes:** todos los caminos activos guardan `autorMensaje`; el texto predeterminado queda como «Aviso de
  Joby».
- **App móvil:** el contrato de `/api/v1` se mantiene (`tieneCV`, `cv_url` como data URL, y `url` al subir y al
  generar).

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | **Dos postulaciones a la vez del mismo estudiante podían dejar una sin CV, o fallar.** Postular bloqueaba al estudiante con `FOR SHARE`, que dos transacciones pueden tener a la vez. Una edición dentro de la gracia borraba el archivo que la otra acababa de reutilizar, y el `SET NULL` dejaba esa postulación sin CV. Con el mismo PDF nuevo, el `upsert` podía chocar con la llave única. | Postular bloquea al estudiante con `FOR UPDATE`, justo después de su cuenta (cuenta → Estudiante → Empresa → Vacante). Sus postulaciones y los cambios de su CV se esperan entre sí. Prueba de integración con los dos casos: falla con el bloqueo anterior y pasa con el nuevo. |
| 2 | Baja | **«Cargar más» se saltaba una postulación** si la tarjeta del cursor ya no cumplía el filtro (cambió de estatus o cumplió 30 días), por el `skip: 1`. | El cursor se excluye por id, sin `skip`. Comprobado contra PostgreSQL en los dos casos; prueba de la consulta. |
| 3 | Baja | **`prisma/seed-stress.ts` todavía escribía `cv_url`**, y Prisma lo rechazaba al ejecutarlo. | Crea el `ArchivoCV` del estudiante y pone `cvArchivoId`. |
| 4 | Baja | **Orden del despliegue:** la migración quita columnas que lee la versión que hoy está en producción. | Anotado en el ticket 28: se aplica junto con el despliegue, como la de KAN-45. No hay usuarios en producción. |
| 5 | Baja | **Dos escrituras de eventos sin `autorMensaje`** en el código de reservas que ya nadie llama (`expirarReservas.ts`, `responderOfertaPlaza.ts`). | Llevan su autor (JOBY y ESTUDIANTE), por si se reactivan. |
| 6 | Baja | **Las suites de integración pueden chocar si corren en paralelo:** la de concurrencia exige la cola de correos vacía en toda la base. | Se queda así: `npm run test:integracion` las corre una tras otra (`--no-file-parallelism`), y la suite del CV limpia sus correos. |

**Observación de la revisión visual:** con `npm run dev`, React 19 manda al navegador, como datos de depuración,
el resultado de las consultas del componente del servidor, y ahí aparecía la copia del perfil. Con el build de
producción (`next start`) ya no aparece: el HTML de «Mis postulaciones» no trae la copia, el id del archivo, la
nota ni datos privados.

## Verificación

- `npx vitest run`: 2333 pruebas en verde.
- `npm run test:integracion` contra una base temporal con la migración: 79 en verde, 6 de ellas nuevas, en la
  suite del CV:
  - un solo archivo para dos postulaciones con el CV del perfil;
  - la empresa sigue viendo el CV que recibió;
  - el archivo que nada usa se borra;
  - postular y cambiar el CV a la vez;
  - dos postulaciones a la vez;
  - la dirección del CV por empresa.
- **Migración:** además, aplicada a mano sobre una base en el estado anterior con datos viejos (CV repetidos,
  una ruta local, una postulación sin estudiante y eventos de cada autor).
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 450 problemas, seis menos que `develop`.
- `npm run build`: compila.
- `prisma migrate diff`: el esquema y las migraciones coinciden.
- **En Chrome**, con el build de producción y una base temporal:
  - postular con el CV del perfil no crea otro archivo;
  - «Todas» deja fuera la rechazada hace 31 días, que sigue en «No seleccionadas», con conteos que coinciden;
  - «Ver mi envío» y el expediente abren el CV por su dirección;
  - la lista de candidatos no trae el PDF ni la copia;
  - otra empresa y una sesión cerrada reciben 404;
  - «En revisión» sin mensaje se ve como «Aviso de Joby», y la nota interna no llega al navegador del estudiante.
