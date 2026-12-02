# Tech Spec · KAN-41 · Seleccionar a un candidato: sin reservas, sin chat y sin experiencias automáticas

## Executive Summary

**Qué cambia:**
- La selección queda en una transacción corta: bloqueos, ACEPTADA, evento, campana y correo.
- Las plazas, las reservas, el chat, los perfiles de comunidad y las experiencias automáticas dejan de llamarse.
  El código que no es una entrada (los servicios de reservas, el cierre por cupo y la liberación de plazas) se
  queda sin borrar (DEC-001).
- Las acciones públicas para confirmar o declinar una reserva y el trabajo diario que las vencía sí se quitan.
- Una columna nueva, `Estudiante.telefono`, da a la empresa el contacto del seleccionado.

## System Architecture

### Component Overview

| Módulo | Cambio |
|---|---|
| `prisma/schema.prisma` + migración `kan41_telefono_estudiante` | `Estudiante.telefono String?` |
| `src/lib/telefonoContacto.ts` (nuevo, también en el cliente) | `normalizarTelefono`, `esTelefonoValido` (opcional; `+` solo al inicio; dígitos, espacios, guiones, puntos y paréntesis; de 7 a 15 dígitos), mensajes |
| `src/lib/postulaciones/textosDecision.ts` (nuevo) | Textos de la selección (RN-POS-08) y predeterminados (RN-POS-11), títulos y mensajes sin nombres internos, `mensajeObligatorio(estatus)` |
| `src/lib/postulaciones/seleccionarCandidato.ts` | Sin `AsignacionPlaza`, cupo, perfiles de comunidad ni `SolicitudContacto`; textos nuevos; clave de correo `seleccion:<id>:<versión>` |
| `src/actions/postulaciones.ts` | Mensaje obligatorio solo al seleccionar; predeterminados; títulos y mensajes con etiquetas; se quitan `confirmarOfertaPlazaAction` y `declinarOfertaPlazaAction` |
| `src/components/empresa/ModalCambiarEstatusCandidato.tsx` | «(obligatorio)» u «(opcional)», aviso de «fuera de Joby» al seleccionar, estado actual con su etiqueta |
| `src/lib/tareaDiaria/{colas,ejecutarTareaDiaria}.ts` | Se quita el trabajo `reservasVencidas` |
| `src/actions/perfil/cuenta.ts` | La baja ya no libera plazas (`liberarPlazasPorSuspensionEstudiante` y el borrado de asignaciones) |
| `src/actions/vacantes.ts`, `vacanteForm.ts`, `FormularioVacante.tsx`, `vacanteEmpresa.ts` | Sin `numPosiciones` ni el conteo de cupo al editar |
| `DetalleVacanteModal.tsx`, `ModalDetalleVacante.tsx`, `VacantesSearchClient.tsx`, `api/vacantes/[id]` | Sin «N plazas disponibles» ni `numPosiciones` |
| `mis-postulaciones/{page,PostulacionCard}.tsx` | Sin reserva, insignias de plaza ni sus botones |
| `src/actions/experiencias/{confirmacion,acreditaciones}.ts` | Sin creación al leer ni acreditación automática |
| `src/app/perfil/editar/paso-1/*`, `src/actions/perfil/wizard.ts` | Campo «Teléfono de contacto», validado también en el servidor |
| `src/lib/postulaciones/contactoSeleccionado.ts` (nuevo) | `puedeVerContacto` (empresa, ACEPTADA, cuenta activa) |
| `src/app/perfil-estudiante-snapshot/[id]/page.tsx` | Contacto del seleccionado leído de la cuenta viva; sin matrícula junto al sobre; estatus con su etiqueta |
| `src/components/ModalPostulacion.tsx` | Aviso «Si la empresa te selecciona, verá tu correo y tu teléfono» |

### Seleccionar

```
cambiarEstatusPostulacionAction(ACEPTADA): valida mensaje (obligatorio) → seleccionarCandidatoService
  bloquea cuenta → Empresa → Vacante → Postulación
  └─ revisa gracia, transición, versión y vacante sin concluir
     └─ ACEPTADA (CAS) → evento con el mensaje → bandeja → campana → correo en la cola
```

Sin cupo, se puede seleccionar a varios candidatos mientras la vacante no se cierre. «Cerrar vacante» (KAN-50)
responde a los demás.

## Implementation Design

### Core Interfaces

```ts
// src/lib/telefonoContacto.ts
export function normalizarTelefono(texto: unknown): string | null; // "" → null; espacios colapsados
export function esTelefonoValido(texto: string): boolean;          // 7 a 15 dígitos, formato abierto (Belice, México…)

// src/lib/postulaciones/textosDecision.ts
export const AVISO_SELECCION = "La empresa quiere continuar contigo y te contactará para los siguientes pasos.";
export const MENSAJES_PREDETERMINADOS: Partial<Record<EstatusPostulacion, string>>; // EN_REVISION y RECHAZADA
export function mensajeObligatorio(estatus: EstatusPostulacion): boolean;              // todo menos EN_REVISION y RECHAZADA

// src/lib/postulaciones/contactoSeleccionado.ts
export function puedeVerContacto(p: { esEmpresaDuena: boolean; empresaAprobada: boolean; estatus: EstatusPostulacion; estadoCuenta: EstadoCuenta | null | undefined }): boolean;
```

### Decisiones de diseño

- **«Vista» sigue pidiendo mensaje** si alguien la manda por `cambiarEstatusPostulacionAction`; RN-POS-11 solo
  habla de las tres decisiones. La empresa marca «Vista» al abrir el expediente, sin mensaje.
- **El evento guarda el texto predeterminado** cuando la empresa no escribe, así el estudiante lo ve en su
  postulación. KAN-42 los distinguirá.
- **El contacto se lee de la cuenta viva**, solo para la empresa dueña y solo si la postulación está ACEPTADA y la
  cuenta ACTIVA. No va en la copia.

## Testing Approach

### Unit Tests

- `telefonoContacto.test.ts`: México, Belice (+501), con espacios, guiones o paréntesis; vacío igual a `null`;
  menos de 7 o más de 15 dígitos; `+` en medio; letras.
- `seleccionarCandidato.test.ts`:
  - RN-POS-08: ACEPTADA sin `AsignacionPlaza` y con textos nuevos;
  - RN-POS-13: sin perfiles de comunidad ni `SolicitudContacto`;
  - sin cupo: dos selecciones en la misma vacante;
  - bloqueos, gracia, versión y vacante concluida, como antes.
- `postulaciones.test.ts`:
  - RN-POS-11: mensaje obligatorio solo al seleccionar; predeterminados en revisión y rechazo;
  - nada de nombres internos en campana, correo ni respuesta;
  - sin las acciones de confirmar y declinar.
- `ModalCambiarEstatusCandidato.test.tsx`: obligatorio u opcional según la opción, aviso al seleccionar y estado
  actual con su etiqueta.
- `contactoSeleccionado.test.ts` y página del expediente: el contacto solo se muestra con ACEPTADA y la cuenta
  activa; sin matrícula.
- `wizard`/`FormPaso1`: el teléfono se guarda normalizado, se rechaza uno inválido, y vacío es `null`.
- **Experiencias:** abrir «Acreditaciones» y «Mi Perfil» no crea ni acredita nada.
- **Plazas:**
  - el formulario no tiene el campo;
  - `editarVacanteAction` no cuenta cupo;
  - la tarea diaria no tiene `reservasVencidas`;
  - la baja no libera plazas.

### Integration Tests

En `concurrencia.integration.test.ts`, contra PostgreSQL:

- RN-POS-08 y RN-POS-09: dos selecciones a la vez en la misma vacante, las dos ACEPTADA, sin asignaciones y con
  un correo cada una.
- RN-POS-13: seleccionar no crea perfiles de comunidad ni invitaciones.
- Cerrar la vacante conserva lo seleccionado.

Se quitan las pruebas del flujo retirado:
- cupo y última plaza;
- confirmar contra declinar;
- vencimiento de reservas;
- capacidad al editar.

### E2E Tests

Revisión manual en `npm run dev` con una base temporal:
- crear una vacante sin plazas;
- rechazar sin mensaje;
- seleccionar a dos candidatos;
- el expediente con correo y teléfono;
- «Mis postulaciones» sin reserva;
- el teléfono en el perfil;
- el aviso en el modal de postular.

## Technical Considerations

### Key Decisions

- **Las acciones de confirmar y declinar se quitan:** son entradas públicas de un flujo que ya no existe. Los
  servicios (`responderOfertaPlaza.ts`, `expirarReservas.ts`) y sus pruebas se quedan, sin llamarse (DEC-001).
- **El trabajo diario `reservasVencidas` se quita:** no quedan reservas que vencer.

### Known Risks

- La migración agrega una columna opcional; no toca datos. El PM la aplica en producción con
  `npx prisma migrate deploy` (KAN-53).
- Una reserva creada antes de este cambio ya no se puede responder ni vence. No hay usuarios en producción.

### Standards Compliance

- `services.md`: escrituras en acciones del servidor con su transacción; reglas en `src/lib`.
- `spec.md`: pruebas con el ID de cada regla; spec actualizado en el mismo MR.
- `git.md`: Conventional Commits, sin atribución.
