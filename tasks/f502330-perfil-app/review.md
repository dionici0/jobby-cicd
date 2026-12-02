# Revisión · El perfil de la app (`f502330`) adaptado a develop

**Rama:** `feat/api-v1-perfil` contra `develop`. Es una mezcla de `origin/main` (trae `f502330`, del 27 de octubre, que
solo estaba en `main`) con los conflictos resueltos. Decisión del PM del 2026-11-24: traerlo en lugar de descartarlo.

**Importante al fusionar:** este MR entra con merge commit, sin aplastar ni hacer rebase. Si se aplasta, se pierde el
vínculo con `f502330` y pasar `develop` a `main` vuelve a chocar.

**Estado de la revisión:** APROBADA CON OBSERVACIONES. No hubo nada de severidad alta. El problema medio y los bajos se
corrigieron.

## Resumen de la revisión

- **La mezcla no le quita nada a develop:** en el login y en la verificación de la app solo se agregan líneas. Siguen
  KAN-52, el `tokenVerificacion` (HZ-93), el admin pendiente (DEC-048) y `sesionVersion`.
- **El paso develop → main queda limpio:** `origin/main` ya es ancestro y `git merge-tree` no da conflictos.
- **Sin fugas de datos:** las tres respuestas usan la cuenta de la sesión, y el CV no viaja. La verificación lee los
  datos solo después de que el código activó la cuenta.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| M1 | Media | **El `PATCH` validaba menos que la web.** Aceptaba habilidades vacías (sin ellas no se postula, DEC-039), duplicadas, ubicaciones fuera del catálogo, el estado sin el municipio e idiomas de texto libre. | Las reglas de los pasos 1 y 2 de la web: al menos una habilidad y sin repetir, estado y municipio del catálogo y juntos, e idiomas del catálogo con el formato «Inglés - B2» y sin repetir. |
| B1 | Baja | La foto, guardada como data URL, viajaba en el login y en la verificación: hasta unos 2.7 MB por respuesta. | Al entrar solo viaja `tieneFoto`. La foto llega con `GET /api/v1/perfil`. |
| B2 | Baja | La biografía aceptaba 1,000 caracteres y la web, 500. | 500, como el paso 1 de la web. |
| B3 | Baja | Los errores de zod salían en inglés. | Mensajes propios en español, por ejemplo «Esto no se puede cambiar desde la app: matricula.». |
| B4 | Baja | Faltaban casos: un cuerpo que no es JSON, la cuenta pendiente, el código incorrecto, los 403 del login y `tieneCV` en falso. | Agregados. |
| B5 | Baja | La nota del ticket 28 sobre `f502330` quedaba vieja. | Se corrigió en la rama de los interruptores (MR !51), para no chocar en la misma línea. |

## Dudas para el PM

1. **Contrato de la app:** si alguien ya programó la app contra el `f502330` de `main`, hay cambios:
   - ya no llega `cv_url`, sino `tieneCV`;
   - la foto llega en el perfil, no al entrar;
   - `periodo_academico_texto` llega `null` en lugar de «No asignado»;
   - el `PATCH` rechaza campos de más;
   - la verificación pide `tokenVerificacion`.

   ¿Hay que avisarle a quien la desarrolla?
2. **Empresas en la app:** una empresa que verifica su código en la app recibe sesión. Ya pasaba antes y le toca a
   KAN-49 (RN-CTA-08). ¿Se confirma?

## Verificación

- `npx vitest run`: 3,060 pruebas en verde. Las del cambio son 64: perfil, login, verificación y periodo.
- `npx tsc --noEmit`: sin errores.
- `eslint` en los archivos del cambio: limpio.
- `npm run build`: compila.
- `npm run test:integracion`: 142 en verde.
- `npm run lint`: 431 problemas, como en `develop`.
- **Chrome, con el build de producción y una base temporal (2026-11-24):**
  - **Login de la app:** devuelve los datos académicos («7° cuatrimestre», `tieneFoto`, sin la foto; 739 bytes). Una
    empresa en el acceso de estudiante recibe 403, y una contraseña incorrecta, 401.
  - **`GET /api/v1/perfil`:** trae los datos académicos, los del perfil y `tieneCV`. Sin token o con uno falso: 401.
    Con el token de una empresa: 403.
  - **`PATCH /api/v1/perfil`:** rechazó los 11 casos inválidos con su mensaje en español:
    - un campo ajeno y una biografía de 501 caracteres;
    - habilidades vacías o que no son lista;
    - un idioma libre o repetido;
    - el estado sin el municipio, un municipio de otro estado o un estado inventado;
    - un cuerpo que no es JSON o que es una lista.
  - **El cambio válido** se guardó normalizado: biografía sin espacios, habilidades con mayúscula inicial y sin repetir,
    e idiomas y ubicación del catálogo. Se ve en `/perfil` y en el perfil público.
  - **`verify-otp`:** con una cuenta pendiente, el login da `tokenVerificacion`. Sin él, o con un código incorrecto
    («Te quedan 4 intentos»), responde 400. Con el código correcto da sesión y los datos académicos
    (`periodo_academico_texto: null` sin periodo).
  - **Detalle del navegador:** con una cookie `session` vieja en el navegador, el `Bearer` no se lee (la cookie va
    primero). La app nativa no manda cookies, así que no le afecta.
