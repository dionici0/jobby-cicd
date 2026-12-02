# Revisión · KAN-46 · La escuela ve todas las vacantes y puede retirar una

**Rama:** `feat/kan-46-retirar-vacante` contra `develop`

**Commits revisados:**
- `94caea8` feat(admin): la escuela ve todas las vacantes y puede retirar una
- `f17f21f` docs(spec): registra KAN-46 con su PRD y marca RN-ADM-06 y RN-VAC-12

El commit `00b634f` solo registra el ticket 17 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- No hubo problemas de severidad alta ni huecos de permisos o fugas de datos.
- El de severidad media quedó resuelto, con una prueba contra PostgreSQL que falla sin la corrección.
- De los de severidad baja, todos se corrigieron. Lo que viene de antes quedó registrado como HZ-104.
- Queda una pregunta para el PM.

## Resumen de la revisión

- **Reglas:**
  - se retira lo que no está concluido, igual que «Cerrar vacante»;
  - pasan a «No seleccionada» las Enviada, Vista y En revisión, también las que están en gracia;
  - el evento lo firma la escuela y se muestra como «Aviso de Joby».
- **Lo que ve cada lado:** el estudiante no recibe el motivo. Lo ven el admin y la empresa dueña de la vacante.
  Ningún componente de cliente importa Prisma.
- **Lado de la empresa:** no puede reabrir, extender, editar ni eliminar la vacante retirada, ni forzando la
  petición. Una desactivación posterior de la empresa no toca la vacante retirada.
- **Lo que no cambia:**
  - el trabajo de cierre por lotes no aplica;
  - la cola de correos procesa `VACANTE_RETIRADA` como cualquier otro correo;
  - la bitácora no borra ni anonimiza los registros de vacantes;
  - `/api/v1` no gestiona vacantes ni devuelve el motivo.
- **Tarjeta y catálogo:** «Vacantes Activas», «Visibles en el catálogo» y `/vacantes` usan la misma función.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | **El retiro tomaba la cuenta de la empresa al final.** El aviso a la empresa apunta a su cuenta, así que el retiro tenía la Empresa y esperaba la cuenta. La desactivación y la baja de la empresa toman la cuenta y después la Empresa: interbloqueo. Además, un interbloqueo dentro de un `create` llega como error sin código y no se reintenta (comprobado contra PostgreSQL), así que el admin veía «No se pudo retirar la vacante». | El retiro toma la cuenta de la empresa (`FOR SHARE`) antes que su Empresa, en el mismo orden que la desactivación y la baja. Prueba contra PostgreSQL que reproduce ese orden: falla sin la corrección y pasa con ella. Otra prueba retira y desactiva a la vez. |
| 2 | Baja | **El spec no quedó cerrado en todos lados:** RN-POS-10, HZ-27, la tabla del Dashboard y el resumen de vacantes todavía decían que faltaba KAN-46. | Actualizados. |
| 3 | Baja | **La sección de vacantes de la ficha y el botón «Retirar» no revisaban sus propios permisos.** Hoy no tiene efecto: todos los admins los tienen. | La ficha muestra la sección solo con `admin.vacantes.ver`, y la tabla muestra el botón solo con `admin.vacantes.retirar`. La acción lo revisa de nuevo. |
| 4 | Baja | **El error «ya concluida» decía que todos los candidatos tenían respuesta.** No siempre es cierto: una vacante de una empresa desactivada puede tener candidatos esperando el trabajo de cierre. | Texto neutro: «Esta vacante ya está concluida y no se puede retirar.» (provisional). |
| 5 | Baja | **La lista no se actualizaba tras un error.** Si otro admin o la empresa ya la había cerrado, la fila seguía ofreciendo «Retirar». | También se refresca la lista cuando hay error. |
| 6 | Baja | **`?page=1e400` llegaba como `Infinity` a la consulta.** | Se lee con `parseInt` y solo se aceptan enteros seguros. |
| 7 | Baja | **Huecos en las pruebas:** faltaban una postulación Vista, las ya resueltas que no cambian, las acciones forzadas de la empresa y la carrera con la desactivación. | Agregadas a la suite de integración. |
| 8 | — | **Viene de antes, en el cierre compartido** (también afecta a «Cerrar vacante»): crea las notificaciones de los estudiantes con sus postulaciones ya bloqueadas. Una baja o desactivación simultánea de un candidato puede cruzarse, y el reintento no reconoce el interbloqueo. | Registrado como **HZ-104**, con evidencia. No se corrige aquí. |

**Para el PM:** una vacante retirada sigue viéndose completa por su enlace o su QR (la vacante destacada del perfil
público de la empresa), solo sin «Postular». El PRD lo dejó fuera de alcance. Va en la fila 21 de «Detalles por
definir».

## Verificación

- `npx vitest run`: 2385 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 85 en verde. Seis son de la suite del retiro:
  - el retiro completo, con Enviada, Vista, En revisión, en gracia, Seleccionada, No seleccionada y Cancelada;
  - Pausada, Vencida y cerrada con el botón anterior;
  - la carrera con «Cerrar vacante»;
  - las acciones forzadas de la empresa;
  - el cruce de bloqueos;
  - la carrera con la desactivación.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 450 problemas, igual que `develop`.
- `npm run build`: compila.
- **En Chrome**, con el build de producción y una base temporal:
  - **Panel:** la tarjeta y la lista con «Visibles en el catálogo» coinciden (2), y los filtros por empresa y
    estado funcionan. La vacante concluida no ofrece «Retirar», y «Sí, retirar» no se habilita sin motivo.
  - **Al retirar:** sale «3 candidatos recibieron «No seleccionada»» y la fila dice «Retirada por la escuela»
    con el motivo.
  - **Empresa:** ve en el detalle que la escuela la retiró y por qué, y solo le queda «Código QR».
  - **Estudiante:** ve «No seleccionada» con «Aviso de Joby», y la vacante sale del catálogo.
  - La empresa todavía no tiene campana (KAN-43): su aviso queda guardado y recibe el correo.
