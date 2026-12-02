# 🎓 JobBy - Bolsa de Trabajo UT Chetumal

Plataforma de vinculación estudiantil y profesional para la Universidad Tecnológica de Chetumal. Construida con un stack moderno enfocado en rendimiento y escalabilidad.

## 🛠 Tecnologías Utilizadas
* **Framework:** Next.js 15 (App Router)
* **Lenguaje:** TypeScript / Node.js (v24+)
* **Base de Datos:** PostgreSQL
* **ORM:** Prisma 6
* **Estilos:** Tailwind CSS 4
* **Componentes UI:** shadcn/ui + lucide-react

---

## 🚀 Guía de Instalación Rápida para Desarrolladores

Para levantar el proyecto en tu máquina local, sigue estos pasos en orden:

### 1. Requisitos Previos
Asegúrate de tener instalado en tu computadora:
* [Node.js](https://nodejs.org/) (Versión 20 o superior. Recomendado v24+).
* [PostgreSQL](https://www.postgresql.org/) (Debe estar corriendo en tu máquina local o tener una URL en la nube).
* Git.

### 2. Clonar el repositorio e instalar dependencias
```bash
git clone <URL_DEL_REPOSITORIO>
cd bolsa-trabajo
npm install
```

*(Nota: Al ejecutar `npm install`, todas las librerías como shadcn, Prisma y Tailwind se instalarán automáticamente. No es necesario configurarlas de cero).*

### 3. Configurar Variables de Entorno
Copia `.env.example` como `.env` en la raíz del proyecto (al mismo nivel que el `package.json`) y llena
los valores. Cada variable trae un comentario que dice para qué sirve. Nunca subas tu `.env` al repositorio.

```bash
cp .env.example .env
```

**Claves secretas obligatorias.** Sin cualquiera de estas tres, `npm run dev`, `npm run build` y
`npm run start` se detienen con un error que dice cuál falta. No hay valores de respaldo en el código
(RN-CTA-15). En Vercel deben existir en Production y en Preview.

| Variable | Para qué sirve | Cómo generarla |
|---|---|---|
| `SESSION_SECRET` | Firma la cookie de sesión | `openssl rand -hex 32` |
| `ENCRYPTION_KEY` | Firma el enlace del perfil público del estudiante (`/p`). **Exactamente 32 caracteres.** Cambiarla deja sin servir todos los enlaces y QR de perfiles ya compartidos | `openssl rand -hex 16` |
| `POSTULAR_INTENT_SECRET` | Firma la vacante a la que alguien quería postularse. Distinta de `SESSION_SECRET` | `openssl rand -hex 32` |

**Las demás variables de la app:**

| Variable | Para qué sirve |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL, por ejemplo `postgresql://USUARIO:CONTRASEÑA@localhost:5432/jobby_db?schema=public` |
| `NEXT_PUBLIC_APP_URL` | URL base de los enlaces absolutos (correos, QR, perfiles públicos); en local `http://localhost:3000` |
| `ZEPTOMAIL_TOKEN` | Clave del Agent de ZeptoMail para enviar los correos. Sin ella compila y arranca: en local los correos directos se muestran en la terminal (ahí se ve el código de verificación), en producción no sale ninguno, y los de la cola esperan hasta que haya clave |
| `ZEPTOMAIL_API_URL` | Opcional. Dirección del API de ZeptoMail si no es `https://cpaas.zoho.com/v1.1/email` |
| `RESEND_API_KEY` | Respaldo temporal mientras Zoho no deje verificar el dominio: si no hay `ZEPTOMAIL_TOKEN`, los correos salen por Resend (100 al día en su plan gratis). Con las dos claves gana ZeptoMail |
| `CORREO_REMITENTE` | Opcional. Remitente verificado en ZeptoMail; por defecto `no-reply@jobychetumal.online` |
| `MINIMAX_API_KEY` | CV con IA. Si está vacía, el código manda `GEMINI_API_KEY` en su lugar. Cada estudiante tiene 3 análisis de CV al mes y 4 mensajes al asistente al día (RN-GEN-02) |
| `MINIMAX_API_URL` | Opcional. Dirección del API de MiniMax si no es `https://api.minimax.io/v1/chat/completions` (para probar con uno falso) |
| `CRON_SECRET` | Token que exigen las rutas `/api/cron/*` |

**Variables de los scripts de datos** (no las usa la app):

| Variable | Para qué sirve |
|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | `src/scripts/seed-admin.ts` exige las dos para crear el primer superadmin. `npx prisma db seed` usa `ADMIN_PASSWORD` para `admin@utchetumal.edu.mx` |
| `SEED_EMPRESAS_PASSWORD` | Contraseña de las empresas de prueba de `npx prisma db seed` |
| `SEED_STRESS_PASSWORD` | Opcional; cuentas de `npm run seed:stress` (solo bases locales) |
| `JOBY_TEST_DATABASE_URL` | Opcional; base local exclusiva para las pruebas de integración |

#### Interruptores de funciones extra (opcionales)
Apagan una función completa sin cambiar código (RN-GEN-01, RN-GEN-02 en `docs/spec/08-transversal.md`).
Vienen **encendidos**, salvo los testimonios, el chat, la comunidad y las acreditaciones: si la variable no existe,
está vacía o tiene otro valor, la función se comporta como siempre. Solo la apagan `false`, `0`, `off`, `no` o
`apagado` (sin distinguir mayúsculas). Los testimonios (DEC-085), el chat, la comunidad (PM 2026-11-24) y las
acreditaciones (DEC-090) vienen **apagados** aunque la variable no exista; se encienden con cualquier otro valor, por
ejemplo `true`. Apagada, una función tampoco aparece en el aviso de privacidad, los términos ni la app (DEC-090).
En Vercel, el cambio se aplica en el siguiente despliegue.

| Variable | Apagada |
|---|---|
| `INTERRUPTOR_RELOJ` | Oculta "Reloj Inteligente" en Configuración; `/reloj` responde "no encontrado"; vincular y desvincular se niegan; `/api/smartwatch/code` y `/api/smartwatch/poll` responden 404 |
| `INTERRUPTOR_SUSCRIPCIONES` | Hoy no controla nada: desde KAN-48 el límite de la IA es el de RN-GEN-02, sin planes. Se deja por si vuelven las suscripciones |
| `INTERRUPTOR_CV_IA` | Oculta "Importar datos desde mi CV con IA", "Importar datos desde CV" y "Asistente"; `/api/cv-upload`, `/api/cv-assistant` y `/api/perfil/importar-ia` responden 404. Subir un PDF y el Magic Resume siguen funcionando |
| `INTERRUPTOR_RESUMEN_POSTULACIONES` | La tarea diaria deja de mandar a cada empresa el correo con sus postulaciones nuevas (KAN-43). La campana de la empresa las sigue contando |
| `INTERRUPTOR_TV` | La cartelera pública `/tv` responde "no encontrado" sin consultar la base (DEC-087). No tiene enlace en ningún menú |
| `INTERRUPTOR_CHAT` | Apagado por defecto (P-GEN-05). Oculta «Mensajes», el chat flotante, «Invitar a Conversar» y el aviso de invitación en «Mis postulaciones»; `/mensajes`, `/empresa/mensajes` y `/m/chat` responden "no encontrado"; sus acciones y `/api/chat/*` se niegan, y no salen sus correos. El aviso de privacidad, los términos y la app dejan de mencionarlo (DEC-090). Se enciende con `true` |
| `INTERRUPTOR_COMUNIDAD` | Apagado por defecto (DEC-058). Oculta «Comunidad», «Presumir en Muro», seguir y reportar en los perfiles públicos, la sección de Configuración, sus avisos en la campana y su mención en los textos legales; `/comunidad`, `/empresa/comunidad` y `/m/comunidad` responden "no encontrado" y sus acciones se niegan. La moderación del admin sigue igual. Se enciende con `true` |
| `INTERRUPTOR_TESTIMONIOS` | Apagado por defecto. Oculta la sección de testimonios del perfil público de la empresa y el botón "Evaluar Empresa" del estudiante; el servidor no acepta testimonios nuevos. La moderación del admin sigue funcionando. Para evaluar hace falta una estadía acreditada, así que necesita `INTERRUPTOR_ACREDITACIONES` |
| `INTERRUPTOR_ACREDITACIONES` | Apagado por defecto (DEC-090, P-GEN-07). Oculta «Acreditaciones» en el menú de la empresa, «Insignias y Estadías Verificadas», el contador «Insignias» y la etiqueta «Declarada» en `/perfil`, y las experiencias compartidas del perfil público de la empresa; `/empresa/experiencias` responde "no encontrado" y sus acciones se niegan. La trayectoria laboral sigue igual. Se enciende con `true` |

```env
# Ejemplo: congelar el reloj y las suscripciones (DEC-058)
INTERRUPTOR_RELOJ=false
INTERRUPTOR_SUSCRIPCIONES=false
```

Se leen en `src/lib/interruptores.ts`; para agregar otro interruptor basta una línea en
`VARIABLES_INTERRUPTOR` (y, si debe venir apagado, en `APAGADOS_SI_NO_EXISTEN`).

### 4. Configurar la Base de Datos (Prisma)
La estructura de la base se crea **solo con migraciones** (`prisma/migrations/`). No uses `npx prisma db push`:
cambia la base sin dejar migración y desalinea a todo el equipo.

```bash
# 1. Crea las tablas con las migraciones y genera el cliente de Prisma
npx prisma migrate dev

# 2. Llena la base con información de prueba (Usuarios, Empresas, Vacantes)
npx prisma db seed
```

*Si el seed fue exitoso, verás un mensaje verde en la consola.* El seed no trae contraseñas fijas:
necesita `ADMIN_PASSWORD` y `SEED_EMPRESAS_PASSWORD` en tu `.env`, y sin ellas se detiene sin escribir nada.

Para crear el primer superadmin en una base sin datos de prueba (por ejemplo, producción), usa
`npx tsx --env-file=.env src/scripts/seed-admin.ts` con `ADMIN_EMAIL` y `ADMIN_PASSWORD` definidas.
La contraseña nunca se muestra en pantalla. Los demás admins los crea ese superadmin desde «Personal y Config»: a cada uno le llega
un enlace para crear su contraseña, que vence en 24 horas (KAN-47).

Si tu base local se creó antes con `db push` o no coincide con las migraciones, `migrate dev` te pedirá
reiniciarla. Para hacerlo directo (borra los datos de tu base local y vuelve a llenarla):

```bash
npx prisma migrate reset
```

### 5. Iniciar el Servidor de Desarrollo
```bash
npm run dev
```

---

## ⏰ Tarea diaria (`/api/cron/diaria`)
Una sola ruta hace, una vez al día, lo que ninguna persona dispara (regla RN-NOT-09 en `docs/spec/06-notificaciones.md`).

* **Programación:** `vercel.json` registra un Vercel Cron con `0 6 * * *`: 06:00 UTC, que es la 1:00 de Chetumal (`America/Cancun`, UTC−5 todo el año). En el plan Hobby, Vercel la corre una vez dentro de esa hora. Después de desplegar aparece en Vercel → Settings → Cron Jobs.
* **Protección:** responde 401 si no recibe `Authorization: Bearer <CRON_SECRET>`. Vercel envía ese encabezado solo si `CRON_SECRET` está configurada en el proyecto. Si Joby cambia de servidor, basta con que otro programador llame a la misma ruta con ese encabezado.
* **Trabajos, en orden** (`src/lib/tareaDiaria/ejecutarTareaDiaria.ts`):
  1. `registrosSinVerificar`: borra los registros de estudiante o empresa sin verificar 7 días después del último código.
  2. `cuentasProgramadas`: borra las cuentas cuya baja programada ya llegó.
  3. `vacantesVencidas`: marca VENCIDA cada vacante abierta o pausada cuya fecha límite ya pasó.
  4. `cierresPorLotes`: termina los cierres de "Concluir selección" y de cupo cubierto.
  5. `reservasVencidas`: vence las reservas de plaza sin respuesta (se retira con KAN-41).
  6. `recordatoriosSinRespuesta`: a los 15 y 27 días de la fecha límite, avisa por correo a la empresa de sus candidatos sin respuesta.
  7. `cierresSinRespuesta`: a los 30 días, pasa esas postulaciones a "No seleccionada", con aviso y correo al estudiante.
  8. `correos`: envía y reintenta la cola `OutboxEvento` con `sendEmail`, incluido lo que encolaron los trabajos anteriores.
* **Garantías:** cada trabajo procesa todo lo pendiente por lotes. Si un elemento falla, se anota en los logs y los demás siguen. Si un trabajo falla, los demás corren igual. Correrla dos veces no duplica nada. Los plazos se cuentan en fechas de Chetumal (`src/lib/fechasChetumal.ts`).
* **Tiempo:** la corrida dura como máximo unos 50 s, y los últimos 10 s se reservan para los correos. Si no termina, la respuesta trae `"completa": false`, los logs lo dicen y la siguiente corrida sigue con lo pendiente.
* **Respuesta:** JSON con `ok`, `completa`, `fecha` y, por trabajo, `procesados`, `fallidos`, `omitidos` e `incompleto`. Responde 500 si algo falló. El mismo resumen queda en los logs con el prefijo `[tarea-diaria]`.
* **Correrla a mano** (escribe en la base y envía correos; úsala solo con datos de prueba):
  ```bash
  curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/diaria
  ```
  Necesita `CRON_SECRET`. Sin `ZEPTOMAIL_TOKEN` ni `RESEND_API_KEY`, en local los correos se muestran en la terminal en lugar de enviarse.
* **Agregar un trabajo:** súmalo a la lista `TRABAJOS` de `ejecutarTareaDiaria.ts`, con `recorrerPorLotes` (`src/lib/tareaDiaria/lotes.ts`) y una prueba con el ID de su regla.

---

## 📂 Estructura del Proyecto
* `/src/app` - Páginas y rutas principales de Next.js (`/login`, `/registro`).
* `/src/actions` - Server Actions (Lógica de backend, ej: `auth.ts`).
* `/src/components/ui` - Componentes reutilizables de shadcn (Botones, Inputs). ¡No los modifiques a menos que quieras cambiar el diseño global!
* `/src/lib` - Utilidades y configuración (ej. `prisma.ts`).
* `/prisma` - Esquema de la base de datos (`schema.prisma`) y script de datos iniciales (`seed.ts`).

---

## 💡 Notas Importantes para el Equipo
* **Cambiar la estructura de la base:** edita `prisma/schema.prisma` y corre
  `npx prisma migrate dev --name <cambio>` (por ejemplo, `--name telefono_estudiante`). Eso crea la
  migración en `prisma/migrations/`, la aplica en tu base y regenera el cliente. La migración se sube en
  el mismo MR que el cambio del esquema.
* **Después de un `git pull` con migraciones nuevas:** corre `npx prisma migrate dev` para aplicarlas en
  tu base local.
* **Producción:** las migraciones de producción las aplica el PM, a mano, con
  `npx prisma migrate deploy`; no se corren solas al desplegar. Nadie corre `migrate reset`, `migrate dev`
  ni `db push` contra producción.
* **Migración base (KAN-26):** las migraciones anteriores al 2026-11-03 se reemplazaron por una sola,
  `20261103000000_migracion_base`, que crea toda la base desde cero. Las anteriores quedan en el
  historial de git.












