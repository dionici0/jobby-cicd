# 02 · Empresa

Onboarding, verificación por la escuela, estados de la empresa y qué puede hacer en cada uno.

## Resumen

- **Verificado el 2026-10-20** (lectura del código de `develop` @ `8760b4c` por tres revisiones independientes
  y comprobación propia de los puntos clave; no se ejecutó la app).
- Para el servidor solo hay dos casos: **APROBADA** o **no aprobada**. Los otros cinco estados tienen los
  mismos permisos; entre ellos solo cambia lo que hace la acción del admin y si la empresa puede editar.
- Cuando una empresa deja de estar aprobada, sus postulantes quedan sin respuesta (HZ-27), la empresa sigue
  viendo CVs y escribiendo por chat (HZ-28) y su perfil público sigue diciendo "Empresa Verificada" (HZ-46).
- **Decisiones (2026-10-20):** las 11 preguntas del dominio están respondidas (DEC-016 a DEC-023, DEC-026 a
  DEC-028; DEC-015 quedó reemplazada por DEC-028). Se retira además el sistema de plazas (DEC-024, DEC-025).

## 1. Cómo funciona hoy

### 1.1 Onboarding — `src/actions/perfilEmpresa.ts`, `src/app/empresa/perfil-empresa/editar/paso-1..3`
1. Se registra con cualquier correo válido (ver `01-cuentas.md`) y nace en `SIN_ENVIAR`. Solo se capturan
   nombre comercial, contacto y RFC opcional (`src/actions/registroEmpresa.ts:82-92`).
2. Completa el perfil en 3 pasos:
   - **Paso 1:** razón social, RFC, estado, municipio y CSF en PDF. La pantalla no deja guardar sin CSF;
     el servidor no lo exige (`FormPaso1Empresa.tsx:55-63`).
   - **Paso 2:** nombre, apellidos y cargo del contacto, teléfono opcional y casilla "Confirmo que estoy
     autorizado por la empresa…" (`FormPaso2Empresa.tsx:14-32,148-158`).
   - **Paso 3:** descripción, sitio web, LinkedIn, Facebook, logo, banner y hasta 5 fotos.
3. El avance se calcula en `src/lib/perfilEmpresa.ts:49-105`:

| Requisito | Peso | Nota |
|---|---|---|
| Base (cuenta creada) | 5 % | |
| Razón social + RFC | 10 % | |
| Estado y municipio | 10 % | ⚠️ Se cumple solo por los valores por defecto de la base (HZ-51); una empresa nueva arranca en 15 % |
| Contacto autorizado (casilla) | 10 % | Se da por cumplido si está APROBADA |
| Descripción | 25 % | |
| Logo | 15 % | |
| Al menos 1 foto | 15 % | |
| CSF lista | 10 % | VALIDADA, o PENDIENTE con archivo, o empresa APROBADA |

4. El botón **"Enviar Solicitud"** (o "Reenviar Solicitud" en REQUIERE_CAMBIOS) solo aparece al 100 %
   (`src/components/SidebarEmpresa.tsx:168-187`). El servidor exige CSF lista (`perfilEmpresa.ts:489-498`) y
   100 % (`:499-503`). Pasa a `PENDIENTE` sin historial ni aviso a los admins (decidido: correo y campana a todos los admins, DEC-055).
5. **Aprobar exige menos que enviar:** RFC, razón social, estado, municipio, contacto autorizado y CSF
   VALIDADA (`src/actions/adminEmpresas.ts:87-98`). Descripción, logo y fotos no cuentan. La ayuda pública
   ("¿Qué necesito para validar mi empresa?", `PublicHelpCenter.tsx:42-43`) y D-04 coinciden con aprobar,
   no con enviar.

### 1.2 Lo que ve la empresa en su panel (`/empresa/inicio`)

| Estado | Aviso |
|---|---|
| SIN_ENVIAR | "Completa tu Perfil" / "¡Tu perfil está al 100%!" con barra y faltantes |
| PENDIENTE | "Solicitud en Revisión… Revisión en proceso". Desde KAN-36 dice que mientras revisan no puede editar su perfil, y ninguna reactivación la deja aquí |
| REQUIERE_CAMBIOS | "Se requieren correcciones", con barra, faltantes y la línea de tiempo de comunicaciones |
| APROBADA | Modal "¡Cuenta Verificada!" una vez por navegador. Desde KAN-38 edita su perfil público sin volver a revisión; si le falta algo, el aviso enlaza a «Editar perfil» |
| RECHAZADA | "Solicitud Rechazada… comunícate con la administración", con el motivo; sin enlace de contacto |
| SUSPENDIDA | "Cuenta Suspendida Temporalmente — Se han detectado infracciones recientes… Tus vacantes no son visibles", con el motivo |

### 1.3 Verificación por el admin — `src/actions/adminEmpresas.ts`, `RevisionWizardClient.tsx`
> **Desde KAN-36 la matriz es la de RN-EMP-04** (`TRANSICIONES_PERMITIDAS` y `accionesAdminEmpresa` en
> `src/lib/transicionesEmpresa.ts`). La tabla de abajo describe cómo era antes de KAN-36.

Matriz en `src/lib/transicionesEmpresa.ts:9-19`. Todas las acciones bloquean la fila de la empresa y
comparan `updatedAt` (`adminEmpresas.ts:24,36-39`). Los correos de cambio de estado van a la cola
(`OutboxEvento`, `ESTATUS_EMPRESA`) y solo salen si corre el cron (HZ-02); no hay avisos en la app.

| Origen | Destino | Botón | Efectos hoy |
|---|---|---|---|
| `SIN_ENVIAR` / `REQUIERE_CAMBIOS` | `PENDIENTE` | Empresa: "Enviar/Reenviar Solicitud" | Solo cambia el estado |
| `PENDIENTE` | `APROBADA` | "Aprobar" | Correo por cola. ⚠️ Sin historial ni registro de qué admin aprobó (HZ-36) |
| `PENDIENTE` | `REQUIERE_CAMBIOS` | "Prevenir / Regresar" | Historial + correo. Borra la CSF **solo si no estaba revisada** |
| `PENDIENTE` | `RECHAZADA` | "Rechazar" (modal "Rechazo Definitivo") | Historial + correo. Borra la CSF solo si no estaba revisada. No toca vacantes |
| `APROBADA` | `REQUIERE_CAMBIOS` | "Solicitar nuevos cambios" | Historial + correo; invalida la CSF. ⚠️ **No pausa vacantes** (HZ-29) |
| `APROBADA` | `SUSPENDIDA` | "Suspender" (detalle o tabla) | Vacantes `ABIERTA` no concluidas → `PAUSADA`. Postulaciones, reservas, cierres en curso y chat intactos. Historial + correo solo a la empresa |
| `RECHAZADA` / `SUSPENDIDA` | `PENDIENTE` | "Activar de Nuevo" | Historial + correo; borra la CSF y su revisión; no revisa el perfil; no reabre vacantes |

- **Revisión de la CSF** ("Datos coinciden y CSF tiene máximo 3 meses" / "Registrar discrepancia",
  `adminEmpresas.ts:119-161`): borra el PDF y guarda resultado, fecha y revisor. Con discrepancia **no**
  guarda el motivo, no cambia el estado ni avisa a la empresa (HZ-35).
- **Botones que fallan:** en SIN_ENVIAR y REQUIERE_CAMBIOS la pantalla ofrece "Prevenir / Regresar" y
  "Rechazar" y el servidor los rechaza (HZ-34).
- **Una empresa rechazada podía tener vacantes abiertas** si antes estuvo aprobada (APROBADA → correcciones →
  PENDIENTE → RECHAZADA): sus postulantes quedaban sin respuesta. Desde KAN-37 solo se rechaza a una empresa que
  nunca fue aprobada (DEC-084).
- El admin no ve las vacantes, candidatos ni el perfil público de la empresa desde su panel, y la lista no
  tiene pestaña "Sin enviar" (HZ-44).

### 1.4 Qué puede hacer la empresa en cada estado (hoy)

| Acción | SIN_ENVIAR | PENDIENTE | REQUIERE_CAMBIOS | APROBADA | RECHAZADA | SUSPENDIDA |
|---|---|---|---|---|---|---|
| Iniciar sesión y ver su panel | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Editar su perfil | ✅ | ❌ (KAN-36, RN-EMP-13) | ✅ | ✅ solo el perfil público, sin quitar logo, descripción ni la última foto (KAN-38) | ❌ | ❌ |
| Cambiar el correo de la cuenta (con código; KAN-38) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Cambiar el nombre comercial | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ (solo el admin, KAN-38) |
| Crear, reabrir o extender vacantes | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Editar o eliminar vacantes (sin historial; KAN-40) | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Pausar | ✅ ⚠️ | ✅ ⚠️ | ✅ ⚠️ | ✅ | ✅ ⚠️ | ✅ ⚠️ |
| Ver candidatos, expedientes y CVs (KAN-37) | — sin candidatos | ✅ si ya fue aprobada | ✅ si ya fue aprobada | ✅ | — sin candidatos (DEC-084) | ❌ |
| Marcar VISTA / EN_REVISION, rechazar, "Cerrar vacante" (KAN-37) | ❌ | ❌ solo consulta (DEC-029) | ✅ si ya fue aprobada | ✅ | ❌ | ❌ |
| Seleccionar | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Escribir en conversaciones existentes y descargar documentos | ✅ ⚠️ | ✅ ⚠️ | ✅ ⚠️ | ✅ | ✅ ⚠️ | ✅ ⚠️ |
| Enviar invitaciones de chat nuevas | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Publicar en comunidad / acreditar experiencias | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Comentar y dar "me gusta" en comunidad | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ (KAN-37, DEC-026) |
| Perfil público visible, con "Empresa Verificada" (KAN-39) | ❌ vista previa | ❌ vista previa | ❌ vista previa | ✅ | ❌ vista previa | ❌ vista previa |

⚠️ = no debería poder según las decisiones de este dominio (HZ-28, HZ-46, HZ-60; DEC-016, DEC-019, DEC-026,
DEC-027).

Decidido: ver RN-EMP-07 (DEC-019, DEC-026, DEC-029, DEC-064). Las filas de candidatos y comunidad ya siguen
RN-EMP-07 (KAN-37); el resto de la comunidad se define después (DEC-058).

### 1.5 Dónde aparece una empresa y sus vacantes

| Superficie | ¿Filtra empresa aprobada? |
|---|---|
| `/vacantes`, `/inicio`, `/tv`, `/api/vacantes`, cifras de la portada | ✅ Sí (y vacante ABIERTA y vigente) |
| Recomendaciones del estudiante | ✅ Sí, el mismo filtro que el catálogo (`filtroVacanteVisibleParaEstudiantes`; HZ-50) |
| Perfil público y su vacante destacada (`/e/…`, `/v/…`, QR) | ✅ El perfil solo se muestra si la empresa está aprobada y activa; si no, «Esta empresa no está disponible por ahora», y la propia empresa y los admins lo ven como vista previa (RN-EMP-14, KAN-39). La vacante del enlace muestra «Postular» solo si recibe postulaciones y, si no, «Esta vacante ya no recibe postulaciones» (RN-VAC-04, HZ-47) |
| Muro de comunidad (publicaciones, comentarios) | ❌ No |
| Postular | ✅ Sí, en el servidor (`src/lib/vacanteEstatus.ts:23-29`) |

## 2. Reglas

### RN-EMP-01 · Solo una empresa aprobada puede publicar vacantes y decidir candidatos
Decisión: 🟢 Aprobada (DEC-073) · Código: ✅ Cumple (KAN-37)
Excepción decidida: en REQUIERE_CAMBIOS después de haber estado aprobada puede marcar EN_REVISION, rechazar y usar
"Cerrar vacante" (DEC-033), pero no seleccionar (DEC-019); si reenvía su solicitud (PENDIENTE), solo ve (DEC-029).
- **Una sola revisión (KAN-37):** `permisosEmpresa` en `src/lib/empresas/permisosEmpresa.ts`. La usan:
  - las acciones de candidatos (`postulaciones.ts`, `seleccionarCandidato.ts`);
  - «Cerrar vacante» y las demás acciones de vacantes (`vacantes.ts`): crear, reabrir, extender, editar y eliminar
    siguen exigiendo empresa aprobada (KAN-40);
  - el expediente y la dirección del CV (`accesoPostulacion.ts`);
  - las pantallas de candidatos, el expediente y «Mis Vacantes».
- **Pruebas:** `permisosEmpresa.test.ts`, `postulaciones.test.ts`, `vacantes.test.ts`, `seleccionarCandidato.test.ts`
  y `estadosEmpresa.integration.test.ts` (contra PostgreSQL).

### RN-EMP-02 · El registro de empresa acepta correos de cualquier dominio
Decisión: 🟢 Aprobada (DEC-005) · Código: ✅ Cumple (KAN-32)
- El paso 1 y el servidor aceptan cualquier correo válido y lo guardan sin espacios y en minúsculas
  (RN-CTA-02, RN-CTA-07).
- Evidencia: `correoSchema` en `src/lib/registro/esquemas.ts` y `verificarCorreoDisponibleRegistro` en
  `src/actions/registro.ts`.
- Pruebas: `src/actions/registro.test.ts`, `src/actions/registroEmpresa.test.ts` y
  `src/app/registro/page.test.tsx`.

### RN-EMP-03 · Para enviar a revisión y para aprobar se exige el perfil completo
Decisión: 🟢 Aprobada (DEC-028, DEC-070) · Código: ✅ Cumple (KAN-36)
- Datos de verificación: razón social, RFC, estado y municipio **elegidos por la empresa**, contacto
  autorizado y CSF.
- Datos públicos: logo, descripción y al menos una foto. Ya aprobada, no puede quitar el logo, dejar la
  descripción vacía ni borrar su última foto (DEC-017, DEC-070, RN-EMP-11).
- Aprobar exige lo mismo y la CSF validada: `faltantesParaAprobar` (`src/lib/perfilEmpresa.ts`) en
  `aprobarEmpresa`; si falta algo, el servidor dice qué y la ficha deshabilita «Aprobar» con la lista (KAN-36).
- La ubicación ya no tiene valor por defecto: una empresa nueva arranca en 5 % (HZ-51, migración
  `kan36_revision_empresa`). Las empresas que ya existían conservan lo que tenían.
- La ayuda pública (`src/components/PublicHelpCenter.tsx`) enumera todos los requisitos (texto provisional).

### RN-EMP-04 · Las transiciones de estado siguen la matriz acordada
Decisión: 🟢 Aprobada (DEC-016, DEC-019, DEC-020, DEC-022, DEC-023, DEC-026, DEC-028, DEC-047, DEC-063, DEC-084) · Código: ✅ Cumple en las transiciones (KAN-36) y en sus efectos sobre vacantes y candidatos (KAN-37). Desde KAN-47, qué admin hizo cada cambio de estado queda en la bitácora (RN-ADM-07)

| Origen | Destino | Actor | Regla |
|---|---|---|---|
| `SIN_ENVIAR` / `REQUIERE_CAMBIOS` | `PENDIENTE` | Empresa | Perfil completo (RN-EMP-03, DEC-028) |
| `PENDIENTE` | `APROBADA` | Admin | CSF validada y perfil completo (DEC-028); queda registrado quién aprobó |
| `PENDIENTE` | `REQUIERE_CAMBIOS` | Admin, o automático al registrar una discrepancia de CSF | Motivo visible (RN-EMP-18) |
| `PENDIENTE` | `RECHAZADA` | Admin | Motivo; definitivo salvo reapertura (RN-EMP-19). Solo si nunca fue aprobada (DEC-084) |
| `APROBADA` | `REQUIERE_CAMBIOS` | Admin | Pausa vacantes; puede ver, marcar EN_REVISION, rechazar, usar "Cerrar vacante" (DEC-033) y chatear, no seleccionar (RN-EMP-07, RN-EMP-08) |
| `APROBADA` / `REQUIERE_CAMBIOS` | `SUSPENDIDA` | Admin | Congela 30 días (RN-EMP-09). Desde REQUIERE_CAMBIOS, solo si ya había sido aprobada (DEC-047). Se guarda el estado de origen (DEC-063) |
| `SUSPENDIDA` | Estado de origen (`APROBADA` o `REQUIERE_CAMBIOS`) | Admin | Levanta la suspensión; todo continúa (RN-EMP-10, DEC-063) |
| `RECHAZADA` | `REQUIERE_CAMBIOS` | Admin | Reabre; nueva CSF (RN-EMP-10) |

En PENDIENTE la empresa no edita (RN-EMP-13). Ninguna reactivación deja a la empresa en PENDIENTE.
No hay más orígenes para rechazar ni suspender; para sacar a una empresa desde cualquier estado está
Desactivar (DEC-011, DEC-047). A una empresa en revisión que ya fue aprobada no se la rechaza: se la regresa a
correcciones y se la suspende, o se desactiva (DEC-084). La pantalla solo muestra los botones válidos (RN-ADM-03).
- **Cómo quedó (KAN-36):** `TRANSICIONES_PERMITIDAS` tiene estas 11 transiciones y `accionesAdminEmpresa`
  decide las dos que dependen de la historia de la empresa, con `Empresa.primeraAprobacionAt` (ya fue
  aprobada) y `Empresa.estatusAntesDeSuspension` (de dónde viene la suspensión). Lo usan las acciones, la
  ficha y la lista. Pruebas en `transicionesEmpresa.test.ts`, `adminEmpresas.test.ts` y
  `adminEmpresas.integration.test.ts` (contra PostgreSQL).
- **Precisión (PM, 2026-11-19):** «Solicitar nuevos cambios» a una aprobada pide otra CSF solo si el admin
  marca «Pedir también una CSF nueva»; si no, la validada se conserva (si la empresa cambia RFC o razón
  social, se le pide de todos modos). Una CSF subida y sin revisar se borra al suspender; una validada no.

### RN-EMP-05 · Todo rechazo, solicitud de cambios, suspensión o reactivación lleva motivo visible para la empresa
Decisión: 🟢 Aprobada (DEC-073, D-05) · Código: ✅ Cumple (KAN-36)
- El servidor exige el motivo (hasta 1000 caracteres) y el asunto de «Prevenir / Regresar» (hasta 150).
- Cada motivo queda en el historial de la empresa, que lo ve en su panel sin el nombre del admin: en
  correcciones, en la línea de tiempo; rechazada o suspendida, en su aviso; y al volver a aprobada tras una
  suspensión, durante 30 días en «La escuela levantó la suspensión de tu cuenta» (texto provisional).

### RN-EMP-06 · La empresa recibe aviso de cada cambio de estado
Decisión: 🟢 Aprobada (DEC-053: correo al momento y campana en su panel) · Código: ✅ Cumple (KAN-43: aprobar, pedir correcciones, rechazar, suspender y reactivar le dejan un aviso en su campana en la misma operación que el correo; el correo sale de la cola con la tarea diaria hasta KAN-29. La desactivación la avisa por correo desde KAN-45: una cuenta desactivada no entra a ver su campana)

### RN-EMP-07 · Lo que una empresa no aprobada hace con sus candidatos depende de su estado
Decisión: 🟢 Aprobada (correcciones: DEC-019 · pendiente: DEC-029 · suspendida: DEC-026 · rechazada: DEC-023, DEC-084 · "Cerrar vacante": DEC-033 · chat, comunidad y app: DEC-064) · Código: ✅ Cumple (KAN-37), salvo la columna del chat, que sigue en pausa (P-GEN-05)

Solo tiene candidatos si alguna vez estuvo aprobada: crear o reabrir vacantes exige APROBADA
(`vacantes.ts:160`, `:295`) y ningún estado regresa a SIN_ENVIAR (`TRANSICIONES_PERMITIDAS` en `transicionesEmpresa.ts`).

| Estado | Ver candidatos, expedientes y CVs | EN_REVISION | Rechazar | Cerrar vacante (DEC-033) | Seleccionar | Escribir por chat |
|---|---|---|---|---|---|---|
| APROBADA | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| REQUIERE_CAMBIOS (estuvo aprobada) | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| PENDIENTE (reenvió tras correcciones) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| SUSPENDIDA | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ (solo lectura para ambos) |
| RECHAZADA | No tiene candidatos: solo se rechaza a una empresa que nunca fue aprobada (DEC-084) | | | | | |

- **«Vista» (PM, 2026-11-19):** abrir el expediente marca la postulación como «Vista» donde la empresa puede marcar
  «En revisión»: aprobada, y en correcciones si ya fue aprobada. En revisión, abrirlo no cambia nada.
- **SUSPENDIDA:** además, no comenta ni da "me gusta" en comunidad (quitar un «me gusta» sí puede). No abre la
  página de candidatos, el expediente ni el CV, tampoco escribiendo la dirección.
- **El contacto del seleccionado** (RN-POS-15) lo sigue viendo en correcciones y en revisión: ya lo seleccionó y lo
  contacta fuera de Joby. Suspendida, no.
- **Cómo quedó (KAN-37):** `permisosEmpresa` (`src/lib/empresas/permisosEmpresa.ts`) dice qué puede hacer la empresa
  según su estado y `primeraAprobacionAt`. Lo usan las acciones (candidatos, «Cerrar vacante», comentarios y
  reacciones) y las pantallas (candidatos, expediente, modal de decisión, «Mis Vacantes», comunidad). En las
  acciones de candidatos y en «Cerrar vacante» el servidor vuelve a revisar con la empresa bloqueada; comentarios y
  reacciones revisan con la sesión. Tampoco se le anuncia una postulación nueva a una empresa que no puede verla. Las acciones de candidatos son solo web: la app (`/api/v1`) no tiene
  acciones de empresa.
- **Sin haber sido aprobada** (SIN_ENVIAR, PENDIENTE o RECHAZADA sin historial): no tiene candidatos.
- Estas restricciones aplican también al chat y a la comunidad, en la web y en la app (`/api/v1`)
  (DEC-064).
- La columna "Escribir por chat" y las restricciones del chat quedan en pausa hasta P-GEN-05
  (2026-10-28): el chat se define al completar el MVP.

### RN-EMP-08 · Cuando una empresa deja de estar aprobada, sus vacantes dejan de recibir postulaciones y de mostrarse
Decisión: 🟢 Aprobada (correcciones: DEC-019 · suspendida: DEC-026 · web y app: DEC-064) · Código: ✅ Cumple (KAN-37)
- **Dado** una empresa APROBADA con vacantes ABIERTA
- **Cuando** el admin la regresa a REQUIERE_CAMBIOS
- **Entonces** sus vacantes ABIERTA pasan a PAUSADA
- **Cuando** la reaprueban
- **Entonces** sus vacantes siguen PAUSADA y la empresa las reabre a mano
- **Cuando** el admin la suspende (DEC-026)
- **Entonces** sus vacantes ABIERTA pasan a PAUSADA
- Aplica igual en la web y en la app (`/api/v1`) (DEC-064).
- **Cómo quedó (KAN-37):** `pausarVacantesAbiertas` en `src/actions/adminEmpresas.ts`, en la misma transacción de
  «Solicitar nuevos cambios» y de «Suspender», con la empresa y cada vacante bloqueadas. Una vacante pausada sale del
  catálogo, de las recomendaciones y del enlace o QR, que dice «Esta vacante ya no recibe postulaciones» (RN-VAC-04).
  Pruebas en `adminEmpresas.test.ts` y `estadosEmpresa.integration.test.ts`.

### RN-EMP-09 · Cuando una empresa deja de estar aprobada, sus postulantes reciben una respuesta
Decisión: 🟢 Aprobada (DEC-019, DEC-023, DEC-026, DEC-031, DEC-033, DEC-071, DEC-084) · Código: ✅ Cumple (KAN-37; la desactivación, KAN-45)
- **Correcciones (DEC-019):** la empresa puede rechazar a sus candidatos o usar "Cerrar vacante"
  (DEC-033); los demás esperan con aviso neutro hasta que la reaprueben.
- **Vacantes pausadas:** también vencen en su fecha límite y sus pendientes se cierran a los 30 días
  (DEC-031, RN-VAC-07), aunque la empresa esté en correcciones o en revisión (DEC-071).
- **Suspendida (DEC-026):** todos sus candidatos en proceso, de cualquier vacante, quedan congelados con
  aviso neutro. Si la suspensión se levanta antes de 30 días, continúan; si no, pasan a RECHAZADA con
  mensaje neutro y aviso, y sus vacantes se cierran (PM, 2026-11-19). Cada suspensión cuenta su propio plazo de 30 días desde su fecha de inicio,
  que se guarda (DEC-026). Las vacantes que ya cerró con "Cerrar vacante" no tienen pendientes: se
  resolvieron en el momento (DEC-033).
- **Rechazada:** no tiene candidatos, porque solo se rechaza a una empresa que nunca fue aprobada (DEC-084).
- **Desactivada (DEC-011):** sus candidatos en proceso pasan a RECHAZADA con mensaje neutro y aviso (KAN-45). Manda
  sobre la suspensión.
- **Mensaje neutro de la suspensión (PM, 2026-11-19):** el mismo de la desactivación, «Esta vacante se cerró y tu
  postulación ya no continuará. Gracias por tu interés; sigue explorando otras vacantes en Joby.», como «Aviso de
  Joby», con aviso en la campana y correo. Nunca lleva el motivo del admin (texto provisional, fila 12).
- **Cómo quedó (KAN-37):**
  - **Fecha:** `Empresa.suspendidaAt` guarda el inicio al suspender y se borra al levantarla (migración
    `kan37_suspension_empresa`; a las que ya estaban suspendidas se les cuenta desde la migración).
  - **Cierre:** el trabajo `suspensionesVencidas` de la tarea diaria, en la corrida del día 30 de Chetumal (DEC-061),
    cierra cada vacante sin concluir (CERRADA, causa `EMPRESA_SUSPENDIDA`) y en la misma transacción responde a sus
    pendientes, como el retiro por la escuela; lo firma la escuela.
  - **Si se levanta antes,** no se toca nada; si después, las vacantes y postulaciones cerradas siguen cerradas.
  - **Plazos que coinciden:** si también vence el plazo de la fecha límite (RN-VAC-07), se cumple el primero que
    corre.
  - **Recordatorios:** la empresa suspendida no recibe los de candidatos sin respuesta: no puede verlos.
  - **Datos anteriores:** la migración pausa las vacantes que seguían abiertas en empresas no aprobadas (HZ-29).
  - **Pruebas:** `suspensionesVencidas.test.ts` y `estadosEmpresa.integration.test.ts` (el día 29 no, el 30 sí, y
    levantarla antes).

### RN-EMP-10 · Levantar una suspensión regresa al estado de origen; reabrir un rechazo, a correcciones
Decisión: 🟢 Aprobada (DEC-016, DEC-022, DEC-063) · Código: ✅ Cumple (KAN-36)
- **Dado** una empresa SUSPENDIDA
- **Cuando** el admin levanta la suspensión con un motivo
- **Entonces** vuelve al estado desde el que se suspendió (APROBADA o REQUIERE_CAMBIOS, DEC-063) sin
  pedir otra CSF y sus procesos congelados continúan; si venía de REQUIERE_CAMBIOS, termina de corregir
  y reenvía
- **Dado** una empresa RECHAZADA
- **Cuando** el admin la reabre con un motivo
- **Entonces** pasa a REQUIERE_CAMBIOS, ve el motivo en su panel y debe subir una CSF nueva
- En ningún caso se reabren vacantes solas; la empresa las reabre a mano.
- Ninguna reactivación la deja en PENDIENTE, donde no podría subir la nueva CSF (DEC-016).
- La suspendida se reactiva con «Levantar suspensión», en la tarjeta «Sanciones» de la ficha, y la rechazada con
  «Reabrir solicitud», en «Dictaminar» (DEC-091; antes las dos eran «Activar de Nuevo»). Cada diálogo dice a qué
  estado vuelve (KAN-36). Una suspendida sin origen guardado (datos anteriores a KAN-36) vuelve a APROBADA, porque
  antes solo se suspendía desde ahí.
- La suspensión no vence sola. Si se levanta después de los 30 días (RN-EMP-09), la empresa vuelve a
  su estado de origen, pero las vacantes y postulaciones ya cerradas siguen cerradas.

### RN-EMP-11 · Una empresa aprobada puede editar sus datos públicos sin volver a revisión
Decisión: 🟢 Aprobada (DEC-017, DEC-070) · Código: ✅ Cumple (KAN-38)
- **Dado** una empresa APROBADA
- **Cuando** cambia descripción, logo, banner, fotos, sitio web, redes o teléfono
- **Entonces** se guarda sin volver a revisión
- **Y** no puede eliminar el logo, dejar la descripción vacía ni borrar su última foto (solo
  reemplazarlos; para reemplazar la última foto, primero sube la nueva, DEC-070)
- Razón social, RFC, estado, municipio y contacto autorizado no los edita; cambian regresando a
  REQUIERE_CAMBIOS (RN-EMP-08, DEC-019). La ubicación y el contacto también los puede corregir el admin directo
  (RN-EMP-16, DEC-092)
- **Registro de cambios (DEC-092):** desde la primera aprobación, cada cambio de su perfil público queda en su
  historial (en los textos, cómo estaba y cómo quedó; en las imágenes, su huella), en la misma operación que el cambio
  (`src/lib/empresas/cambiosPerfilPublico.ts`). La lista del panel lo avisa 7 días y el editor le dice a la empresa
  que sus cambios quedan registrados.
- **Cómo lo pide (PM, 2026-11-18):** junto a esos datos lee «comunícate con Vinculación de la UT Chetumal» y
  el admin usa «Pedir cambios»; no hay flujo nuevo. El nombre y el cargo del responsable sí cambian junto con
  el correo de la cuenta (RN-EMP-16).
- **Evidencia:** `empresaEditaPerfilPublico` y `exigePerfilPublicoCompleto` en `src/lib/transicionesEmpresa.ts`;
  las acciones del Paso 3, logo, banner, fotos y `guardarTelefonoEmpresa` en `src/actions/perfilEmpresa.ts`.
  Los pasos 1 y 2 de la aprobada son de solo lectura (`DatosSoloLectura.tsx`; el Paso 2 solo guarda el
  teléfono). Pruebas en `perfilEmpresa.test.ts`, `transicionesEmpresa.test.ts`, `editar/layout.test.tsx`,
  `FormPaso3Empresa.test.tsx`, `FormTelefonoEmpresa.test.tsx` y `perfil-empresa/page.test.tsx`.

### RN-EMP-12 · La CSF es privada, se conserva la última validada y su revisión queda en un historial
Decisión: 🟢 Aprobada (DEC-021, DEC-050, DEC-092) · Código: ✅ Cumple (KAN-38; lote 6, DEC-092; el aviso de privacidad tiene un texto provisional que revisa Vinculación, DEC-076)
- Solo los admins la descargan, por `/api/admin/empresas/[id]/constancia-fiscal` (la que espera revisión) o con
  `?version=validada` (la última validada), y queda registrado quién y cuándo en la bitácora (DEC-050, RN-ADM-07).
- **La que coincide se conserva** como la última validada mientras exista la cuenta, también si está desactivada, y se
  reemplaza solo cuando se valida otra (DEC-092). La que espera revisión va aparte. La que no coincide se elimina al
  registrar la revisión. Una CSF subida y nunca enviada se elimina a los 30 días.
- Cada revisión (quién, cuándo, resultado y la huella SHA-256 del PDF) queda en un historial que no se sobrescribe.
- En la ficha se ven sus fechas (subida y validada) y se descarga. No hay aviso de renovación (PM, 2026-11-30):
  pedir otra es manual, con «Solicitar nuevos cambios».
- No se pide renovarla periódicamente ni cambia el estado sola; solo cuando el admin la pide («Solicitar nuevos
  cambios» con «Pedir también una constancia fiscal nueva») o cambian RFC o razón social.
- El aviso de privacidad (`src/app/aviso-de-privacidad/page.tsx`) lo describe con un texto provisional;
  Vinculación lo valida (DEC-076).
- **Evidencia:** el historial vive en la bitácora (`BitacoraAdmin`, acciones `CSF_DESCARGADA`, `CSF_REVISADA` y
  `CSF_BORRADA_SIN_ENVIAR`), como prevé DEC-050; la ficha de la empresa lo muestra en «Historial de la cuenta».
  La ruta de descarga registra antes de entregar el archivo y, si no puede registrar, no lo entrega. El
  borrado a los 30 días (en fechas de Chetumal) es `src/lib/tareaDiaria/constanciasSinEnviar.ts`. Pruebas en
  `route.test.ts`, `adminEmpresas.test.ts`, `constanciasSinEnviar.test.ts`, `historialEmpresa.test.ts` y
  `src/lib/empresas/cambioCorreo.integration.test.ts` (contra PostgreSQL).

### RN-EMP-13 · El admin aprueba exactamente lo que revisó
Decisión: 🟢 Aprobada (DEC-016) · Código: ✅ Cumple (KAN-36: `ESTADOS_EDITABLES_POR_EMPRESA` ya no incluye PENDIENTE, en pantalla ni en el servidor)
- **Precisión (PM, 2026-11-19):** en revisión la empresa tampoco cambia el correo de su cuenta (con él cambian el
  nombre y el cargo del responsable, RN-EMP-16): «Cuenta» le dice que lo pida a Vinculación y el admin lo cambia
  desde la ficha.
- **Migración:** las empresas que quedaron en PENDIENTE sin una CSF que se pueda revisar (por la reactivación o
  la discrepancia anteriores a KAN-36) pasan a REQUIERE_CAMBIOS con «Adjunta una Constancia de Situación Fiscal
  nueva y vuelve a enviar tu solicitud.». Si aun así una empresa en revisión no tiene CSF que revisar, la ficha
  le indica al admin usar «Prevenir / Regresar».
- **Dado** una empresa en PENDIENTE
- **Entonces** no puede editar su perfil ni reemplazar la CSF
- **Si** necesita corregir algo, el admin la regresa a REQUIERE_CAMBIOS

### RN-EMP-14 · El perfil público de una empresa solo se muestra si está aprobada
Decisión: 🟢 Aprobada (DEC-027, DEC-072, DEC-085) · Código: ✅ Cumple (KAN-39)
- **Dado** una empresa que no está APROBADA
- **Cuando** alguien abre su perfil público (directo, por `/e/…`, `/v/…` o QR)
- **Entonces** ve "Esta empresa no está disponible por ahora", salvo la propia empresa y los admins, que
  ven una vista previa
- "Empresa Verificada" y "Validada" solo aparecen si la empresa está aprobada
- La vacante destacada muestra "Postular" solo si está ABIERTA; si no, "Esta vacante ya no recibe
  postulaciones" (también para empresas aprobadas)
- Abrir el perfil no escribe en la base de datos
- **Cómo quedó (KAN-39):**
  - **Visible:** solo si la empresa está APROBADA y su cuenta ACTIVA (`empresaVisible`). Para los demás, la página
    «Esta empresa no está disponible por ahora», sin ningún dato de la empresa, con título «Empresa no disponible» y
    sin vista previa del enlace.
  - **Vista previa:** la propia empresa y los admins con la cuenta activa ven el perfil con un aviso, sin
    «Compartir» ni «Reportar», y sus publicaciones no se reportan ni se comparten. En la pestaña ven el
    nombre de la empresa.
  - **Insignias:** «Empresa Verificada» solo si se muestra; sus publicaciones llevan su estado real, así que
    «Validada» solo sale si está aprobada.
  - **Sin escribir en la base:** el perfil de comunidad de la empresa se crea al aprobarla (`aprobarEmpresa`, y la
    migración `kan39_perfil_publico` para las aprobadas que no lo tenían). Si no lo tiene, no hay «Reportar».
    Desde DEC-097 nadie la sigue: no hay botón ni contador de seguidores.
  - **Estudiantes (HZ-63, provisional):** solo se listan las experiencias confirmadas (la tarjeta dice
    «Confirmada»). La comunidad de Joby (un estudiante o un admin activos, o una empresa aprobada y activa) ve todas las
    compartidas en el muro; los demás, también una empresa recién registrada, solo las de quien activó «Compartir mi
    Perfil».
  - **Testimonios:** apagados con `INTERRUPTOR_TESTIMONIOS` (DEC-085).
  - **`noindex`** en todo el perfil (DEC-072).
  - **Las direcciones no cambian;** recorrerlas solo muestra empresas aprobadas (HZ-49, mitigado).
  - **Provisionales:** «Mientras tanto, puedes explorar las vacantes de otras empresas en Joby.» y «Ver vacantes»
    en la página de no disponible; los avisos de la vista previa («Vista previa: tu perfil todavía no es público.
    Solo tú y la escuela pueden verlo hasta que tu cuenta esté aprobada.» y «Vista previa de la escuela: este perfil
    no es público porque la empresa no está aprobada o su cuenta no está activa.»).

### RN-EMP-15 · Para publicar vacantes la empresa debe tener logo y descripción
Decisión: ⚫ Retirada (DEC-028: ya se exigen para aprobar; DEC-017: no se pueden quitar después) · Código: —

### RN-EMP-16 · El correo de la cuenta lo cambia la empresa con verificación; el nombre comercial, solo el admin
Decisión: 🟢 Aprobada (DEC-018; pantalla del admin: DEC-045) · Código: ✅ Cumple (KAN-38)
- **Cambio planeado:** la empresa escribe su contraseña, recibe un código en el correo nuevo y se avisa
  al correo anterior; la persona nueva declara que está autorizada.
- **Acceso perdido:** el admin cambia el correo tras confirmar con la empresa, desde la ficha de la
  empresa en su panel (DEC-045).
- **Nombre comercial:** solo el admin, desde la misma ficha (DEC-045).
- **Ubicación y contacto (DEC-092):** el admin los corrige directo desde la ficha («Ubicación y contacto»), con un
  motivo y sin pausar las vacantes, cuando la empresa está en revisión, aprobada o suspendida. Si cambia la persona de
  contacto, confirma que lo habló con la empresa por otro medio. La empresa recibe correo y aviso en su campana
  (`src/lib/empresas/correccionDatos.ts`). El RFC y la razón social siguen por «Solicitar nuevos cambios».
- Al cambiar el correo: se cierran las sesiones anteriores y se redirigen o cancelan los correos
  pendientes (`OutboxEvento.destinatarioEmail`) y los enlaces de recuperación (`PasswordResetToken.email`).
- Todo cambio queda en el historial de la empresa.
- **Precisiones (PM, 2026-11-18):**
  - el código funciona igual que el del registro: 6 dígitos, 15 minutos, 5 intentos y la misma espera para
    pedir otro (RN-CTA-04, DEC-078);
  - al confirmar el código, la persona nueva escribe su nombre, apellidos y cargo (ya llenos con los actuales)
    y declara que está autorizada; la empresa sigue aprobada;
  - el admin escribe el correo nuevo, los datos del responsable y un motivo, y marca que confirmó con la
    empresa por otro medio. La contraseña anterior deja de servir y al correo nuevo le llega un enlace para
    crear la suya (el de recuperación: un solo uso, 15 minutos).
- **Precisión (PM, 2026-11-18, revisión de KAN-38):** también cuando la empresa hace el cambio, la contraseña
  anterior deja de servir, se cierran todas las sesiones (también la de quien confirmó) y al correo nuevo le
  llega el enlace para crear la contraseña. Así la persona que se va no conserva el acceso aunque haya sido ella
  quien hizo el cambio.
- **Cómo quedó (KAN-38):**
  - mientras su solicitud está en revisión, la empresa no lo cambia: lo hace el admin (RN-EMP-13, PM 2026-11-19);
  - la empresa lo hace en «Cuenta» (`/empresa/cuenta`); al confirmar, la pantalla lleva a iniciar sesión y se
    entra con la contraseña que se crea con el enlace (`sesionVersion` sube y `password_hash` se reemplaza);
  - los correos pendientes de la cola pasan al correo nuevo y el enlace de recuperación del anterior se borra;
    el aviso al correo anterior va por la cola y no dice el correo nuevo;
  - solo una cuenta activa cambia de correo; del código solo se guarda su huella, un HMAC
    (`CambioCorreoPendiente`), y la tarea diaria borra los cambios sin confirmar a las 48 horas;
  - un correo de la cola que se estaba enviando cuando cambió el correo no sale al anterior: se queda para la
    siguiente corrida, ya con el correo nuevo;
  - el historial vive en la bitácora (`EMPRESA_CORREO_CAMBIADO`, `EMPRESA_NOMBRE_COMERCIAL_CAMBIADO`).
- **Evidencia:** `src/lib/empresas/cambioCorreo.ts`, `src/lib/empresas/nombreComercial.ts`,
  `src/actions/cuentaEmpresa.ts` y `src/actions/adminCuentaEmpresa.ts`; pantallas `CambioCorreoEmpresa.tsx` y
  `CuentaEmpresaAdmin.tsx`. Pruebas en `cambioCorreo.test.ts`, `nombreComercial.test.ts`, las de las acciones y
  componentes, y `cambioCorreo.integration.test.ts` (contra PostgreSQL: el cambio completo, 8 intentos en
  paralelo, el correo tomado mientras tanto, el cambio por el admin y su cruce con una desactivación).

### RN-EMP-17 · El estudiante ve un aviso neutro cuando la empresa no puede avanzar su proceso
Decisión: 🟢 Aprobada (correcciones: DEC-019 · en revisión tras correcciones: DEC-029 · suspendida: DEC-026 · web y app: DEC-064) · Código: ✅ Cumple (KAN-37)
- **Dado** una postulación cuya vacante se pausó porque la empresa está en correcciones
- **Entonces** el estudiante ve: "La empresa está actualizando su información con la UT. Por ahora la
  vacante no recibe postulaciones; tu postulación sigue activa."
- **En revisión tras reenviar sus correcciones (DEC-029):** el estudiante sigue viendo ese mismo aviso.
- **Suspendida:** "La empresa no está disponible por ahora. Si no se resuelve en 30 días, tu postulación
  se cerrará y te avisaremos."
- Nunca se muestra ni se envía al navegador el motivo que escribió el admin (HZ-04).
- Aplica igual en la web y en la app (`/api/v1`) (DEC-064).
- **Cómo quedó (KAN-37):**
  - `avisoEstadoEmpresa` (`src/lib/empresas/permisosEmpresa.ts`) arma el aviso en el servidor para cada postulación
    Enviada, Vista o En revisión.
  - «Mis postulaciones» (`aTarjetaPostulacion`) y `GET /api/v1/postulaciones` mandan solo el texto, en
    `avisoEmpresa`.
  - No va a la campana ni al correo. Si la cuenta de la empresa está desactivada, manda la desactivación y no hay
    aviso.
  - La app lo trae en la lista y en el detalle (`/api/v1/postulaciones/[id]`). La tarjeta tampoco recibe la causa
    del cierre (`motivoResolucion`), que delataría la suspensión.
  - Pruebas en `permisosEmpresa.test.ts`, `misPostulaciones.test.ts`, `PostulacionCard.test.tsx` y las rutas de la
    app.

### RN-EMP-18 · Una discrepancia en la CSF regresa la empresa a correcciones con motivo
Decisión: 🟢 Aprobada (DEC-020) · Código: ✅ Cumple (KAN-36: `revisarConstanciaFiscal` con motivo, en una sola transacción)
- **Dado** una empresa en PENDIENTE con su CSF sin revisar
- **Cuando** el admin registra una discrepancia escribiendo qué no coincide
- **Entonces** la empresa pasa a REQUIERE_CAMBIOS, ve ese motivo en su panel y recibe aviso
- **Y** el motivo queda en el historial de la empresa

### RN-EMP-19 · El rechazo no deja candidatos sin respuesta y la empresa sabe a quién acudir
Decisión: 🟢 Aprobada (DEC-023, DEC-084) · Código: ✅ Cumple (KAN-36 y KAN-37)
- **Solo se rechaza a una empresa que nunca fue aprobada (DEC-084):** así nunca tiene vacantes ni candidatos. A una
  que ya fue aprobada se la regresa a correcciones y se la suspende, o se desactiva. «Rechazar» no aparece para ella
  y el servidor dice qué hacer.
- La empresa rechazada no puede reenviar su solicitud; su panel enlaza al Centro de ayuda (`/centro-de-ayuda`).
- El modal del admin no dice "veredicto final" sin aclarar que la escuela puede reabrirla (KAN-36).
- Pruebas en `transicionesEmpresa.test.ts`, `adminEmpresas.test.ts`, `RevisionWizardClient.test.tsx` y el panel de
  la empresa (`inicio/page.test.tsx`).

## 3. Preguntas abiertas de este dominio

P-EMP-01 a P-EMP-11 en [`preguntas-abiertas.md`](preguntas-abiertas.md#empresa), todas respondidas.

## 4. Hallazgos relacionados

HZ-01, HZ-27, HZ-28, HZ-29, HZ-30, HZ-34, HZ-35, HZ-36, HZ-42, HZ-44, HZ-46 a HZ-55, HZ-58 a HZ-60 en
[`hallazgos.md`](hallazgos.md).
