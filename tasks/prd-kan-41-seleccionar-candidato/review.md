# Revisión · KAN-41 · Seleccionar a un candidato: sin reservas, sin chat y sin experiencias automáticas

**Rama:** `feat/kan-41-seleccionar-candidato` contra `develop`

**Commits revisados:**
- `56ac227` feat(postulaciones): seleccionar es el final dentro de Joby, sin reservas, chat ni experiencias automáticas
- `0a2d0e8` docs(spec): registra KAN-41 con su PRD y marca RN-POS-08, 09, 11, 13 y 15

El commit `997feab` solo registra el ticket 15 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES. No hubo problemas de severidad alta. De los tres de severidad
media, dos quedaron resueltos con su prueba; el tercero viene de antes y queda como pregunta al PM (HZ-103). Los de
severidad baja se corrigieron.

## Resumen de la revisión

- **Selección y cambio de estado:**
  - el orden de bloqueos (cuenta → Empresa → Vacante → Postulación) se mantiene;
  - la comparación de versión cubre versión, estatus, gracia y vacante sin cerrar;
  - el mensaje se valida antes de la transacción, en la acción y en el servicio;
  - el estado de la empresa se revisa otra vez con el bloqueo puesto;
  - se puede seleccionar a varios, y ya no se crean reservas, perfiles de comunidad ni invitaciones.
- **El contacto no se filtra a nadie más:** no llega a otras empresas, al admin, al propio estudiante,
  `api/v1`, a la copia del perfil ni a ninguna respuesta que vaya al navegador.
- **Sin restos del flujo retirado:** ninguna pantalla ni `api/v1` llama ya a confirmar, declinar,
  `reservasVencidas` o `numPosiciones`.
- **La migración** solo agrega una columna opcional, en una transacción, y es segura para
  `prisma migrate deploy`.
- **Pruebas:** las nuevas cubren los 9 puntos de «Cómo comprobarlo».

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | **Una empresa suspendida seguía viendo el contacto del seleccionado,** porque la condición solo miraba si era la empresa dueña. DEC-026: una empresa suspendida no ve expedientes. | `puedeVerContacto` exige empresa aprobada, igual que seleccionar; los demás estados los define el ticket 12. Pruebas con SUSPENDIDA y REQUIERE_CAMBIOS. |
| 2 | Media | **Textos que prometían experiencias automáticas:** «Cuando una empresa acepte tu postulación… aparecerá automáticamente» (estudiante) y «Cuando aceptes a un estudiante…» (empresa). | Cambiados (provisionales): el estudiante registra su estadía y pide la confirmación; la empresa ve las que los estudiantes registraron en ella. |
| 3 | Media | **El CV que genera Joby lleva el correo,** así que la empresa lo ve antes de seleccionar. Viene de antes; no lo empeora el cambio. | Registrado como **HZ-103**, con su pregunta al PM: quitarlo del CV o aceptarlo. RN-POS-15 lo anota como salvedad. |
| 4 | Baja | **Los avisos de «En revisión» y «Rechazar» sin mensaje** no decían de qué vacante eran. | El aviso empieza con «título», empresa:, como el de la selección. Prueba. |
| 5 | Baja | **La baja y la desactivación seguían leyendo `AsignacionPlaza`** para no avisar por una plaza declinada o vencida; la prueba y el spec decían lo contrario. Además había una aserción que siempre se cumplía. | Se quitaron la lectura, la condición y la opción `sinAvisoSeleccion`. Ahora se avisa por cada selección. Pruebas y spec corregidos, y se quitó la aserción. |
| 6 | Baja | **Abrir «Mi Perfil» todavía creaba un perfil de comunidad,** que ya no se usaba. | Se quitó la llamada; la función solo lee. Prueba. |
| 7 | Baja | **Peticiones alteradas:** un `mensajePublico` que no es texto daba error interno, y un `telefono` numérico borraba el guardado. | El mensaje responde «Mensaje inválido.» y el teléfono que no es texto se rechaza. Pruebas. |
| 8 | Baja | **Documentos:** DEC-024 decía «implementación pendiente», la firma de `puedeVerContacto` en la techspec no coincidía, y la fila 16 traía un texto de la 15. | Corregidos. |

## Verificación

- `npx vitest run`: 2281 pruebas en verde.
- `npm run test:integracion` contra una base temporal con la migración: 73 en verde.
  - Se quitaron 12 del flujo retirado (cupo, confirmar o declinar, vencimiento de reservas, capacidad al editar).
  - Se agregaron: dos selecciones a la vez, rechazo sin mensaje y experiencias sin crear.
  - Se adaptaron las de cierre y baja.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 456 problemas, dos menos que `develop`.
- `npm run build`: compila.
- `prisma migrate diff`: el esquema y las migraciones coinciden.
- **En Chrome,** con `npm run dev` y una base temporal (antes de los cambios de la revisión, que tienen sus pruebas):
  - la vacante nueva ya no pide plazas;
  - rechazar sin mensaje guarda el texto predeterminado;
  - seleccionar con mensaje no crea reserva ni invitación, y el aviso es el correcto;
  - el expediente de la seleccionada muestra correo y teléfono, y el de la rechazada no;
  - «Mis postulaciones» no tiene reserva;
  - el teléfono se valida y se guarda en el perfil;
  - el modal de postular muestra el aviso.
