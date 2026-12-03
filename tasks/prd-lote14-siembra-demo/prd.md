# PRD · Lote 14 · Siembra de demostración para la presentación (DEC-098)

## Overview

Para la presentación, la base de producción se reinicia y quedaría vacía. El PM pidió datos ficticios y realistas que
respeten las reglas del spec, para que Joby se vea usado, más cinco cuentas para exponer. El registro con código por
correo se muestra en vivo con correos del equipo.

## Objectives

- Unas 20 empresas inventadas, con fotos libres de su giro, en todos los estados de revisión; dos pendientes para
  aprobarlas en vivo.
- Vacantes, estudiantes, postulaciones y comunidad en estados coherentes, con la historia que dejaría la app.
- Cinco cuentas para exponer (admin, dos empresas, dos estudiantes) con contraseñas al azar en un archivo privado.
- Que nadie reciba un correo por la siembra, ni al sembrar ni en la tarea diaria de los días siguientes.
- Que no se pueda tocar producción por error y que se pueda volver a sembrar o quitar.

## Requirements

1. `npm run demo:fotos` baja las fotos (CC0) fuera del repositorio; `demo:sembrar` las usa sin red.
2. Antes de escribir, `reglas.ts` revisa los datos contra el spec (RFC, teléfonos, catálogos, horario, fechas límite,
   línea de tiempo, quién se postula, publica o reacciona) y se detiene si algo no cumple.
3. Todo va en una sola transacción. Sin `--produccion --confirmar <base>` solo acepta una base de esta computadora.
4. Las empresas siguen los flujos reales: solicitud, revisión de la constancia, aprobación, discrepancia, rechazo,
   suspensión y desactivación, cada uno con su bitácora, historial y aviso.
5. Las postulaciones tienen sus eventos en orden, snapshots, CV y avisos; las de una vacante cerrada se resuelven como
   lo hace «Cerrar vacante».
6. Los correos inventados son `.invalid`; no hay filas en la cola de correos; lo sembrado cuenta como avisado.
7. `--reemplazar` borra solo lo de la siembra (y lo que otras cuentas hicieron sobre ello) y siembra de nuevo;
   `--quitar` solo borra. `--cuentas` pone correos de verdad a las cuentas para exponer.
8. `npm run demo:verificar` revisa lo sembrado con las funciones de la app y prueba que cada contraseña entra.

## Out of Scope

- Cambios en la app, en el esquema o migraciones.
- Correr la siembra en producción: lo aprueba el PM y se hace después de probarla en local.
- Registrar cuentas por la interfaz o con códigos por correo.

## Validation

- `reglas.test.ts`, `opciones.test.ts` y `carreras.test.ts` (20 pruebas); suite completa, `tsc`, lint de los archivos nuevos y `next build`.
- Base local `joby_test_demo14`: sembrar, verificar (192 revisiones), reemplazar, quitar y las protecciones de destino.
- Chrome con `next dev -p 3000`: catálogo, perfil y candidatos de la empresa, expediente con CV, postulaciones y perfil
  de la estudiante, gestión de empresas, aprobación pendiente, moderación y comunidad.
- Recorrido de todas las funciones principales sobre lo sembrado (Chrome, correo falso): registro con un correo real de
  la UT, entrar y salir con cada rol, publicar, editar, pausar, reactivar y borrar una vacante, postularse, cancelar y
  reactivar, seleccionar y descartar candidatos, comunidad (publicar, «me gusta», comentar, reportar, retirar), baja
  voluntaria y reactivación, validar constancia, aprobar, registrar discrepancia, suspender y levantar, desactivar y
  reactivar empresa y estudiante, moderar y retirar una vacante. Llegaron los 14 correos esperados. De ahí salió que
  `--reemplazar` dejaba la cola de correos de las cuentas sembradas; ya la borra.
- Segunda vuelta: rechazar y reabrir una empresa, cerrar una vacante con candidatos (solo los pendientes reciben
  respuesta), vincular y desvincular el reloj, y la experiencia y el CV en PDF sin IA. El QR del reloj abría
  `/perfil-publico-estudiante/…`, una ruta que ya no existe (404); ahora usa el enlace firmado `/p/…` (RN-GEN-03).
- CV con IA en local, con una clave de Gemini (`IA_PROVEEDOR=gemini`): el asistente sugirió una mejor descripción de
  la experiencia, se aplicó al CV y salió en el PDF; «Importar datos desde CV» leyó resumen, habilidades, experiencia
  y educación del PDF y los guardó. Las dos llamadas quedaron en `AIUsageLog`. Ese día `gemini-flash-latest` respondió
  503 (saturado) en 6 de 6 intentos y `gemini-flash-lite-latest` en 2 de 6, así que producción usa
  `GEMINI_MODELO=gemini-flash-lite-latest`.
