# Resumen de tareas · KAN-39 · Qué se muestra en público

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos;
- al final, `npx tsc --noEmit`, `npm run build` y `npm run test:integracion`.

## Tasks

- [x] 1.0 Migración `kan39_perfil_publico` y esquema (`Estudiante.compartir_cv`)
- [x] 2.0 Enlace firmado del perfil del estudiante (RN-GEN-03, HZ-76)
- [x] 3.0 `/p` sin matrícula, CV con «Compartir mi CV» y su ruta con permiso, `noindex` (RN-GEN-03, DEC-059, DEC-072)
- [x] 4.0 «Compartir mi Perfil»: interruptor del CV, enlace, textos y lista de campos permitidos
- [x] 5.0 Perfil de la empresa: no disponible, vista previa, insignia, sin escritura, experiencias y `noindex`
  (RN-EMP-14, DEC-027, HZ-63)
- [x] 6.0 Interruptor de testimonios (DEC-085)
- [x] 7.0 Comunidad y Configuración: enlace del autor, sin «Visibilidad Pública en Internet»; `aprobarEmpresa` crea
  el perfil de comunidad; empresa de la experiencia en `/p` (HZ-107)
- [x] 8.0 Pruebas unitarias e integración con PostgreSQL
- [x] 9.0 Spec: reglas, DEC-085, hallazgos y tickets (fila 14 y el 28)
