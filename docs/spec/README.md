# Spec de Joby — reglas de negocio del MVP

> **Qué es esto:** la fuente de verdad de **cómo debe comportarse Joby**. Si el código y este spec
> no coinciden, uno de los dos está mal y se abre un ticket.
> **Dueño:** el PM del proyecto (aprueba o rechaza reglas).
> **Base del análisis:** código de `develop` en `3b8c1da` (2026-10-20), idéntico a `main`.
> **Estado:** decisiones tomadas (53 de 56 preguntas; P-GEN-04 pospuesta, DEC-076; quedan P-GEN-05, el chat, P-GEN-06, el alojamiento, y P-GEN-07, las acreditaciones), verificación de
> consistencia del 2026-10-21 (DEC-063 a DEC-073) y aclaraciones del 2026-10-23 (DEC-074, DEC-075). Describe el
> comportamiento actual y las reglas aprobadas; lo pendiente queda marcado con ❓. Los 27 tickets del MVP
> están en [`tickets.md`](tickets.md) (DEC-077).
> **Sesiones de decisión:** Cuentas ✅ (2026-10-20, DEC-004 a DEC-014) · Empresa ✅ (2026-10-20,
> DEC-015 a DEC-029, incluido el retiro del sistema de plazas) · Postulación: significado de
> "Seleccionada" (DEC-030) · Vacante ✅ (2026-10-20, DEC-031 a DEC-036) · Postulación ✅ (2026-10-20,
> DEC-030 y DEC-037 a DEC-044) · Administración ✅ (2026-10-21, DEC-045 a DEC-051) · Notificaciones ✅
> (2026-10-21, DEC-052 a DEC-057) · General (2026-10-21, DEC-058 a DEC-062; P-GEN-04 pospuesta el
> 2026-10-28, DEC-076) · Verificación de consistencia (2026-10-21, DEC-063 a DEC-073) · Aclaraciones
> de Cuentas (2026-10-23, DEC-074 y DEC-075) · Tickets del MVP (2026-10-29, DEC-077) · Código de
> verificación (2026-11-04, KAN-52: DEC-078 y DEC-079).

## Por qué existe

El núcleo del MVP (**registrarse → la escuela verifica empresas → la empresa publica → el estudiante
aplica → la empresa decide**) funciona en el camino feliz, pero casi todos los caminos alternos
(empresa suspendida, vacante cerrada, cuenta dada de baja…) dejan al estudiante sin respuesta. Además
se fusionaron muchas features extra directo a `main` sin reglas acordadas. Este spec ordena **qué
debe pasar** antes de seguir escribiendo código.

## Cómo está organizado

| Archivo | Contenido |
|---|---|
| [`00-glosario.md`](00-glosario.md) | Términos del dominio y significado de cada estado |
| [`01-cuentas.md`](01-cuentas.md) | Registro, verificación por correo, login, sesión, recuperación, baja |
| [`02-empresa.md`](02-empresa.md) | Onboarding y verificación de empresas, estados y permisos |
| [`03-vacante.md`](03-vacante.md) | Ciclo de vida de una vacante |
| [`04-postulacion.md`](04-postulacion.md) | Postular, decidir, cierre |
| [`05-administracion.md`](05-administracion.md) | Qué controla la escuela (admin) y qué le falta |
| [`06-notificaciones.md`](06-notificaciones.md) | Avisos en la app, correos y procesos automáticos (cron) |
| [`07-matriz-eventos.md`](07-matriz-eventos.md) | **Qué le pasa al estudiante y a la empresa ante cada evento** |
| [`08-transversal.md`](08-transversal.md) | Zona horaria y estado de las funciones extra (activas, congeladas, por definir) |
| [`preguntas-abiertas.md`](preguntas-abiertas.md) | **Las preguntas de negocio**, con contexto, opciones, recomendación y respuesta (quedan P-GEN-05, el chat, P-GEN-06, el alojamiento, y P-GEN-07, las acreditaciones) |
| [`hallazgos.md`](hallazgos.md) | Bugs, huecos de seguridad e infraestructura verificados, listos para ticket |
| [`tickets.md`](tickets.md) | **Los tickets del MVP**: uno por funcionalidad, cómo escribirlos y cómo repartirlos sin chocar |
| [`decisiones.md`](decisiones.md) | Registro de decisiones tomadas (quién, cuándo, por qué) |

Orden de lectura recomendado: glosario → matriz de eventos → preguntas abiertas → el dominio que
toque resolver.

## Convenciones

### Identificadores

| Prefijo | Qué identifica | Ejemplo |
|---|---|---|
| `RN-<DOM>-NN` | Regla de negocio | `RN-POS-04` |
| `P-<DOM>-NN` | Pregunta abierta (decisión pendiente) | `P-POS-02` |
| `HZ-NN` | Hallazgo (bug, seguridad, infraestructura) | `HZ-01` |
| `DEC-NNN` | Decisión registrada | `DEC-001` |

Dominios: `CTA` cuentas · `EMP` empresa · `VAC` vacante · `POS` postulación · `ADM` administración ·
`NOT` notificaciones · `GEN` transversal.

Los IDs **no se reutilizan**: si una regla se elimina, se marca como `Retirada` y se conserva.

### Estado de cada regla

Cada regla tiene dos estados independientes:

**Decisión** (¿el PM la aprobó?)

| Marca | Significado |
|---|---|
| 🟢 Aprobada | El PM la confirmó; es la regla oficial |
| 🟡 Por ratificar | Así funciona hoy o la propuso el equipo antes; parece razonable pero el PM no la ha confirmado |
| ❓ Abierta | No está definida o el código la decide de forma implícita; enlaza a una `P-…` |
| ⚫ Retirada | Se descartó; se conserva por historial |

**Código** (¿el sistema la cumple?)

| Marca | Significado |
|---|---|
| ✅ Cumple | Implementada y verificada |
| 🟠 Parcial | Implementada a medias o con huecos (enlaza a `HZ-…`) |
| ❌ No cumple | El código hace otra cosa (enlaza a `HZ-…`) |
| ⬜ No existe | No hay implementación |

### Formato de una regla

Ejemplo basado en RN-VAC-06 (`03-vacante.md`); el ID se escribe con el prefijo del dominio:

```md
### RN-<DOM>-NN · "Cerrar vacante" resuelve en el momento a todos los postulantes pendientes y les avisa
Decisión: 🟢 Aprobada (DEC-033, DEC-067) · Código: ❌ No cumple (hay dos cierres; "Concluir selección" depende del cron, HZ-02, HZ-27)
- **Dado** una vacante con postulaciones ENVIADA, VISTA o EN_REVISION
- **Cuando** la empresa presiona "Cerrar vacante" y confirma
- **Entonces** la vacante queda CERRADA y esas postulaciones pasan a RECHAZADA ("No seleccionada") en la
  misma operación, con mensaje y aviso al estudiante
Evidencia: `src/actions/vacantes.ts:398-442`
```

Las preguntas abiertas se marcan siempre con ❓ y un ID `P-…`; su ficha completa vive en
[`preguntas-abiertas.md`](preguntas-abiertas.md).

## Flujo de trabajo (Spec-Driven Development ligero)

```mermaid
flowchart LR
    A[Pregunta abierta P-…] -->|sesión con el PM| B[Regla aprobada RN-…]
    B -->|spec vs código| C[Ticket en Jira KAN]
    C --> D[Rama + MR a develop]
    D -->|test con el ID de la regla| E[Regla: Código ✅]
    H[Hallazgo HZ-…] --> C
```

1. **Decidir.** En cada sesión el PM responde las preguntas de un dominio en
   `preguntas-abiertas.md`. La respuesta se anota en la ficha y en `decisiones.md`, y las reglas
   afectadas pasan a 🟢 Aprobada.
2. **Derivar tickets.** Se compara la regla aprobada con el código. Las diferencias y los hallazgos
   (`HZ-…`) relacionados se agrupan en un ticket por funcionalidad completa, listados en
   [`tickets.md`](tickets.md). Se crean en Jira (proyecto **KAN**) cuando el PM lo pida (DEC-077).
3. **Implementar.** Una rama por ticket, MR a `develop`. Las reglas de código de
   `.claude/docs/rules/` se aplican igual que siempre.
4. **Cerrar.** El MR incluye un test cuyo nombre contiene el ID de la regla y actualiza su estado de
   código en este spec. Buscar `RN-POS-04` en el repo debe llevar a la regla, al código y al test.

**Regla del equipo:** un cambio de comportamiento sin cambio en el spec no se acepta. Para cambiar una
regla, primero se abre un MR al spec y el PM lo aprueba.

### Plantilla de ticket (Jira KAN)

La plantilla, las reglas para trabajar en paralelo y el reparto por sección están en
[`tickets.md`](tickets.md). En resumen (DEC-077): cada ticket encierra una funcionalidad completa y se
escribe en lenguaje sencillo, con qué queremos, por qué, cómo reproducirlo en la pantalla de cada rol,
cómo debe quedar, cómo comprobarlo, dónde está el código, con qué se cruza y los IDs de reglas y
hallazgos. Hecho cuando:

- hay pruebas con el ID de cada regla en su nombre;
- `npm run lint` y `npm run build` no dan errores nuevos;
- el estado de las reglas está actualizado en `docs/spec` en el mismo MR.

No hay fecha límite ni plan obligatorio. Los tickets se crean cuando el PM lo pida.

## Plan por etapas

Referencia, sin fechas (DEC-077). El orden de trabajo está en el reparto de [`tickets.md`](tickets.md).

| Etapa | Objetivo | Contenido | ¿Necesita decisiones? |
|---|---|---|---|
| **0 · Estabilizar** | Que la base funcione y sea segura | Hallazgos `HZ-…` marcados como Etapa 0 en [`hallazgos.md`](hallazgos.md). En `develop`: migraciones (KAN-26), fechas en hora de Chetumal (KAN-27), tarea diaria (KAN-28), claves obligatorias (KAN-31) y registro (KAN-32), desde el 2026-11-03; login y código de verificación (KAN-52), desde el 2026-11-04. Sus pasos en producción van en el ticket 28 | Ya decididas |
| **1 · Reglas del MVP** | Responder las preguntas abiertas, dominio por dominio | [`preguntas-abiertas.md`](preguntas-abiertas.md) | Es la etapa |
| **2 · Congelar extras** | Que las funciones extra no puedan romper el núcleo | Interruptores para reloj, suscripciones y CV con IA (✅ en `develop`, KAN-30, 2026-11-03) y para testimonios, que viene apagado (DEC-085, KAN-39); cortes de acoplamiento (`HZ-…` Etapa 2). Comunidad, chat, experiencias y recomendaciones se definen después (DEC-058) | ✅ DEC-058, DEC-060 |
| **3 · Simplificar el núcleo** | Aplicar las reglas aprobadas de cuentas, empresa, vacante, postulación y avisos | Tickets derivados de `01` a `04`, `06` y `08` | Ya decididas (Etapa 1) |
| **4 · Herramientas de la escuela** | Que el admin pueda administrar estados sin dejar limbos | Tickets derivados de `05` y `07` | Ya decididas (Etapa 1) |
| **5 · Pruebas de punta a punta** | Probar el flujo completo por rol | Casos de QA desde este spec, base de staging | — |

Orden de sesiones de decisión: **Cuentas → Empresa → Vacante → Postulación → Administración →
Notificaciones → General** (todas hechas; la validación con Vinculación, P-GEN-04, se pospuso: DEC-076; quedan P-GEN-05, si el chat entra en la versión final, P-GEN-06, dónde se aloja Joby, y P-GEN-07, cómo funcionan las acreditaciones).

## Documentos anteriores

`LINEA_BASE_UX.md`, `LINEA_BASE_EMPRESA.md` y `ANALISIS_FLUJO_POSTULACION_CHAT_VACANTES.md` (raíz del
repo) son antecedentes. Sus acuerdos D-01…D-09 y "Fase 3" decían "Confirmado por quien solicita la
mejora"; el PM ya los procesó todos: ratificados, modificados, retirados o fuera del núcleo (ver la
tabla de acuerdos heredados en [`decisiones.md`](decisiones.md)).
