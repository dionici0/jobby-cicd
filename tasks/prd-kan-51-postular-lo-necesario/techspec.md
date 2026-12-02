# Tech Spec · KAN-51 · Para postular solo se pide lo necesario

## Executive Summary

Una sola lista de requisitos para postular (`REQUISITOS_PARA_POSTULAR`) reemplaza el «100 % o alguna vez
100 %». La usan la acción de postular, la app, la vacante, sus avisos y el regreso a la vacante. La barra de
avance cuenta las experiencias del modelo actual. La casilla de estadía se revisa en el servidor y llega
también desde la app y al editar. El panel deja de llamar a `revalidatePath` mientras se pinta (HZ-102).
Sin cambios en la base.

## System Architecture

### Component Overview

| Módulo | Cambio |
|---|---|
| `src/lib/perfilEstudiante.ts` | `REQUISITOS_PARA_POSTULAR`, `SELECT_REQUISITOS_PARA_POSTULAR`, `faltantesParaPostular`, `perfilListoParaPostular` (sin `perfil_completado_at`), `mensajeFaltaParaPostular`; la barra cuenta `experienciasAcreditadas` |
| `src/actions/postulaciones.ts` | Las dos revisiones usan `faltantesParaPostular`; la de estadía exige `aceptaTramitesEstadia` |
| `src/app/api/v1/postulaciones/route.ts` | Recibe `aceptaTramitesEstadia` en JSON o multipart y lo pasa a la acción |
| `src/components/ModalPostulacion.tsx` | Manda `aceptaTramitesEstadia` |
| `src/app/(dashboard)/mis-postulaciones/PostulacionCard.tsx` | Pasa `tipoContrato` al modal de edición |
| `src/app/perfil-publico-empresa/[id]/page.tsx` | Calcula los faltantes y se los pasa al botón |
| `src/components/PostularButton.tsx`, `src/components/ProfileWarningModal.tsx` | El aviso muestra solo lo que falta |
| `src/components/perfil/AvisoVacantePendiente.tsx`, `src/lib/postulaciones/regresoAVacante.ts` | Usan la misma lista y su `select` |
| `src/lib/syncPerfilEstudiante.ts` | Guardar la fecha mientras se pinta no llama a `revalidatePath`; incluye `experienciasAcreditadas` |
| `src/app/(dashboard)/perfil/page.tsx` | Trae `experienciasAcreditadas` para la barra |
| `src/app/acerca-de/AcercaDeClient.tsx` | Texto del paso «Postulación y Filtro» |

## Implementation Design

### Core Interfaces

```ts
// src/lib/perfilEstudiante.ts
export type EstudianteParaPostular = { estado: string | null; municipio: string | null; bio: string | null; habilidades: string[]; cv_url: string | null };

/** RN-POS-02 (DEC-039): la única lista de lo que pide postular. */
export const REQUISITOS_PARA_POSTULAR: readonly { clave: "ubicacion" | "bio" | "habilidad" | "cv"; etiqueta: string; enFrase: string; cumple: (e: EstudianteParaPostular) => boolean }[];
export const SELECT_REQUISITOS_PARA_POSTULAR: { estado: true; municipio: true; bio: true; habilidades: true; cv_url: true };

export function faltantesParaPostular(e: EstudianteParaPostular): typeof REQUISITOS_PARA_POSTULAR[number][];
export function perfilListoParaPostular(e: EstudianteParaPostular): boolean;
/** «Para postular te falta: biografía y CV.» */
export function mensajeFaltaParaPostular(faltantes: { enFrase: string }[]): string;
```

| Clave | Cumple con | Etiqueta (listas) | En la frase |
|---|---|---|---|
| `ubicacion` | `estado` y `municipio` | Estado y municipio | estado y municipio |
| `bio` | `bio` con texto | Biografía | biografía |
| `habilidad` | al menos una en `habilidades` | Al menos una habilidad | al menos una habilidad |
| `cv` | `cv_url` | CV | CV |

`EstudianteParaProgreso` agrega `experienciasAcreditadas: unknown[]`; la barra suma 10 % con
`experiencias`, `experienciasAcreditadas` o `proyectos`. Con el campo obligatorio, `tsc` señala cada lugar
que arma la barra sin traerlo.

### Casilla de estadía

- Nombre del campo: `aceptaTramitesEstadia`, con el valor `"true"`.
- `postularVacanteAction`, después de leer la vacante: si `esVacanteEstadiaProfesional(vacante)` y el
  campo no es `"true"`, responde «Confirma que completarás los trámites de estadía antes de iniciar con la
  empresa.» (`AVISO_CONFIRMAR_TRAMITES_ESTADIA`, el texto que ya mostraba el modal). Vale para postular y
  para editar.
- `POST /api/v1/postulaciones`: `aceptaTramitesEstadia` booleano en JSON, con mensaje en español si llega otra cosa; en multipart, `"true"` u `"on"`. La acción la vuelve a revisar con la vacante bloqueada. En multipart, el
  campo con `"true"`.

### HZ-102

`marcarPerfilCompletoSiAplica` deja de llamar a `revalidatePath`. Las cinco acciones que lo usan
(`cv.ts`, `cvGenerator.ts`, `perfil/_shared.ts`) ya revalidan justo después con
`revalidateDashboardEstudiante`, y `obtenerEstudianteYSincronizarHito`, que corre al pintar el layout y el
inicio, no necesita revalidar: la página que se está pintando ya usa la fecha. Así no queda una opción que,
mal usada, vuelva a provocar HZ-102 (cambio de la revisión; la primera versión tenía `{ revalidar }`).

## Testing Approach

### Unit Tests

- `src/lib/perfilEstudiante.test.ts`: requisitos y faltantes (cada uno, con espacios en la biografía, todos
  juntos); `perfilListoParaPostular` ignora foto, experiencia y `perfil_completado_at`; el mensaje con uno,
  dos y cuatro faltantes; la barra cuenta `experienciasAcreditadas` (RN-POS-02, HZ-09).
- `src/actions/postulaciones.test.ts`: postula sin foto ni experiencia; sin CV responde «Para postular te
  falta: CV.»; una vacante de estadía sin la casilla no se guarda, con la casilla sí, también al editar
  (RN-POS-02, RN-POS-16).
- `src/app/api/v1/postulaciones/route.test.ts`: la app pasa `aceptaTramitesEstadia` en JSON y multipart
  (RN-POS-16).
- `src/components/ProfileWarningModal.test.tsx`: lista solo lo que falta y no dice «100 %» (RN-POS-02).
- `src/components/ModalPostulacion.test.tsx`: manda la casilla de estadía (RN-POS-16).
- `src/components/perfil/AvisoVacantePendiente.test.tsx`, `src/lib/postulaciones/regresoAVacante.test.ts`:
  usan los requisitos nuevos (RN-CTA-16).
- `src/lib/syncPerfilEstudiante.test.ts` (nuevo): al pintar no llama a `revalidatePath`; desde una acción
  sí (HZ-102).

### Integration Tests

`npm run test:integracion` contra una base temporal, por si alguna prueba con base depende del mínimo
anterior.

### E2E Tests

Revisión manual en `npm run dev` con una base temporal: postular con lo básico y sin foto; borrar el CV;
estadía sin la casilla desde la API; agregar una experiencia en el perfil y ver la barra.

## Development Sequencing

### Build Order

1. `perfilEstudiante.ts` y sus pruebas.
2. Acción de postular, app y modal (requisitos y casilla), con sus pruebas.
3. Vacante, avisos y regreso a la vacante.
4. Barra con `experienciasAcreditadas` y HZ-102.
5. «Acerca de», spec, revisión y prueba en el navegador.

### Technical Dependencies

Ninguna. Sin migración.

## Technical Considerations

### Key Decisions

- **Etiqueta y frase por requisito:** el aviso las enumera y la acción arma la frase; así los textos salen
  de la misma lista.
- **Revisión dentro de la transacción:** se mantiene la segunda revisión con el perfil bloqueado, ahora con
  los requisitos nuevos, para que un CV borrado al mismo tiempo no pase.
- **La fecha de «perfil completado» se queda** para la barra y los avisos del perfil; solo deja de servir
  para postular.

### Known Risks

- Quien ya postulaba porque alguna vez llegó al 100 % y hoy no tiene CV ya no podrá hasta subir otro. Es lo
  que pide DEC-039.
- Contar `experienciasAcreditadas` sube la barra de quien ya tenía experiencias en el perfil; algunos
  llegarán al 100 % y se les guardará la fecha la próxima vez que abran su panel (ya sin el error de
  HZ-102).
- Textos provisionales: el subtítulo y la lista de «Perfil Incompleto» y el texto de «Acerca de».

### Standards Compliance

- `spec.md`: pruebas con el ID de la regla; spec actualizado en el mismo MR.
- `services.md`: la app delega en la misma acción.
- `git.md`: Conventional Commits, sin atribución.

### Relevant and dependent files

Los de la tabla de arriba y sus pruebas.
