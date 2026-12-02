# PRD · KAN-54 · El registro no se envía solo, la vacante muestra el estado real de la postulación y el modal de estadía se puede enviar

## Overview

La prueba visual del 2026-11-05, sobre `develop` con los tickets 8, 9 y 10, encontró tres fallas de
pantalla. Ninguna viene de esos tickets: el código es de abril, junio y septiembre.

- **HZ-100 · El registro se envía solo.** Si el paso 3 ya estaba lleno y la persona regresa al paso 2
  (por ejemplo, porque su matrícula ya estaba registrada), un solo clic en «Continuar» crea la cuenta sin
  volver a mostrar el paso 3. En el registro de empresa, y también en el de estudiante, pasa con un doble
  clic (lo encontró la revisión).
- **HZ-66 · La vacante dice «Solicitud Enviada con Éxito» con una postulación cancelada.** Ya estaba
  registrado para quien cancela dentro de la gracia. Desde los tickets 9 y 20 también le pasa a quien se
  le canceló la postulación con la baja o la desactivación de su cuenta.
- **HZ-101 · El modal para postularse no cabe en la pantalla.** En una vacante de estadía mide más que
  una ventana de laptop (663 px) y no se desplaza, así que «Confirmar y Enviar Postulación» queda cortado.

Afecta a estudiantes y empresas al registrarse, y a estudiantes al postularse desde la vacante
(`/perfil-publico-empresa/[id]?vacante=…`). Fuente: ticket KAN-54 (ticket 29 de `docs/spec/tickets.md`).

## Objectives

- «Continuar» solo pasa de paso; la cuenta se crea únicamente con «Finalizar y Crear Cuenta» (HZ-100).
- El botón de la vacante sigue las reglas de la postulación (RN-POS-03, RN-POS-04, DEC-038):
  - sin postulación, o cancelada por el estudiante dentro de sus 5 minutos: deja postular;
  - cancelada con la cuenta: «Postulación cancelada», con el aviso que ya da la acción;
  - cancelada por el estudiante y fuera de la gracia: «Postulación cancelada», con un texto provisional;
  - en cualquier otro estado: «Solicitud Enviada con Éxito», como hoy.
- El modal nunca es más alto que la pantalla; su contenido se desplaza y se puede enviar (HZ-101).
- Medida de éxito: cada falla tiene una prueba con su ID en el nombre, y se revisó en el navegador con
  una ventana baja y con el ancho de un celular.

## User Stories

- Como **estudiante o empresa que corrige un dato del paso 2**, quiero volver a ver el paso 3 antes de
  crear mi cuenta.
- Como **estudiante que canceló su postulación por error dentro de los 5 minutos**, quiero volver a
  postularme desde la vacante, como dice la regla.
- Como **estudiante cuya postulación se canceló**, quiero que la vacante me lo diga, no que me diga que
  se envió con éxito.
- Como **estudiante en una laptop o un celular**, quiero poder pulsar «Confirmar y Enviar Postulación»
  en cualquier vacante.

## Core Features

1. **Pasos del registro (HZ-100).** «Continuar» y «Finalizar y Crear Cuenta» son dos botones distintos:
   al pasar al último paso se cambia el botón y el clic de «Continuar» ya no envía el formulario. Un clic
   en los 600 ms siguientes se toma como el segundo de un doble clic y se ignora, y el foco pasa al título
   del último paso.
2. **Estado del botón de la vacante (HZ-66).** Una sola regla decide qué ofrece la vacante a partir de
   la postulación del estudiante (estado, motivo y fin de la gracia), con los cuatro casos de arriba. Los
   textos de «cancelada» se muestran debajo de un botón desactivado «Postulación cancelada».
   - Con la cuenta: «Esta postulación se canceló cuando se cerró tu cuenta y ya no se puede volver a
     enviar.» (`AVISO_CANCELADA_CON_LA_CUENTA`, el mismo que responde la acción).
   - Fuera de la gracia: «Ya no puedes volver a postularte a esta vacante.»
   - «Postulación cancelada» y ese texto son provisionales: el texto del botón para una postulación
     cancelada pasados sus 5 minutos estaba pendiente en el ticket 17 y lo confirma el PM.
   - El aviso «Continúa tu postulación cuando estés listo» y la apertura automática del modal solo salen
     cuando la vacante deja postular.
3. **Modal de postulación (HZ-101).** Su alto máximo es el de la pantalla menos el margen. El encabezado
   con «Cerrar» queda fijo y el formulario se desplaza dentro del modal. Vale igual para «Editar
   Postulación» desde «Mis postulaciones», que usa el mismo modal.

## User Experience

- **Registro:** igual que hoy, salvo que «Continuar» en el paso 2 siempre lleva al paso 3. Ahí la persona
  revisa carrera, cuatrimestre y consentimiento y pulsa «Finalizar y Crear Cuenta».
- **Vacante:** el botón desactivado «Postulación cancelada» usa el estilo gris de «Esta vacante ya no
  recibe postulaciones»; el aviso va debajo, en texto pequeño.
- **Modal:** en una ventana baja o en un celular aparece la barra de desplazamiento dentro del modal y el
  botón de enviar se alcanza al bajar.

## High-Level Technical Constraints

- Sin cambios en la base ni en las acciones del servidor: la acción de postular ya permite volver a
  postular dentro de la gracia y rechaza lo cancelado con la cuenta.
- La regla del botón es una función pura en `src/lib/reglasPostulacion.ts`, junto a `canceladaConLaCuenta`,
  para que la página y el botón no la dupliquen.
- Mobile-first (`responsive.md`): el modal debe funcionar desde 320 px de ancho.

## Out of Scope

- Cambiar el modal a `Dialog` o `Sheet` de shadcn (`responsive.md`): se arregla el alto del modal actual.
- Los demás detalles de la prueba visual (los asteriscos de «**5 minutos**» en el modal, la lista blanca
  en modo oscuro del paso 1 del perfil, «Bolsa Educativa» en un correo, el error de cuatrimestre que no
  se borra). Se anotan para otro ticket si el PM quiere.
- `VacantesSearchClient`, que no se usa en ninguna página.
- Mostrar en la vacante la postulación rechazada o seleccionada con otro texto.
