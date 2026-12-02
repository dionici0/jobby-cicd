# Resumen de tareas · Lote 12 · Comunidad beta y moderación con efecto

Fuente: [prd.md](prd.md) y [techspec.md](techspec.md). Rama `feat/lote12-comunidad-beta`, sobre `develop`.

## Tasks

- [x] 1.0 **Comentarios (HZ-136).**
  - Una respuesta se borra sola.
  - La lista dice `esMio` y `puedeEliminar`.
  - Confirmación en línea, sin diálogos nativos.
  - Pruebas.
- [x] 2.0 **Módulos de moderación.** `medidasModeracion`, `autorReporte` y `avisosModeracion`, con sus pruebas.
- [x] 3.0 **Acciones de moderación.**
  - Campana a los admins al reportar.
  - Lista con autor y reportes previos.
  - Resolver con las 4 medidas: advertencia (campana y correo) y suspender con la acción del panel.
  - Pruebas.
- [x] 4.0 **Panel del admin.**
  - Caso con autor, medidas que aplican y textos en español.
  - `?reporte=` preselecciona el caso.
  - «Moderación» en el menú con el contador.
  - Pruebas.
- [x] 5.0 **Beta.**
  - Etiqueta en los menús de estudiante y empresa, en la pestaña de la app y en los muros.
  - Aviso de presencia social en el muro web.
  - Pruebas.
- [x] 6.0 **E2E** `d-comunidad-beta` con la comunidad encendida en el e2e; ajustar `c-app-movil`.
- [x] 7.0 **Documentación.**
  - DEC-096 y HZ-136; HZ-26 resuelto en parte.
  - `05-administracion.md` §1.5, `06-notificaciones.md` y RN-GEN-01.
  - `docs/produccion.md` y `.env.example` con `INTERRUPTOR_COMUNIDAD=true`.
- [x] 8.0 **Validación.**
  - tsc, lint, vitest, integración y e2e.
  - Revisión independiente.
  - Prueba en Chrome de los casos de uso (crear, comentar, borrar, reportar, moderar).

## Execution Order

1.0 → 2.0 → 3.0 → 4.0 → 5.0 → 6.0 → 7.0 → 8.0
