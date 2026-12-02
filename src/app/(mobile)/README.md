# App Móvil "Joby Estudiantes"

App nativa (Android / iOS) construida con **Capacitor** envolviendo un
subset de rutas de Next.js en `src/app/(mobile)/`.

URL pública en producción: `https://<deploy>/m/*`.

---

## Arquitectura en una línea

> **Una sola codebase Next.js.** La app web sigue funcionando completa en
> `/`. La app móvil sirve rutas `/m/*` desde el mismo deploy. Misma BD,
> mismo Prisma, misma sesión por cookie JWT.

- **Auth:** cookie `session` (JWT, `jose` HS256). En móvil se refuerza con
  biometría + SecureStorage para sobrevivir al ciclo de vida del WebView.
- **Prisma:** un solo schema. Las tablas nuevas del móvil usan prefijo
  `Device*` o `Mobile*` (ej. `DevicePushToken`) para distinguir su
  propósito.
- **Capacitor:** shell nativo que carga el deploy web vía `server.url`. No
  se usa `next export` (rompería SSR y la cookie de sesión).

---

## Estructura de carpetas

```
src/app/(mobile)/
├── layout.tsx                # gate: solo ESTUDIANTE + efecto biometría
├── login/page.tsx            # login forzado tipo=estudiante
├── recuperar-contrasena/     # wrapper del flow existente
├── comunidad/
│   ├── page.tsx              # muro (MuroClient)
│   ├── carrera/page.tsx      # GrupoCarreraClient
│   └── red/page.tsx          # RedEstudiantilClient
├── chat/
│   ├── page.tsx              # bandeja (BandejaMensajesPageContent)
│   └── [conversacionId]/page.tsx  # hilo + banner monitoreo
├── perfil/page.tsx           # foto + nombre + matrícula + carrera
└── configuracion/page.tsx    # toggles + TyC + privacidad + logout

src/components/mobile/
├── MobileShell.tsx           # layout con navbar inferior
├── MobileBottomNav.tsx
├── MobileHeader.tsx
├── MobileAlertMonitoreo.tsx  # banner legal en chat
├── MobilePublicarFAB.tsx
└── strings.ts                # strings centralizadas para futuro i18n

src/app/api/v1/
├── auth/rehidratar-sesion/   # biometría → restaurar cookie
└── dispositivos/registrar/   # push token FCM

src/actions/
└── dispositivos.ts           # registrar/eliminar token push
```

---

## Cómo agregar una nueva feature

1. Crear la ruta en `src/app/(mobile)/<feature>/page.tsx`.
2. Si necesita UI nueva, crear `src/components/mobile/<Feature>.tsx`.
3. Estilar con prefijo `m-*` dentro del bloque `@layer components` de la app
   en `globals.css` (no usar clases globales que pisen la web; las utilidades
   de Tailwind de cada página pueden ajustarlas).
4. Si necesita action nueva, en `src/actions/<feature>.ts` — **nunca**
   dentro de `(mobile)/`. Las server actions viven en `src/actions/*`.
5. Si necesita endpoint API, en `src/app/api/v1/<feature>/route.ts`
   (versión 1 desde el inicio para permitir migrar contrato sin romper).
6. Si necesita modelo Prisma nuevo, usar prefijo `Mobile*` o `Device*`.
7. Si requiere push notification, integrar en
   `src/actions/chat/mensajes.ts` (envío al destinatario).

---

## Convenciones

### Naming
- **Componentes:** PascalCase, en `src/components/mobile/`.
- **CSS:** prefijo `m-` siempre (`m-shell`, `m-page`, `m-bottom-nav`,
  `m-barra-accion`, etc.) y dentro del bloque `@layer components` de la app
  en `globals.css` (HZ-135).
- **Strings:** centralizadas en `src/components/mobile/strings.ts`.
  No hardcodear texto en JSX.

### Imports prohibidos (regla ESLint)
Desde `(mobile)/**` y `components/mobile/**` **NO** se puede importar:

- `@/components/{vacantes,empresa,admin,perfil}/*`
- `@/actions/{vacantes,perfil/editar,registro*,registroEmpresa*,intentPostulacion,smartwatch*}`
- `@/app/(dashboard)/{vacantes,mis-postulaciones,reloj,perfil/editar,inicio,configuracion,notificaciones}*`
- `@/app/admin/**`, `@/app/empresa/**`, `@/app/page-components/*`

Sí está permitido:

- `@/components/{chat,comunidad,ui,mobile}/*`
- `@/actions/{auth,chat/*,comunidad/*,dispositivos}`
- `@/actions/postulaciones` y `@/components/ModalPostulacion` (DEC-095: la app
  postula, cancela y reactiva con las mismas acciones y el mismo modal que la web)
- `@/lib/*`
- `@/app/(mobile)/**` (rutas hermanas)

### Server Actions
- Reusar las de web. **No duplicar**.
- Si necesitas comportamiento distinto en móvil, crear
  `actions/<feature>-mobile.ts` que wrappea la original.
- `revalidatePath` siempre con path completo (`/m/chat`, no `/chat`).

### i18n (preparación, sin librería)
- Strings centralizadas en `strings.ts` con clave única.
- **No concatenar:** preferir `\`Hola {nombre}\`` con placeholders.
- **No hardcodear fechas:** `new Intl.DateTimeFormat(undefined).format(d)`.
- **No hardcodear números:** `new Intl.NumberFormat(undefined).format(n)`.
- **Usar logical properties:** `ps-*`/`pe-*`/`text-start` en lugar de
  `pl-*`/`pr-*`/`text-left`. Esto permite RTL automático si en el futuro
  se pide.

Cuando se quiera activar i18n real, agregar `next-intl` y mover las
claves de `strings.ts` a `messages/es.json` y `messages/en.json`. Esfuerzo
estimado: 1-2 días porque las páginas son pocas.

---

## Cómo extender a otra app nativa

Si en el futuro se quiere app nativa para empresas o admin:

1. Crear `src/app/(mobile-empresa)/` (o `mobile-admin`) con su layout.
2. El layout hace
   `getUsuarioAutenticado({ rolesPermitidos: ['EMPRESA'] })`.
3. Crear `capacitor.empresa.config.ts` con `appId: 'com.joby.empresa'`,
   `webDir: '.next'`, `server.url` apuntando al mismo deploy.
4. `npx cap add android` con ese config; idem para iOS.

---

## Cómo probar en Android (sin Android Studio)

### Setup único en el celular
1. `Ajustes → Acerca del teléfono` → toca "Número de compilación" 7 veces.
2. `Opciones de desarrollador` → activa **Depuración USB**.
3. Conecta USB y autoriza el RSA fingerprint cuando pregunte.

### Setup único en la PC
1. Descargar command-line tools:
   https://developer.android.com/studio#command-line-tools-only
2. Descomprimir en `C:\Android\cmdline-tools\latest\`.
3. Variables de entorno:
   - `ANDROID_HOME=C:\Android`
   - `PATH+=C:\Android\cmdline-tools\latest\bin;C:\Android\platform-tools`
   - `JAVA_HOME` apuntando a JDK 17
4. Verificar: `adb devices` debe listar el celular.

### Flujo diario (build + install)
```bash
npm run build
npx cap sync android
cd android && .\gradlew assembleDebug && cd ..
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
adb shell am start -n com.joby.estudiantes/.MainActivity
```

### Live reload (sin recompilar APK)
En `capacitor.config.ts`, durante desarrollo:
```ts
server: {
  url: 'http://<IP-de-tu-PC-en-red-local>:3000',
  cleartext: true,
}
```
Con `npm run dev` corriendo en la PC, cada cambio hot-reloadea
instantáneamente en el celular.

### DevTools contra el WebView del celular
En Chrome desktop: `chrome://inspect/#devices` → "Inspect" sobre el
WebView de Joby. Ves console, network, breakpoints.

---

## Cómo probar en iOS

Requiere macOS + Xcode (Apple lo cierra a propósito). Sin Mac no se
puede. Cuando exista, el flujo es análogo:

```bash
npm run build
npx cap sync ios
npx cap open ios   # abre Xcode
```

---

## Debugging

| Problema | Dónde mirar |
|---|---|
| Error en código web | Chrome DevTools contra el WebView (`chrome://inspect`) |
| Crash nativo Android | `adb logcat \| grep -i capacitor` |
| Push no llega | Consola de Firebase Cloud Messaging |
| Cookie perdida | Revisar SecureStorage (debug build tiene inspector) |
| Build falla | `./gradlew assembleDebug --info` para output detallado |

---

## Decisiones de producto que aplican SOLO a móvil

1. **Mensajes NO cifrados.** El admin puede leerlos. Esto está documentado
   en `terminos-y-condiciones` y se muestra banner en cada chat.
2. **El estudiante ve vacantes y se postula desde la app (DEC-095).** La app
   abre en `/m/vacantes`. El catálogo usa la misma visibilidad y los mismos
   filtros que `/vacantes` (`src/lib/vacantes/catalogo.ts`). Postular usa el
   mismo modal y la misma acción que la web (`ModalPostulacion`,
   `postularVacanteAction`): requisitos del perfil (RN-POS-02), la casilla de
   estadía (RN-POS-16) y el tope de 4 MB. `/m/postulaciones` parte de
   `aTarjetaPostulacion`, y su detalle (`/m/postulaciones/[id]`) muestra la
   gracia de 5 minutos para cancelar o reactivar (RN-POS-04). No se escriben
   reglas propias para la app.
3. **El estudiante no puede registrarse desde la app.** El login muestra
   link a `https://<deploy>/registro`.
4. **Solo el rol `ESTUDIANTE` puede usar la app.** Empresas y admin usan
   la web.
5. **Solo chats donde el usuario es parte son visibles.** No se listan
   conversaciones ajenas.
