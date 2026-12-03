# Poner Joby en producción (ticket 28, KAN-53)

Pasos para dejar Joby en Vercel, en orden. Esta vez es **para la presentación**, todavía sin usuarios reales (DEC-087):
los correos salen por Resend, el CV con IA se queda encendido, el reloj y la cartelera `/tv` se apagan (DEC-088) y la
comunidad se enciende en beta, con el chat apagado (DEC-096).

Todo lo que toca la base se hace con tres comandos que leen un archivo `.env.produccion` (git lo ignora, como todo
`.env*`). Ninguno borra la base ni usa `migrate reset` o `db push`.

| Comando | Qué hace |
|---|---|
| `npm run produccion:revisar` | Revisa las variables y la base **sin cambiar nada**: qué falta, qué migraciones faltan, si hay superadmin. Nunca muestra un valor |
| `npm run produccion:migrar` | Dice qué migraciones aplicaría. Las aplica (`prisma migrate deploy`) solo con `-- --confirmar <nombre de la base>` |
| `npm run produccion:admin` | Crea el primer superadmin con `ADMIN_EMAIL` y `ADMIN_PASSWORD`. Si ya existe, no cambia nada |

Los valores de `.env.produccion` ganan sobre los de la terminal, así que un `DATABASE_URL` que quedó en la terminal no
manda nada a otra base. Para usar otro archivo: `npm run produccion:revisar -- --env <archivo>`.

## 0. Lo que necesitas

- Acceso al proyecto de Vercel y al proveedor de la base de datos de producción.
- La clave de Resend (`RESEND_API_KEY`) **de la cuenta donde está verificado `jobychetumal.online`**. El dominio ya
  tiene los registros de Resend (`resend._domainkey`, y `send` con SPF y MX), así que quien los dio de alta tiene esa
  cuenta y el acceso a los DNS en Hostinger. Con una clave de otra cuenta, Resend rechaza el remitente.
- La rama `develop` con todo lo que va a la presentación.

## 1. El archivo `.env.produccion`

En la raíz del repo, copia `.env.example` como `.env.produccion` y llena lo de producción. Si el proyecto de Vercel ya
tiene las variables, puedes bajarlas con `vercel env pull .env.produccion --environment=production`. Vercel no baja las
que están marcadas como sensibles: cópialas a mano.

Para los scripts, además de lo de la tabla del paso 3:

- `DATABASE_URL`: la conexión **directa** (sin pooler), porque `prisma migrate deploy` no funciona bien con el pooler.
- `ADMIN_EMAIL` y `ADMIN_PASSWORD`: el correo y una contraseña nueva y fuerte para el superadmin. No uses la que quedó en
  el historial de git (HZ-19). Estas dos no van en Vercel.

Corre `npm run produccion:revisar` y corrige lo que marque con ❌.

## 2. La base de datos

`npm run produccion:revisar` dice en qué caso estás:

- **«La base está vacía»** o **«Faltan N migraciones»** (opción A): `npm run produccion:migrar`, revisa la lista que
  muestra y confírmala con el comando que te da (`npm run produccion:migrar -- --confirmar <nombre de la base>`).
- **«Tiene tablas pero no el historial de migraciones»** (opción B): es la base anterior a KAN-26. Como no hay usuarios
  reales, lo limpio es **una base nueva y vacía**: créala en el proveedor (otra base o proyecto) o vacía la actual desde
  su panel, pon su conexión en `.env.produccion` y en Vercel, y sigue con la opción A. Conservar los datos de esa base
  requiere comparar su esquema con `20261103000000_migracion_base` antes de marcarla como aplicada; no hace falta
  mientras no haya usuarios reales.
- **«Migraciones que empezaron y no terminaron»**: no sigas. Revisa el error en `_prisma_migrations` antes de desplegar.

Después: `npm run produccion:admin` para crear el superadmin, y otra vez `npm run produccion:revisar`. Debe decir
«Migraciones al día» y «Hay 1 superadmin activo».

**No uses `npx prisma db seed` en producción:** crea empresas de prueba.

## 3. Variables en Vercel

En Vercel → Settings → Environment Variables, en **Production** (y en Preview, con **otra base**, si se usa):

| Variable | Valor | Si falta |
|---|---|---|
| `DATABASE_URL` | La conexión **con pooler** del proveedor (por ejemplo, con `?pgbouncer=true`) | No arranca |
| `NEXT_PUBLIC_APP_URL` | La dirección pública con `https://` (la de Vercel o el dominio) | Correos, QR y enlaces apuntan mal. Se incrusta al compilar: si la cambias, vuelve a desplegar |
| `SESSION_SECRET` | `openssl rand -hex 32` | No compila |
| `ENCRYPTION_KEY` | `openssl rand -hex 16` (exactamente 32 caracteres) | No compila. Cambiarla después invalida los enlaces `/p` ya compartidos |
| `POSTULAR_INTENT_SECRET` | `openssl rand -hex 32`, distinta de `SESSION_SECRET` | No compila |
| `CRON_SECRET` | `openssl rand -hex 32` | La tarea diaria responde 401 y no corre nada |
| `RESEND_API_KEY` | La clave de Resend (paso 0) | Nadie puede registrarse: si el código no sale, la cuenta no se crea |
| `IA_PROVEEDOR` y `GEMINI_API_KEY` | Para la presentación, `gemini` y la clave gratuita de Google AI Studio (DEC-094). Con MiniMax, en su lugar `MINIMAX_API_KEY` | Los botones del CV con IA aparecen y fallan. `produccion:revisar` dice qué proveedor usará |
| `INTERRUPTOR_RELOJ` | `apagado` (DEC-088) | El reloj queda encendido, con sus APIs públicas (HZ-78) |
| `INTERRUPTOR_TV` | `apagado` (DEC-088) | La cartelera `/tv` sigue abierta |
| `INTERRUPTOR_COMUNIDAD` | `true` (DEC-096: la comunidad en beta para la presentación) | La comunidad queda apagada: la app pierde su pestaña y el APK que abre en `/m/comunidad` da «no encontrado» |

No pongas `ZEPTOMAIL_TOKEN` hasta que ZeptoMail envíe: con las dos claves gana ZeptoMail (DEC-066). De los demás
`INTERRUPTOR_*` no pongas ninguno: quedan como vienen (CV con IA y resumen diario encendidos; chat, testimonios y
acreditaciones apagados). `ADMIN_*`, `SEED_*` y `JOBY_TEST_DATABASE_URL` son de los scripts, no de la app.

## 4. Desplegar

1. Con la base migrada y las variables puestas, abre en GitLab el MR de `develop` a `main` y fusiónalo **con merge
   commit, sin aplastar**. Vercel despliega `main` (revisa en Settings → Git que esa sea la rama de producción).
2. Si cambiaste variables después del último despliegue, vuelve a desplegar desde Vercel (Deployments → Redeploy).
3. En Settings → Cron Jobs debe aparecer `/api/cron/diaria` a las 06:00 UTC. Vercel le manda `CRON_SECRET` sola; en el
   plan Hobby corre una vez al día, dentro de esa hora.

## 5. Revisión después de desplegar

- [ ] La portada y `/vacantes` abren con la dirección de producción.
- [ ] El superadmin entra en `/admin/login` y el panel le pide su nombre la primera vez.
- [ ] Un registro de estudiante con un correo `@utchetumal.edu.mx` real recibe el código y entra.
- [ ] Una empresa se registra con un correo real, completa su perfil y envía la solicitud; el admin valida la
      constancia y la aprueba; la empresa recibe el correo.
- [ ] La empresa publica una vacante, el estudiante se postula y, pasados 5 minutos, la empresa lo ve en candidatos.
- [ ] La tarea diaria responde: `curl -H "Authorization: Bearer <CRON_SECRET>" https://<dirección>/api/cron/diaria`
      devuelve un resumen en JSON (sin el encabezado, 401).
- [ ] Con el OK del PM, la siembra de demostración (DEC-098): `npm run demo:sembrar -- --produccion --confirmar <base>`
      y `npm run demo:verificar` con las mismas opciones. Ver `docs/siembra-demo.md`.

## 6. Después de la presentación

- ZeptoMail: los 2 registros DNS en Hostinger, verificar el dominio, poner `ZEPTOMAIL_TOKEN` y quitar `RESEND_API_KEY`
  cuando ZeptoMail ya envíe (DEC-066).
- Confirmar con Vinculación el aviso de privacidad y los términos (DEC-076, DEC-093, DEC-094): la UT como responsable,
  la ley estatal y las solicitudes ARCO por su Unidad de Transparencia.
- Antes de usuarios reales, dejar la versión gratuita de Gemini (DEC-094): Google puede usar lo que se le manda para
  mejorar sus productos. Pasar a MiniMax o a Gemini de pago.
- Llevar las imágenes y los PDF a un servicio de archivos («Pendientes» de `tickets.md`).
- Antes de usuarios reales, quitar la siembra de demostración (`docs/siembra-demo.md`).
- Dónde se aloja Joby al final (P-GEN-06).

## Qué hace cada migración

Una base vacía las recibe todas en orden. Las que quitan columnas (`kan45`, `kan42`) o rehacen un enum (`kan35`) solo
importan si la base ya tenía datos: en ese caso se aplican junto con el despliegue, porque la versión anterior de la
app lee lo que quitan.

| Migración | Qué hace |
|---|---|
| `20261103000000_migracion_base` | El esquema completo de cuando se ordenaron las migraciones (KAN-26) |
| `kan52_limite_intentos` | Contadores de intentos de login y de códigos, guardados en la base |
| `kan45_estado_cuenta` | Estado de la cuenta (activa, baja, desactivada); quita `User.activo` |
| `kan34_baja_conserva_historial` y `kan34_indices_autor` | La baja conserva el historial de postulaciones, sin datos personales |
| `kan35_matricula_estatus` | Corrección de matrícula; quita el estatus `INACTIVO` |
| `kan41_telefono_estudiante` | Teléfono opcional del estudiante |
| `kan42_cv_una_sola_vez` | Los CV pasan a la tabla `ArchivoCV`; quita las columnas con el PDF en base64 |
| `kan38_cambio_correo` | Tabla de cambios de correo pendientes de la empresa |
| `kan36_revision_empresa` | Primera aprobación y estado antes de la suspensión de la empresa |
| `kan37_suspension_empresa` | Fecha de suspensión (cierre a los 30 días) |
| `kan39_perfil_publico` | `compartir_cv` del perfil público, apagado |
| `kan47_admins_bitacora` | Fecha de envío de la solicitud, nombre del admin en la bitácora, actor «Sistema» |
| `kan43_resumen_postulaciones` | Desde cuándo cuenta el resumen diario de cada empresa |
| `kan44_consultas_soporte` | Tabla de consultas del Centro de ayuda |
| `lote6_constancia_validada` | Guarda la última constancia fiscal validada, con su fecha y su huella (DEC-092) |
| `lote10_secciones_apagadas` | Las secciones del perfil público vienen apagadas; solo cambia el valor por defecto (DEC-093) |
