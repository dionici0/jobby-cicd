# Revisión · KAN-39 · Qué se muestra en público: perfiles de estudiantes y empresas

**Rama:** `feat/kan-39-publico` contra `develop`

**Commits revisados:**
- `0c98dd9` feat(publico): el perfil público de empresas y estudiantes solo muestra lo que se decidió
- `96b6731` docs(spec): registra KAN-39 con su PRD, DEC-085 y marca RN-EMP-14 y RN-GEN-03

El commit `5e47d4a` solo marca el ticket 12 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- No hubo problemas de severidad alta.
- El de severidad media (un texto que prometía de más) se corrigió.
- Los de severidad baja se corrigieron.
- Las preguntas para el PM quedaron en la fila 14 de «Detalles por definir».

## Resumen de la revisión

La revisión confirmó que:

- **el enlace firmado** usa HMAC-SHA256 con un prefijo propio y 132 bits de firma, revisa el largo antes de
  `timingSafeEqual` y rechaza ceros a la izquierda, mayúsculas, ids enormes y el formato anterior; sin
  `ENCRYPTION_KEY`, lanza el error de RN-CTA-15;
- **la ruta del CV público** responde 404 igual en todos los casos sin permiso, no lee el archivo si falta un permiso
  y lleva `no-store`, `noindex` y `nosniff`; el CV del expediente (KAN-42) no cambió;
- **`/p`** no manda al navegador ni la matrícula, ni el correo, ni el teléfono, ni el CV incrustado;
- **una empresa no aprobada o inactiva** no filtra datos, ni en la página ni en `generateMetadata`; abrir el perfil
  no escribe en la base, y el botón Postular y la vacante guardada siguen igual;
- **`updateOpcionesCompartir`** solo acepta sus siete interruptores;
- **el `upsert` de `aprobarEmpresa`** va dentro de la misma transacción;
- **la migración** coincide con el esquema y con el CHECK de `PerfilComunidad`;
- **los tres interruptores anteriores** se comportan igual que antes;
- **no queda ningún uso** de `encryptId` ni `decryptId`.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | **«Compartir mi Perfil» prometía de más.** Decía que nunca muestra los datos de contacto, pero el CV que genera Joby lleva el correo (HZ-103). | La descripción dice «salvo los que vengan en tu CV si decides compartirlo». Al activar «Mi CV en PDF» sale una nota: «Tu CV puede incluir tu correo u otros datos de contacto: quien tenga tu enlace podrá verlos.» (provisional). |
| 2 | Baja | **Spec desactualizado:** la tabla 1.4 de `02-empresa`; la fila de `/p` y la de comunidad en `08`; la evidencia de RN-GEN-01; el estado de DEC-058; HZ-63 sin marcar como provisional. | Corregidos. El título de la fila 14 sigue igual que en Jira; sus notas dicen que HZ-82 salió. |
| 3 | Baja | **`ENCRYPTION_KEY` se seguía describiendo como clave de cifrado AES**, y no se avisaba que cambiarla rompe los enlaces. | `.env.example`, `README.md`, `env.ts` y `01-cuentas.md` dicen que firma el enlace de `/p` y que cambiarla deja sin servir los enlaces y QR ya compartidos. |
| 4 | Baja | **Un comentario de `dataUrlPdf`** decía que `/p` incrusta el CV. | Corregido. |
| 5 | Baja | **El interruptor de testimonios no apagaba todo:** otras tres acciones y el reporte de un testimonio seguían consultando la base. | Con el interruptor apagado, las tres acciones responden sin consultar y el reporte se niega. La moderación de lo ya reportado sigue. |
| 6 | Baja | **La pestaña del admin** decía «Empresa no disponible» en la vista previa. | `generateMetadata` reconoce al admin activo. |
| 7 | Baja | **En la vista previa se podían reportar y compartir las publicaciones.** | `PublicacionCard` recibe `soloLectura` en la vista previa. |
| 8 | Baja | **Huecos en las pruebas:** el admin con la cuenta inactiva; la prueba de integración «una sola vez», que no podía fallar; pruebas sin el ID de la regla. | Hay pruebas del admin inactivo y de «ya tenía perfil de comunidad y no se toca». Los nombres llevan el ID. El `INSERT` de la migración se probó a mano en una base desechable con datos anteriores (no hay prueba automática de migraciones). |
| A | Pregunta | **«Con sesión» incluía a una empresa recién registrada que nadie revisó.** | Ajustado, provisional: la comunidad de Joby es un estudiante o un admin activos, o una empresa aprobada y activa. Los demás ven lo mismo que un visitante sin sesión. Queda como pregunta para el PM. |
| B | Pregunta | **Con HZ-107, `/p` nombra a la empresa de Joby también en experiencias sin confirmar o rechazadas.** | Pregunta para el PM. |
| C | Pregunta | **El enlace de `/p` no se puede renovar.** | Pregunta para el PM. |
| D | Pregunta | **Si se encienden los testimonios,** los que no son anónimos muestran nombre y carrera sin sesión. | Quedó en DEC-085 como condición para encenderlos. |
| — | Fuera del alcance | **La etiqueta «Confirmada» estaba fija** en el perfil de la empresa, y se puede publicar en el muro una experiencia sin confirmar. | El perfil de la empresa solo lista experiencias confirmadas. La acción del muro se registra como HZ-108. |
| — | Fuera del alcance | **El interruptor de comunidad de la app** borra la presentación y las propuestas. | Registrado como HZ-109 (ya pasaba antes). |

## Verificación

- `npx vitest run`: 2692 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 109 en verde. Cinco son de este ticket:
  - «Compartir mi CV» y la ruta del CV público;
  - la cuenta desactivada;
  - la lista de campos permitidos;
  - aprobar crea el perfil de comunidad;
  - si ya lo tenía, no lo toca.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 448 problemas, menos que los 450 de `develop`.
- `npm run build`: compila.
- **Migración:** probada en una base desechable con datos anteriores, con la sesión en hora de Chetumal:
  - crea el perfil de comunidad solo a la aprobada que no lo tenía, con fecha en UTC;
  - no toca el que ya existía;
  - `compartir_cv` queda en `false`.
- **En Chrome**, con el build de producción y una base temporal:
  - el estudiante activó «Mi CV en PDF»;
  - su `/p`, sin sesión, no muestra la matrícula, dice «Perfil compartido por el estudiante» y abre el CV por su
    dirección;
  - el `/p` de un estudiante que no compartió dice «Acceso Restringido», y un enlace alterado da 404;
  - la empresa sin aprobar ve su vista previa con el aviso, igual que el admin; sin sesión se ve «Esta empresa no está
    disponible por ahora» y la base no ganó registros;
  - la aprobada, sin sesión, dice «Empresa Verificada» y muestra solo al estudiante con perfil compartido; con la
    sesión de una empresa aprobada o de un estudiante, muestra a los dos; con la de una empresa sin revisar, solo al
    que compartió;
  - Configuración ya no tiene «Visibilidad Pública en Internet»;
  - en el muro, el nombre de quien compartió su perfil lleva a su `/p` y el de quien no, no es un enlace.
