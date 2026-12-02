# Revisión · KAN-34 · Dar de baja al estudiante sin borrar su historial

**Rama:** `feat/kan-34-baja-sin-borrar-historial`, sobre `feat/kan-33-recuperar-y-volver-a-vacante`

**Commits revisados:**
- `8005680` feat(cuentas): la baja del estudiante conserva su historial y el borrado ya no falla
- `d62c50c` docs(spec): marca KAN-34 como hecho y registra DEC-080 y DEC-081

**Estado de la revisión:** CAMBIOS SOLICITADOS. **Después de las correcciones:** los 12 puntos quedaron
atendidos. Tres decisiones quedan para el PM en la fila 9 de «Detalles por definir».

## Resumen de la revisión

La base estaba bien:
- la baja cancela sin borrar;
- la empresa ve lo que ya tenía y no lo que estaba en gracia;
- lo cancelado no se reenvía ni se reactiva, en la web y en la app;
- el corte de HZ-89 es correcto;
- los campos que ahora pueden ser null están protegidos;
- la migración coincide con el esquema y solo quita `NOT NULL` y cambia acciones de FK.

La baja contra la selección y el borrado contra la reactivación se serializan con el bloqueo de la fila
`User`.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Alta | El borrado fallaba siempre si alguien reportó un testimonio del estudiante: el testimonio se borra en cascada y `Reporte.testimonio` es `Restrict`. | Antes de borrar, los reportes sobre sus testimonios se desligan (`testimonioId = null`) y se conservan. La prueba de integración incluye un testimonio reportado y falla sin la corrección (se comprobó). Si el testimonio se conserva o se borra queda para el PM. |
| 2 | Media | En el caso normal (seleccionado con reserva o plaza confirmada), la empresa recibía correo y con el nombre del estudiante, por el aviso de plaza liberada. | El aviso de plaza liberada va solo a la campana y sin el nombre: «La persona que tenía su plaza confirmada en «…» ya no está disponible en Joby, así que quedó liberada.». Las pruebas de integración y de concurrencia comprueban que la empresa no recibe correo. |
| 3 | Media | Tras el borrado quedaban datos personales: la evidencia de moderación, los correos en cola, el enlace de recuperación y el texto de la invitación de chat. | La evidencia sobre su perfil queda como «Estudiante dado de baja» y la de sus publicaciones sin `autorNombre`. Se borran los correos en cola dirigidos a él y su enlace de recuperación. El texto de sus invitaciones queda sin su nombre. Los avisos que ya recibieron otros usuarios con su nombre quedan para el PM (fila 20, punto 8). |
| 4 | Media | La baja borraba también las asignaciones declinadas o vencidas y avisaba a la empresa de alguien que ya había declinado. | Solo se borran las asignaciones que ocupan lugar (confirmada o reserva vigente). Si la oferta estaba declinada o vencida, no se avisa. |
| 5 | Baja | Después de reactivar, abrir el expediente de una cancelada por la baja mostraba un error al registrar la primera vista. | La primera vista no se registra en una cancelada. |
| 6 | Baja | Desactivar a un estudiante con baja solicitada repetía el aviso del seleccionado, ahora con correo. | En ese caso no se repite (`avisarSeleccion`). |
| 7 | Baja | Los contadores de reacciones y compartidos quedaban inflados. | Se descuentan antes de borrar. |
| 8 | Baja | Faltaban índices en las columnas de autor que el borrado actualiza. | Migración `kan34_indices_autor` con los 8 índices. |
| 9 | Baja | Las pruebas no cubrían el caso real del seleccionado con plaza, ni el testimonio reportado, las reacciones o la reactivación. | La integración tiene una seleccionada con reserva vigente y otra declinada, un testimonio reportado, reacciones, compartidos, seguimientos, la evidencia con nombre, correos en cola y la reactivación de una postulación cancelada en su gracia. |
| 10 | Baja | El spec no coincidía (1.7 de cuentas, la tarea diaria en notificaciones, DEC-080). | Se actualizaron `01-cuentas.md`, `06-notificaciones.md`, DEC-080, HZ-37 y HZ-65, y la fila 9. |
| 11 | Baja | Los textos no decían que se borran los documentos ni que lo demás queda sin nombre. | El correo y la pantalla de la baja lo dicen. |
| 12 | Baja | JSDoc huérfano, un cast que afirmaba un tipo falso y colores de paleta. | Se quitó el JSDoc repetido, los `where` se tipan con los `WhereInput` de Prisma y la tabla usa tokens (`destructive`, `muted-foreground`). |
