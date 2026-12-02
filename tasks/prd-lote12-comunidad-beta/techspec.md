# Tech Spec · Lote 12 · Comunidad beta y moderación con efecto

## Executive Summary

Todo cabe en el código actual, sin migraciones. La lógica de moderación pasa a dos módulos:

- `src/lib/comunidad/medidasModeracion.ts`: textos y reglas que aplican a cada reporte; se puede usar en el
  navegador.
- `src/lib/comunidad/autorReporte.ts`: encuentra al autor de lo reportado; solo servidor.

`resolverReporteAction` usa los dos módulos y, para suspender, llama a las acciones del panel. El borrado de
comentarios se corrige en el servidor y la lista dice qué puede borrar cada quien. El menú del admin recibe la
visibilidad y el contador de reportes desde su layout.

## System Architecture

### Component Overview

| Pieza | Cambio |
|---|---|
| `src/actions/comunidad/comentarios.ts` | `eliminarComentarioAction`: una respuesta se borra sola. `mostrarAutorComentario` agrega `esMio` y `puedeEliminar` |
| `src/components/comunidad/SeccionComentarios.tsx` | Borrar solo con `puedeEliminar`, confirmación en línea, `toast` en lugar de `alert`. Reportar solo si no es mío |
| `src/lib/comunidad/medidasModeracion.ts` (nuevo) | `MEDIDAS_VIGENTES`, `medidasParaReporte`, etiquetas de medida, estatus, tipo y destino |
| `src/lib/comunidad/autorReporte.ts` (nuevo) | `INCLUDE_AUTOR_REPORTE` y `autorDelReporte(reporte)`: estudiante o empresa, cuenta, estado y ficha admin |
| `src/lib/comunidad/avisosModeracion.ts` (nuevo) | Textos del aviso a los admins y de la advertencia; `encolarCorreoAdvertencia` |
| `src/actions/comunidad/moderacion.ts` | Crear reporte: campana a los admins. Lista: DTO con autor y reportes previos. Resolver: validación, pendiente, medidas con efecto |
| `src/components/admin/ModeracionCasosClient.tsx` | Datos desde las props con `router.refresh()`, caso preseleccionado, autor, medidas que aplican, textos en español |
| `src/app/admin/(dashboard)/moderacion/page.tsx` | Lee `?reporte=` |
| `src/app/admin/(dashboard)/layout.tsx`, `DashboardShellAdmin`, `SidebarAdmin` | «Moderación» con el contador, si la comunidad o los testimonios están encendidos |
| `src/components/comunidad/EtiquetaBeta.tsx` (nuevo) | Etiqueta «Beta» |
| `Sidebar`, `SidebarEmpresa`, `MobileBottomNav`, muros web y app | Etiqueta «Beta». En el muro web, el aviso de presencia social |

## Implementation Design

### Core Interfaces

```ts
// medidasModeracion.ts
export const MEDIDAS_VIGENTES = ["DESCARTE", "OCULTAR_CONTENIDO", "ADVERTENCIA", "SUSPENDER_PERFIL"] as const;
export type MedidaVigente = (typeof MEDIDAS_VIGENTES)[number];
export type TipoAutor = "ESTUDIANTE" | "EMPRESA";
export function medidasParaReporte(tipoDestino: TipoDestinoReporte, autor: TipoAutor | null): MedidaVigente[];

// autorReporte.ts
export type AutorReporte = {
    tipo: TipoAutor; usuarioId: number; correo: string; nombre: string;
    estudianteId: number | null; empresaId: number | null;
    clave: string;                 // "E:<estudianteId>" | "C:<empresaId>" para contar reportes previos
    fichaAdmin: string;            // /admin/estudiantes/<id> | /admin/empresas/<id>
    cuenta: "ACTIVA" | "DESACTIVADA" | "SUSPENDIDA" | "OTRA";
};
export function autorDelReporte(reporte: ReporteConAutor): AutorReporte | null;
```

### Quién es el autor

| Destino | Autor |
|---|---|
| `PUBLICACION` | `autorPerfil` (estudiante o empresa), o `empresa` si es corporativa sin perfil |
| `COMENTARIO`, `GRUPO_PUBLICACION` | `autorPerfil` |
| `PERFIL_ESTUDIANTE`, `PERFIL_EMPRESA` | `perfilReportado` |
| `TESTIMONIO_EMPRESA` | `testimonio.estudiante` |

Si la cuenta se borró, no hay autor. En ese caso solo se ofrecen Descartar y, si aplica, Ocultar.

### Medidas que aplican

- Siempre: Descartar.
- Publicación o comentario: Ocultar contenido.
- Con autor: Enviar advertencia y Suspender cuenta.

### Resolver un reporte

1. Admin con `admin.moderacion.resolver`. Entrada validada con zod: medida vigente y motivo de 5 a 500 caracteres.
2. El reporte existe y sigue en revisión (`PENDIENTE` o `EN_REVISION`); si no, «Este reporte ya se resolvió».
3. La medida aplica (`medidasParaReporte`).
4. **Suspender:** antes de la transacción se llama a `suspenderEmpresa(empresaId, motivo)` o a
   `desactivarCuentaAction(usuarioId, motivo)`. Cada una revisa su permiso, su estado, su bitácora y su correo. Si
   devuelve error, se responde ese error y el reporte no cambia.
5. Transacción:
   - `reporte.updateMany` condicionado a que siga en revisión; si cambió, «Este reporte ya se resolvió»;
   - `ReporteEvento` y `BitacoraAdmin`, como hoy;
   - Ocultar: la publicación (`ocultaPorModeracion`) o el comentario (`ocultoPorModeracion`);
   - Advertencia: `avisarEnCampana` al autor y `outboxEvento` con tipo `ADVERTENCIA_COMUNIDAD`, que lleva el motivo;
     `enviarCorreosAlMomento()`.
6. Revalidar `/admin/moderacion`, `/comunidad`, `/empresa/comunidad` y `/m/comunidad`.

### Lista del admin

`obtenerReportesAdminAction` incluye las relaciones del autor y devuelve un DTO serializable:

- el reporte;
- la evidencia (`contenidoTexto` y fecha);
- los eventos con el nombre del admin (HZ-36);
- `autor` (nombre, tipo, ficha, estado de la cuenta, `reportesPrevios`, `previosConMedida`);
- `medidas`.

Los reportes previos se cuentan sobre la misma lista, que ya trae todos los reportes, agrupando por `autor.clave`.
`metadatosSnapshot` ya no llega al navegador.

## Testing Approach

### Unit Tests

- `comentarios.test.ts`:
  - borrar una respuesta desactiva solo esa respuesta y resta 1;
  - borrar la raíz desactiva la raíz y sus respuestas;
  - `puedeEliminar` y `esMio` en la lista.
- `SeccionComentarios.test.tsx`: el ícono de borrar solo con `puedeEliminar`, la confirmación en línea y «Reportar»
  oculto en lo propio.
- `medidasModeracion.test.ts`: la matriz de medidas por destino y autor.
- `autorReporte.test.ts`: autor por destino; sin autor si la cuenta se borró; estado de la cuenta.
- `moderacion.reportes.test.ts`: el reporte avisa en la campana a cada admin activo, con el enlace al caso.
- `moderacion.test.ts`:
  - un reporte ya resuelto o una medida que no aplica no cambian nada;
  - «Restringir» se rechaza;
  - Ocultar una publicación y un comentario;
  - Advertencia: campana y correo con el motivo;
  - Suspender empresa o estudiante llama a la acción del panel, y si falla no toca el reporte.
- `ModeracionCasosClient.test.tsx`: textos en español, el autor con sus reportes previos, solo las medidas que aplican
  y `router.refresh()` al resolver.
- `SidebarAdmin.test.tsx`: «Moderación» con el contador, solo si es visible.
- Etiqueta Beta en `navegacionInterruptores.test.tsx` y en la barra de la app.

### E2E Tests

`e2e/d-comunidad-beta.e2e.ts`, con `INTERRUPTOR_COMUNIDAD` encendido en el entorno del e2e, igual que producción:

1. Un estudiante activa su presencia social y publica.
2. Otro comenta y el primero responde. Borrar la respuesta deja el comentario.
3. El segundo reporta la publicación.
4. El admin ve el aviso en la campana, abre el caso, ve al autor y oculta la publicación, que ya no se ve en el muro.
5. Otro reporte termina en advertencia: le llega el aviso.
6. Otro termina en suspensión: el estudiante queda fuera.

`c-app-movil` ahora espera la pestaña Comunidad con «Beta».

## Development Sequencing

### Build Order

1. Comentarios (servidor, pantalla y pruebas).
2. Módulos de moderación y sus pruebas.
3. Acciones de moderación y sus pruebas.
4. Pantalla del admin, menú y pruebas.
5. Etiqueta Beta y aviso de presencia social.
6. E2E, documentación (spec y producción) y revisión en Chrome.

### Technical Dependencies

Ninguna nueva.

## Technical Considerations

### Key Decisions

- **Suspender reutiliza las acciones del panel:** mismas reglas, permisos, bitácora y correos (DEC-096). El costo es
  que la suspensión y la resolución del reporte van en dos transacciones. Si la segunda falla, la cuenta queda
  suspendida y el reporte sigue pendiente: el admin lo cierra después. Es aceptable y no deja datos inconsistentes.
- **Sin correo a los admins por reporte:** solo la campana, para no gastar la cuota (DEC-066).
- **«Restringir» y «Suspender perfil» se conservan en el enum** por el historial. La pantalla muestra el valor
  anterior como «Restringir publicaciones (ya no se usa)».

### Known Risks

- Una empresa ya suspendida o una cuenta ya desactivada hacen fallar «Suspender» con el mensaje del panel. El caso
  muestra el estado de la cuenta para que el admin lo sepa antes.
- Suspender a una empresa desde un reporte pausa sus vacantes. La descripción de la medida lo dice.

### Standards Compliance

Acciones del servidor con zod y permisos de `permisosAdmin`, avisos con `avisarEnCampana` (RN-NOT-02), correos por la
cola (`OutboxEvento`), fechas con `formatearInstante`, textos en español y sin `any` en lo que se toca.

### Relevant and dependent files

Los de la tabla de componentes, más `src/actions/adminEmpresas.ts`, `src/actions/adminCuentas.ts`,
`src/lib/notificaciones/avisos.ts`, `src/lib/notificaciones/envioAlMomento.ts`, `e2e/apoyo/entorno.ts` y
`docs/produccion.md`.
