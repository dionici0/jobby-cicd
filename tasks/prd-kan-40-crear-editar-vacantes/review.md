# Revisión · KAN-40 · Crear, editar y eliminar vacantes con sus límites

**Rama:** `feat/kan-40-crear-editar-vacantes` contra `develop`

**Commits revisados:**
- `115eb9f` feat(vacantes): crear, editar y eliminar vacantes respetan sus límites
- `5f1117b` docs(spec): registra KAN-40 con su PRD y marca RN-VAC-01, 08, 09 y 11

El commit `ee5911f` solo registra el ticket 25 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES. No hubo problemas de severidad alta. Los tres de severidad
media quedaron resueltos con su prueba; de los dos de severidad baja, uno se corrigió y el otro quedó cubierto con
la prueba del primero.

## Resumen de la revisión

- **Concurrencia:** postular, cancelar y reactivar bloquean la Empresa antes de la Vacante (`bloquearVacante`,
  `bloquearPostulacion`). Así, el número de postulantes que cuenta editar, con la Empresa bloqueada, no cambia antes
  de guardar.
- **Peticiones alteradas:** con postulantes solo se escriben los campos permitidos, aunque la petición venga
  alterada.
- **Eliminar:** respeta el orden Vacante → Postulación → AsignacionPlaza y mantiene la comparación de versión.
- **Fechas:** una sola función para el calendario, el formulario y el servidor; probado a las 20:00 de Chetumal.
- **Empresa aprobada:** la revisión está en las seis acciones y la pantalla la refleja.
- **`noindex`:** está en `/vacantes` y `/tv`; no en la portada ni en el layout raíz.
- **Regresiones:** no hay en `SelectorEstadoMunicipio`, en otros usos del DTO o de `_count`, ni en mensajes que
  esperan otras pantallas.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | **Reactivar se saltaba las condiciones fijas.** Una postulación cancelada no fija las condiciones, así que la empresa podía cambiarlas durante la gracia del estudiante. Al reactivarla quedaba con su copia antigua frente a la vacante nueva, sin volver a confirmar los trámites de una estadía (RN-POS-16). Antes no pasaba porque el conteo incluía las canceladas. | Reactivar compara las condiciones de la vacante, ya bloqueada, con la copia de la postulación. Si no coinciden, rechaza con «La empresa cambió las condiciones de la vacante después de que cancelaste. Para enviarla de nuevo, vuelve a postularte desde la vacante…» (texto provisional). Volver a postular guarda la copia otra vez y pide los trámites; la vacante ya ofrece ese botón dentro de la gracia (KAN-54). Vale igual en la app, que usa la misma acción. Pruebas unitarias y de integración. |
| 2 | Media | **El formulario seguía validando las condiciones bloqueadas.** Una vacante antigua o del seed, sin estado ni municipio o con un sueldo mínimo mayor que el máximo, no se podía guardar: salía el error bajo campos deshabilitados. | Con postulantes, el formulario valida con `vacanteFormSchemaCondicionesFijas`, que no revisa las condiciones; ya se envían tal como están guardadas, igual que en el servidor. Prueba con una vacante como las del seed. |
| 3 | Media | **La revisión de «Eliminar» en cada carga de `/empresa/vacantes` costaba más de lo necesario:** seis `_count` de Prisma, que cuentan tablas completas, también para empresas no aprobadas. | Las relaciones se revisan con una sola consulta con `EXISTS` por vacante, que usa los índices por vacante y se detiene en la primera fila. Para una empresa no aprobada no se consulta. Correos y notificaciones se siguen revisando solo para las vacantes sin ninguna relación (casi siempre las recién publicadas): `OutboxEvento.enlace` y `Notificacion` no tienen índice para esa búsqueda. Si esas tablas crecen, se puede agregar un índice; eso requiere una migración y el visto bueno del PM. |
| 4 | Baja | **Dos referencias desactualizadas:** `03-vacante.md` decía que el conteo de postulantes no se usaba, y el techspec citaba una prueba que no existe. | Corregidas. El spec también explica lo de reactivar (`03-vacante.md` §1.6, RN-POS-03). |
| 5 | Baja | **La prueba de la app solo comprobaba el reenvío del rechazo,** y no había prueba de reactivar contra una vacante cambiada. | La prueba de integración del punto 1 lo cubre: cancelar, cambiar el sueldo, intentar reactivar (rechazado), volver a postular con la copia nueva, y las condiciones vuelven a quedar fijas. |

## Verificación

- `npx vitest run`: 2241 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 83 en verde. Seis son nuevas:
  - condiciones fijas y edición completa tras cancelar;
  - postular mientras la empresa cambia el sueldo;
  - empresa no aprobada;
  - vacante adjunta al muro;
  - postular a vacantes que no reciben;
  - reactivar con condiciones cambiadas.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 458 problemas, los mismos que en `develop`.
- `npm run build`: compila.
- En Chrome, con `npm run dev` y una base temporal, como empresa aprobada:
  - el formulario con un postulante muestra el aviso y las condiciones bloqueadas;
  - acortar la fecha a mañana se guarda sin tocar las condiciones;
  - una vacante con horario antiguo se edita;
  - «Extender» va de mañana al día 90 y lo dice;
  - «Eliminar» solo aparece en la vacante sin historial (también con la consulta nueva).
- En Chrome, como empresa suspendida: no ve el lápiz, «Extender», «Reactivar» ni «Eliminar». La vacante vencida ya no la invita a extenderla (se corrigió durante la prueba).
- `noindex` presente en el HTML de `/vacantes` y `/tv`, y ausente en el de la portada.
