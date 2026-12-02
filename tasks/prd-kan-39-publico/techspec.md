# Techspec · KAN-39 · Qué se muestra en público

PRD: `prd.md`.

## Base de datos (`kan39_perfil_publico`)

```prisma
model Estudiante {
  // RN-GEN-03 (DEC-059): el CV solo se abre desde el perfil público si el estudiante lo activa
  compartir_cv Boolean @default(false)
}
```

La migración, en un solo `BEGIN … COMMIT`:

- agrega la columna;
- crea el `PerfilComunidad` de las empresas APROBADA que no lo tienen, con los mismos valores que
  `obtenerOCrearPerfilComunidad` (presencia activa, propuestas y `mostrarEnInternet`). Así abrir el perfil ya no tiene
  que crearlo.

## Enlace firmado (`src/lib/perfilPublico/enlace.ts`, solo servidor)

- **`enlacePerfilPublico(estudianteId)`:** devuelve `<id en base 36>-<firma>`.
  - La firma son los primeros 22 caracteres en base64url de HMAC-SHA256 con `ENCRYPTION_KEY` sobre
    `perfil-publico:<id>` (128 bits).
  - Siempre es el mismo para el mismo estudiante.
- **`leerEnlacePerfilPublico(enlace)`:**
  - separa en el primer `-` (base 36 no lo usa);
  - compara la firma con `timingSafeEqual`;
  - devuelve el id o `null`.
- **Sin `ENCRYPTION_KEY`** lanza el error de `getSecreto` (RN-CTA-15), no lo trata como enlace inválido.
- **`urlPerfilPublico(id)`:** devuelve `/p/<enlace>`.
- **Se borran** `src/lib/utils/encryption.ts` y su prueba; las pruebas de RN-CTA-15 pasan al módulo nuevo.

## Perfil del estudiante

- **`src/app/p/[id]/page.tsx`:**
  - `metadata = { robots: { index: false } }`;
  - lee el id con `leerEnlacePerfilPublico`;
  - ya no lee el contenido del CV ni muestra la matrícula;
  - con `compartir_cv && cvArchivoId`, muestra «Ver mi CV» hacia `/api/cv/publico/<enlace>`;
  - el autor de sus publicaciones lleva `enlacePerfil` (el mismo enlace).
- **`src/app/api/cv/publico/[enlace]/route.ts`:**
  - 404 salvo que se cumpla todo: enlace válido, `perfil_publico`, `compartir_cv`, `cvArchivoId` y cuenta ACTIVA
    (`estudianteVisible`);
  - entrega el PDF con `respuestaPdf` y además `X-Robots-Tag: noindex`.
- **`src/actions/perfil/privacidad.ts`, `updateOpcionesCompartir`:**
  - valida con zod un objeto estricto de booleanos opcionales: `perfil_publico`, los cinco `compartir_*` y
    `compartir_cv`;
  - usa `getUsuarioAutenticado` y exige rol ESTUDIANTE;
  - hoy pasa el objeto del cliente directo a `prisma.estudiante.update`.
- **`CompartirPerfil.tsx`:**
  - recibe `enlace` y `compartirCvInicial`;
  - agrega el interruptor «Mi CV en PDF» a las secciones;
  - tiene textos nuevos (provisionales).
- **`(dashboard)/perfil/page.tsx`:**
  - pasa `enlacePerfilPublico(estudiante.id)` y `compartir_cv`;
  - pasa `testimoniosDisponibles` a `SeccionExperiencias`.

## Perfil de la empresa (`src/app/perfil-publico-empresa/[id]/page.tsx`)

- **`generateMetadata`:**
  - siempre `robots: { index: false }`;
  - con nombre, descripción y logo solo si `empresaVisible`;
  - si no, «Empresa no disponible | Joby».
- **Página:**
  - si `!empresaVisible(empresa)`:
    - la dueña (sesión) o un ADMIN ven `modoVistaPrevia`;
    - los demás ven `EmpresaNoDisponible`, la página nueva con «Esta empresa no está disponible por ahora».
  - en vista previa:
    - un aviso con `role="status"`;
    - sin `ShareButton`, `BotonSeguirEmpresa` ni `ModalReportar`.
  - «Empresa Verificada» con `empresaVisible(empresa)`.
  - las publicaciones llevan el `estatus_verificacion` real; `esMio` compara con `empresa.usuarioId`, no con el id de
    la empresa.
  - ya no crea `PerfilComunidad`: sin perfil no hay «Seguir» ni «Reportar» y los seguidores son 0.
  - las experiencias filtran `estudiante` con `ESTUDIANTE_VISIBLE` y, sin sesión, además `perfil_publico: true`.
  - con `estaEncendido("testimonios")` se leen y se muestran los testimonios (y la experiencia para evaluar); si no,
    ni se consultan.
- **`/e/[id]` y `/v/[id]`** solo redirigen; la página de destino decide.

## Testimonios

- **`src/lib/interruptores.ts`:**
  - `testimonios: "INTERRUPTOR_TESTIMONIOS"`;
  - `APAGADOS_SI_NO_EXISTEN = ["testimonios"]`;
  - `interpretarInterruptor(valor, porDefecto = true)`: una variable que no existe o está vacía toma el valor por
    defecto; un valor de apagado apaga y cualquier otro enciende.
- **`crearTestimonioEstadiaAction`:** con el interruptor apagado responde `MENSAJE_FUNCION_APAGADA`.
- **`obtenerTestimoniosEmpresaAction`:** con el interruptor apagado devuelve la lista vacía.
- **`SeccionExperiencias`:** recibe `testimoniosDisponibles`; sin él, no hay «Evaluar Empresa».
- **`.env.example`** documenta la variable.

## Comunidad

- **`PublicacionCard`:**
  - el nombre del estudiante enlaza a `/p/<autorEstudiante.enlacePerfil>` solo si viene; si no, es texto;
  - se quita el subtítulo «Empresa Validada», que nunca se mostraba.
- **`obtenerMuroAction` (`publicaciones.ts`):** el autor estudiante lleva `perfil_publico` en el `select` y
  `enlacePerfil` en la respuesta.
- **`SeccionComunidadConfiguracion` y `actualizarConfiguracionComunidadAction`:**
  - sin «Visibilidad Pública en Internet»;
  - la acción ya no escribe `mostrarEnInternet`.

## Admin

- **`aprobarEmpresa`:** en la misma transacción, `perfilComunidad.upsert` por `empresaId` (crear con los valores de
  empresa aprobada; si ya existe, no cambia).

## Pruebas

- **Unitarias:**
  - `enlace.ts`: estable, alterado, otro id y sin clave;
  - `/p`: sin matrícula, CV según el interruptor, enlace inválido y `noindex`;
  - la ruta del CV público;
  - `updateOpcionesCompartir`: lista de campos y rol;
  - `CompartirPerfil`;
  - perfil de la empresa: no disponible, vista previa de la dueña y del admin, insignia, sin escritura, experiencias
    según la sesión, testimonios con el interruptor y `noindex`;
  - interruptores;
  - testimonios;
  - `PublicacionCard`;
  - Configuración;
  - `aprobarEmpresa`.
- **Integración con PostgreSQL:**
  - la ruta del CV público con un estudiante real (interruptores y cuenta);
  - `aprobarEmpresa` crea el perfil de comunidad;
  - la migración deja `compartir_cv` apagado.
