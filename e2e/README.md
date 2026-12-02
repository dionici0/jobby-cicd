# Pruebas de punta a punta (Playwright)

Recorren Joby en un navegador real como lo haría una persona: registro, perfil, vacantes, postulaciones y lo que hace
la escuela. Cada prueba deja en el reporte:

- **video y capturas** de cada paso (con un rótulo abajo que dice qué está pasando);
- **traza** para revisar paso a paso lo que vio el navegador;
- **lo que quedó en la base** (adjuntos «BD · …») y **los correos que salieron** (adjunto «Correos enviados»);
- los avisos (toasts) que mostró la pantalla.

Una prueba falla si la página tiene errores de JavaScript, de consola o respuestas 5xx, aunque el flujo termine.

## Qué necesitas

- PostgreSQL local y una base **`joby_test_<algo>`** solo para esto. Las pruebas se niegan a correr contra cualquier
  otra base o contra un servidor que no sea de esta computadora. Si la base no existe, la crean.
- Los puertos 3046 (la app) y 3048 (un ZeptoMail falso que guarda los correos; no sale nada a internet).

## Cómo correrlas

```bash
export E2E_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/joby_test_e2e

npm run e2e:compilar   # compila la app con las variables de prueba (una vez, o cuando cambie el código)
npm run e2e            # corre todas; Playwright levanta la app y el correo falso
npm run e2e -- -g "A4" # solo las que tienen «A4» en el nombre
npm run e2e:reporte    # abre el reporte con videos, capturas, trazas y adjuntos
```

Antes de cada corrida se aplican las migraciones pendientes y el seed (que solo crea lo que falta); **no se borra
nada**. Cada prueba crea sus propios datos con correos, RFC y matrículas únicos, así que se pueden repetir sobre la
misma base. Las contraseñas del admin y de las empresas del seed se generan la primera vez y quedan en
`e2e/.resultados/claves.json` (no se sube al repo).

Para empezar de cero (borra la base `joby_test_*`): `npm run e2e:borrar-bd`.

## Atajos de tiempo

Lo que en la vida real tarda (los 5 minutos de gracia, que venza una vacante, los 30 días sin respuesta, los 7 días de
un registro sin verificar) se adelanta cambiando la fecha en la base y corriendo la tarea diaria real
(`/api/cron/diaria`). Están en `apoyo/bd.ts` y cada prueba los nombra como «(atajo de tiempo)».

## Organización

| Archivo | Qué prueba |
|---|---|
| `flujo-principal.e2e.ts` | Una empresa nueva aprobada publica 5 vacantes, un estudiante se postula a todas y cada una termina distinto: seleccionado, cierre, vencimiento, retiro de la escuela y baja de la empresa |
| `a-registro-acceso.e2e.ts` | Bloque A: quién se registra, datos repetidos, el código de verificación, el login, recuperar la contraseña, volver a la vacante y la limpieza de registros sin verificar |
| `c-app-movil.e2e.ts` | La app (`/m`, DEC-095): la barra, buscar y abrir una vacante, postularse con el modal de la web (estadía) y cancelar y reactivar dentro de los 5 minutos |
| `d-comunidad-beta.e2e.ts` | La comunidad en beta (DEC-096): activar la presencia social, publicar, comentar, borrar una respuesta sin perder el hilo (HZ-136), reportar, y el admin con el aviso en la campana oculta, advierte (campana y correo) y suspende |

Los nombres de las pruebas llevan la regla del spec que comprueban (`RN-…`, `HZ-…`). Los ayudantes están en `apoyo/`:
`acciones.ts` (pantallas), `bd.ts` (base y atajos), `correo.ts` (correo falso) y `fixtures.ts` (rótulo y errores).
