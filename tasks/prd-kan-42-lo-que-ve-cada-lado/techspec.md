# Tech Spec · KAN-42 · Lo que ve cada lado de una postulación

## Executive Summary

**Qué cambia:**
- El CV vive en una tabla `ArchivoCV`, una vez por estudiante y contenido (sha256). El perfil y las postulaciones
  lo referencian; las columnas de base64 desaparecen.
- Dos direcciones sirven el PDF revisando permisos. La regla del expediente queda en un solo módulo que usan la
  página y la dirección.
- Las listas («Mis postulaciones», «Candidatos») arman en el servidor un objeto con solo lo que muestran.
- El historial guarda quién escribió cada mensaje (`autorMensaje`) y la tarjeta elige el mensaje con su etiqueta.

## System Architecture

### Component Overview

| Módulo | Cambio |
|---|---|
| `prisma/schema.prisma` + migración `kan42_cv_una_sola_vez` | `ArchivoCV`, `AutorMensaje`, `cvArchivoId` en `Estudiante` y `Postulacion`, `PostulacionEvento.autorMensaje`; mueve los datos y quita `cv_url` y `cv_url_snapshot` |
| `src/lib/cv/archivoCV.ts` (nuevo) | `guardarArchivoCV`, `borrarCVSiNadieLoUsa`, `cambiarCVDelPerfil`, `dataUrlPdf`, `respuestaPdf`, URLs |
| `src/lib/postulaciones/accesoPostulacion.ts` (nuevo) | `lectorDePostulacion`, `filtroLectorPostulacion`, `lectorPuedeVer` (regla del expediente) |
| `src/app/api/cv/postulacion/[id]/route.ts`, `src/app/api/cv/perfil/route.ts` (nuevos) | Sirven el PDF o 404 |
| `src/lib/postulaciones/misPostulaciones.ts` (nuevo) | `filtroPestana`, `SELECT_TARJETA`, `aTarjetaPostulacion` |
| `src/lib/postulaciones/mensajeTarjeta.ts` (nuevo) | `mensajeParaTarjeta`, etiquetas |
| `src/actions/cv.ts`, `src/actions/cvGenerator.ts` | Guardan con `cambiarCVDelPerfil`; `saveMagicCVAction` valida con `validarPdfSeguro` antes de escribir |
| `src/actions/postulaciones.ts` | Postular guarda o reutiliza el archivo, bloquea al estudiante y borra el que deja sin uso; cada evento con `autorMensaje` |
| `seleccionarCandidato.ts`, `cierreVacante.ts`, `candidatosSinRespuesta.ts` | `autorMensaje` (EMPRESA o JOBY) |
| `mis-postulaciones/{page,PostulacionCard}.tsx`, `ModalDetalleSnapshot.tsx` | Consulta por pestaña, objeto de tarjeta, etiqueta del mensaje, CV por dirección |
| `candidatos/[vacanteHashId]/page.tsx`, `TablaCandidatosClient.tsx` | Resumen de la copia en el servidor, sin PDF |
| `perfil-estudiante-snapshot/[id]/page.tsx` | Usa `accesoPostulacion` y la dirección del CV |
| `GestionCV`, `perfil/page.tsx`, `paso-3`, `perfilEstudiante.ts`, `perfil-publico-empresa`, `p/[id]`, `api/v1/cv` | Leen `cvArchivoId` o el archivo |
| `tareaDiaria/cuentasProgramadas.ts` | La limpieza quita la referencia; el archivo se borra en cascada con el estudiante |
| `contactoSeleccionado.ts` | Aviso del modal de postular (HZ-103) |

### Ver el CV de una postulación

```
GET /api/cv/postulacion/<hash>
  sesión verificada → lector (admin, empresa dueña o estudiante; si no, 404)
  └─ postulación con filtro del lector (propiedad y gracia en la consulta)
     └─ empresa: candidatura visible (D01, D04, RN-CTA-12) y estudiante visible (RN-GEN-05)
        └─ PDF (private, no-store, nosniff) o 404
```

## Implementation Design

### Core Interfaces

```ts
// src/lib/cv/archivoCV.ts
export const MAX_BYTES_CV = 5 * 1024 * 1024;
export async function guardarArchivoCV(tx: Prisma.TransactionClient, estudianteId: number, contenido: Buffer): Promise<number>;
export async function borrarCVSiNadieLoUsa(tx: Prisma.TransactionClient, archivoId: number | null): Promise<void>;
export async function cambiarCVDelPerfil(usuarioId: number, contenido: Buffer | null): Promise<{ estudianteId: number }>;
export function urlCVPostulacion(postulacionId: number): string;   // "/api/cv/postulacion/<hash>"
export const URL_CV_PERFIL = "/api/cv/perfil";

// src/lib/postulaciones/accesoPostulacion.ts
export type LectorPostulacion =
    | { rol: "ADMIN" }
    | { rol: "EMPRESA"; empresaId: number }
    | { rol: "ESTUDIANTE"; estudianteId: number };
export function lectorDePostulacion(usuario: UsuarioAutenticado): LectorPostulacion | null;
export function filtroLectorPostulacion(lector: LectorPostulacion, ahora: Date): Prisma.PostulacionWhereInput;
export function lectorPuedeVer(lector: LectorPostulacion, postulacion: PostulacionParaAcceso, ahora?: Date): boolean;

// src/lib/postulaciones/mensajeTarjeta.ts
export const ETIQUETA_MENSAJE_EMPRESA = "Mensaje de la empresa";
export const ETIQUETA_AVISO_JOBY = "Aviso de Joby";
export function mensajeParaTarjeta(evento: { mensajePublico: string | null; autorMensaje: AutorMensaje | null } | null): { texto: string; etiqueta: string; deJoby: boolean } | null;
```

### Modelo de datos

```prisma
enum AutorMensaje { EMPRESA JOBY ESTUDIANTE }

model ArchivoCV {
  id           Int      @id @default(autoincrement())
  estudianteId Int
  hash         String   @db.Char(64) // sha256 del contenido
  contenido    Bytes
  tamano       Int
  createdAt    DateTime @default(now())
  estudiante    Estudiante    @relation("ArchivosCV", fields: [estudianteId], references: [id], onDelete: Cascade)
  perfil        Estudiante?   @relation("CVPerfil")
  postulaciones Postulacion[]
  @@unique([estudianteId, hash])
}
// Estudiante: cvArchivoId Int? @unique (SetNull) · Postulacion: cvArchivoId Int? (SetNull, índice)
// PostulacionEvento: autorMensaje AutorMensaje? — quién escribió mensajePublico
```

**Migración:**
1. Crea el enum, la tabla y las columnas.
2. Mueve los data URL de `Estudiante.cv_url` y `Postulacion.cv_url_snapshot` a `ArchivoCV`, uno por estudiante y
   hash (`decode` + `sha256`), y llena las referencias.
3. Llena `autorMensaje` de los eventos con mensaje:
   - `ESTUDIANTE` si lo hizo el estudiante;
   - `JOBY` si lo hizo un admin, si es «Vista», o si el texto es de Joby (predeterminados, cierres, vencimiento);
   - `EMPRESA` en lo demás.
4. Quita las columnas viejas.

Un valor que no sea `data:application/pdf;base64,` (rutas a archivos locales de versiones viejas) no se puede
mover desde SQL y se descarta: no hay usuarios en producción y esos archivos no existen en Vercel.

### Decisiones de diseño

- **El archivo sin uso se borra en la misma transacción** que lo dejó sin uso: al cambiar o borrar el CV del perfil,
  y al editar una postulación con otro CV. Un solo `DELETE … WHERE NOT EXISTS` revisa el perfil y las postulaciones.
- **Bloqueos.** Cambiar el CV del perfil y postular bloquean la fila del estudiante con `FOR UPDATE`, justo
  después de su cuenta (cuenta → Estudiante → Empresa → Vacante). Así sus escrituras se esperan entre sí y ninguna
  borra el archivo que otra está por referenciar (la revisión encontró que `FOR SHARE` no bastaba).
- **Dirección por postulación, no por archivo:** el permiso es el del expediente, que depende de la postulación.
  El perfil tiene su propia dirección para su dueño.
- **La tarjeta pide solo el último mensaje que muestra:** consulta los eventos con autor EMPRESA o JOBY, sin
  «Vista», y toma uno. No viajan notas internas ni los demás eventos.
- **«Ver mi envío»** recibe biografía, habilidades, idiomas y la dirección del CV; no la copia completa.
- **`/p/[id]` y `/api/v1/cv`** arman el data URL desde el archivo, como hoy. KAN-39 cambia `/p` a la dirección con
  permiso.

## Testing Approach

### Unit Tests

- `archivoCV.test.ts`: el mismo contenido reutiliza el archivo (hash); borrar solo si nadie lo usa; cambiar el CV
  del perfil bloquea al estudiante y borra el viejo.
- `accesoPostulacion.test.ts` (RN-POS-05): admin, empresa dueña con gracia terminada, estudiante dueño; otra
  empresa, en gracia, cancelada, estudiante oculto y pendiente de verificar no.
- Rutas del CV (RN-POS-05): PDF con sus encabezados para quien puede; 404 sin sesión, con otra empresa o sin CV.
- `mensajeTarjeta.test.ts` (HZ-67): etiqueta según el autor; sin mensaje para el estudiante.
- `misPostulaciones.test.ts` (RN-POS-14, RN-POS-12): filtro de «Todas» con los 30 días y el resto por estatus; el
  objeto de la tarjeta no trae notas, RFC, CV ni copia completa.
- Página de «Mis postulaciones»: consulta y conteos con el mismo filtro; «Cargar más» con el cursor.
- `PostulacionCard`, `ModalDetalleSnapshot`, `TablaCandidatosClient`, candidatos y expediente con los objetos
  nuevos.
- `postulaciones.test.ts`: postular con el CV del perfil reutiliza el archivo; con uno nuevo lo guarda; al editar
  con otro CV, el viejo se borra si nadie lo usa; cada evento con su `autorMensaje`.
- `cv.test.ts` y `cvGenerator.test.ts` (HZ-81): subir, generar y borrar por `cambiarCVDelPerfil`; el Magic Resume
  que no es PDF da error y no escribe nada.

### Integration Tests

Contra PostgreSQL (`cv.integration.test.ts`):
- RN-POS-05: dos postulaciones con el CV del perfil → un solo archivo; cambiar el CV del perfil → las empresas
  siguen viendo el suyo, y el archivo que queda sin uso se borra.
- La migración mueve los data URL a `ArchivoCV` sin duplicar y llena `autorMensaje`.
- Postular y cambiar el CV del perfil a la vez: la postulación queda con un archivo que existe.
- Borrar la cuenta (limpieza programada) borra sus archivos y deja las postulaciones sin CV.

### E2E Tests

Revisión manual en `npm run dev` con una base temporal:
- en el código fuente de «Mis postulaciones» no aparecen la nota interna, el RFC ni `data:application/pdf`;
- en «Candidatos» no aparece el PDF;
- el expediente muestra y descarga el CV;
- la dirección del CV no abre con otra empresa ni sin sesión;
- la tarjeta muestra «Mensaje de la empresa» o «Aviso de Joby»;
- una postulación rechazada hace 31 días sale de «Todas» y queda en «No seleccionadas».

## Technical Considerations

### Key Decisions

- **Bytes en la base, sin servicio externo** (DEC-042); cambiar a uno después solo toca `archivoCV.ts` y las rutas.
- **`autorMensaje` como enum** y no comparar textos: los textos cambian y algunos llevan el título de la vacante.

### Known Risks

- La migración decodifica todos los CV en una sentencia; con pocos datos (sin usuarios en producción) es inmediato.
  El PM la aplica con `npx prisma migrate deploy` (KAN-53).
- Al quitar `cv_url`, todo lo que lo leía debe usar el archivo; `tsc` y las pruebas lo cubren.

### Standards Compliance

- `services.md`: escrituras en acciones del servidor con su transacción; reglas en `src/lib`.
- `auth.md`: ids ofuscados en las direcciones (`encodeId`).
- `spec.md`: pruebas con el ID de cada regla; spec actualizado en el mismo MR.
- `git.md`: Conventional Commits, sin atribución.
