# PRD · KAN-51 · Para postular solo se pide lo necesario

## Overview

Hoy un estudiante solo puede postular con el perfil al 100 %, que incluye foto y una experiencia o un
proyecto, o si alguna vez llegó al 100 % (`perfil_completado_at`). Eso deja fuera a quien busca su primer
trabajo y deja postular con el CV borrado. Además:

- la experiencia que se agrega en `/perfil` no cuenta en la barra de avance (HZ-09);
- la casilla «Entiendo que…» de las vacantes de estadía solo la exige el navegador, y el modal de edición
  no muestra el aviso (HZ-85);
- el aviso «Perfil Incompleto» pide foto y experiencia, y «Acerca de» dice que solo postulan los alumnos
  de los últimos cuatrimestres (HZ-54).

El estatus académico ya no bloquea desde KAN-35 (HZ-40). Fuente: ticket KAN-51 (ticket 26 de
`docs/spec/tickets.md`), RN-POS-01, RN-POS-02, RN-POS-16, DEC-039 y DEC-044. Se incluye HZ-102 (el panel
del estudiante falla una vez si el perfil llega al 100 % sin marcarse), porque contar la experiencia en la
barra lo haría más frecuente.

## Objectives

- Para postular, el perfil **actual** tiene estado y municipio, biografía, al menos una habilidad y un CV;
  nada más, y haber llegado al 100 % ya no cuenta (RN-POS-02, DEC-039).
- Si falta algo, el aviso enumera solo lo que falta: «Para postular te falta: biografía y CV.»
- La lista de requisitos está en un solo lugar y la usan la acción de postular, la app, el botón de la
  vacante, el aviso «Perfil Incompleto», el aviso del perfil y el regreso a la vacante (RN-CTA-16).
- La barra de avance sigue igual (sugiere foto y experiencia), pero cuenta la experiencia agregada en el
  perfil (HZ-09).
- En vacantes de estadía, la casilla la revisa también el servidor, desde la web y desde la app, y el
  aviso sale también al editar (RN-POS-16, HZ-85).
- «Acerca de» ya no dice que solo postulan los últimos cuatrimestres (HZ-54, DEC-044).
- El panel del estudiante no falla al llegar al 100 % por un camino que no guarda la fecha (HZ-102).
- Medida de éxito: cada punto de «Cómo comprobarlo» del ticket tiene una prueba con el ID de la regla.

## User Stories

- Como **estudiante que busca su primer trabajo**, quiero postular sin foto ni experiencia si mi perfil
  tiene lo básico.
- Como **estudiante con el perfil incompleto**, quiero que el aviso me diga exactamente qué me falta.
- Como **estudiante que borró su CV**, quiero que Joby me pida subir otro antes de postular.
- Como **estudiante que agrega su experiencia en el perfil**, quiero que la barra de avance suba.
- Como **escuela**, quiero que nadie se postule a una estadía sin confirmar que hará los trámites en
  Vinculación, tampoco desde la app.

## Core Features

1. **Requisitos para postular (RN-POS-02).** `REQUISITOS_PARA_POSTULAR` en `src/lib/perfilEstudiante.ts`:
   estado y municipio, biografía, al menos una habilidad y CV. `faltantesParaPostular` devuelve los que
   faltan, `perfilListoParaPostular` dice si no falta ninguno y `mensajeFaltaParaPostular` arma «Para
   postular te falta: … y ….». Ya no se mira `perfil_completado_at`.
2. **Dónde se usa.** La acción de postular (antes de la transacción y dentro de ella), la app (que usa la
   misma acción), el botón y el aviso de la vacante, el aviso «Perfil Incompleto», el aviso del perfil con
   la vacante guardada y el regreso a la vacante después del registro.
3. **Aviso «Perfil Incompleto».** Muestra solo lo que le falta a ese estudiante, con los nombres de la
   lista de requisitos. Sin «al 100 %».
4. **Barra de avance (HZ-09).** Las experiencias del modelo actual (`experienciasAcreditadas`) cuentan
   igual que las del modelo anterior y los proyectos. Los pesos no cambian.
5. **Casilla de estadía (RN-POS-16, HZ-85).** El modal manda `aceptaTramitesEstadia`. La acción rechaza
   una vacante de estadía sin esa confirmación, al postular y al editar, con el mismo mensaje del
   navegador. La app la recibe en JSON (`aceptaTramitesEstadia: true`) o en multipart. El modal de
   edición recibe el tipo de contrato y muestra el aviso.
6. **«Acerca de».** Dice que cualquier estudiante o egresado verificado postula a las vacantes de su
   interés (texto provisional).
7. **HZ-102.** Guardar la fecha de «perfil completado» ya no pide a Next volver a pintar
   (`revalidatePath`), que no está permitido mientras se pinta el panel o el inicio. Las acciones que la
   guardan revalidan después, como ya hacían.
8. **Ayuda pública.** La pregunta del Centro de ayuda deja de pedir «CV y experiencia» y enumera lo básico
   (texto provisional).

## User Experience

- **Estudiante con lo básico:** postula sin ver ningún aviso de perfil, aunque la barra diga 60 %.
- **Estudiante al que le falta algo:** «Completa tu perfil para postularte» abre «Perfil Incompleto» con
  solo lo que le falta y el botón «Completar mi Perfil» (RN-CTA-16).
- **Estadía:** si no marca la casilla, el modal avisa como hoy; si alguien se la salta (por ejemplo desde
  la app), el servidor responde con el mismo mensaje.
- **Barra:** al agregar una experiencia en el perfil, la barra sube 10 %.

## High-Level Technical Constraints

- Sin cambios en la base.
- `perfilEstudiante.ts` sigue siendo puro (lo usan el servidor y el cliente).
- La app no cambia de contrato salvo el campo nuevo `aceptaTramitesEstadia`, que solo exigen las vacantes
  de estadía.

## Out of Scope

- Cambiar los pesos de la barra o quitar foto y experiencia de sus sugerencias (el ticket pide dejarla
  igual).
- Otros textos de HZ-54 (suspensión, rechazo, correo con `EN_REVISION`), que son de otros tickets.
- El CV fijo `tieneCVPerfil={true}` al editar desde «Mis postulaciones».
- `VacantesSearchClient`, que no se usa.
