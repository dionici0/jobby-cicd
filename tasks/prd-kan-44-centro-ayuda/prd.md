# PRD · KAN-44 · Centro de ayuda: las consultas llegan a una bandeja del admin

## Overview

El formulario «¿Necesitas apoyo personalizado?» de `/centro-de-ayuda` promete «Recibirás respuesta al correo que
indiques», pero nadie lo lee (HZ-68):

- **Hoy cada consulta** solo deja un aviso en la campana de cada admin, con el texto completo y un enlace `mailto:`.
  Llega también a los admins desactivados y a los que no han creado su contraseña.
- **No hay bandeja:** la consulta se pierde entre los demás avisos y no se puede marcar como atendida.
- **No llega correo** a los admins, aunque DEC-056 lo pide, igual que las solicitudes de empresa (DEC-055).
- **El formulario es público y no limita envíos.** Con el correo, cada envío costaría un correo por admin, y la
  cuota diaria (1,000 con ZeptoMail, DEC-066) es la misma que usan los códigos de registro.
- Las empresas rechazadas mandan ahí sus dudas (DEC-023).

Fuente: ticket KAN-44 (ticket 19 de `docs/spec/tickets.md`).
- **Reglas:** RN-NOT-10 y la excepción pendiente de RN-NOT-03.
- **Decisiones:** DEC-056 y DEC-066 (límite de envíos).
- **Hallazgo:** HZ-68.

**Respuestas del PM (2026-11-23):**

1. **Límite por remitente:** 3 consultas por correo en 24 horas y 10 por conexión por hora. La conexión es más
   holgada porque en la red de la UT muchos alumnos salen por la misma IP. Al llegar al límite, el formulario dice
   cuánto falta para poder enviar otra.
2. **Tope diario de correos:** las primeras 20 consultas del día (día de Chetumal) mandan correo a los admins. Las
   demás se guardan y avisan en la campana, pero no mandan correo hasta el día siguiente. Funciona como un fusible:
   aunque alguien llene el formulario desde muchas redes, quien se registra sigue recibiendo su código.
3. **Bitácora:** marcar una consulta como atendida queda en la bitácora del 22 (DEC-050), sin el nombre ni el correo
   de quien escribió. La consulta dice quién la atendió y cuándo.
4. **Archivo:** no se borra nada. La bandeja tiene «Pendientes» y «Atendidas», y «Atendidas» funciona como el
   archivo. Una consulta atendida se puede regresar a «Pendientes» si se marcó por error. Cuánto tiempo se
   conservan se decide después con Vinculación y el aviso de privacidad.

## Objectives

### Bandeja de consultas (RN-NOT-10, DEC-056)

- Cada consulta se guarda en la base con el nombre, el correo, el perfil, el mensaje y la fecha. Se guarda aunque
  no haya admins activos; hoy, sin admins, el formulario da error.
- El panel admin tiene la sección **Consultas** con dos pestañas:
  - «Pendientes», de la más antigua a la más reciente;
  - «Atendidas», de la última atendida a la primera.
- Cada consulta muestra:
  - quién escribió, su perfil, la fecha y el mensaje completo;
  - «Responder por correo», que abre el correo del admin dirigido a quien escribió;
  - «Marcar como atendida» o, si ya lo está, «Atendida por <admin> el <fecha>» y «Regresar a pendientes».
- Cada consulta tiene su página, a la que llevan el aviso y el correo.
- El Dashboard muestra cuántas consultas hay pendientes.

### Avisos a los admins (RN-NOT-10, DEC-056)

- Cada consulta deja un aviso en la campana de cada admin activo, con enlace a la consulta. «Activo» es lo mismo que
  en las solicitudes (PM, 2026-11-22): no los desactivados ni los que no han creado su contraseña.
- Dentro del tope diario, también un correo a cada admin activo. Como en las solicitudes de empresa (revisión de
  KAN-43, HZ-71), el correo no lleva el texto de quien escribió: dice que llegó una consulta, el perfil y el enlace.

### Límite de envíos (DEC-066)

- 3 consultas por correo en 24 horas y 10 por conexión por hora; al pasarlo, un mensaje con la espera.
- Los contadores viven en la base (`ContadorIntentos`, del 27), así que valen en todas las instancias. La IP y el
  correo no se guardan en claro en el contador.
- Las primeras 20 consultas del día mandan correo; las siguientes, solo bandeja y campana.

### Bitácora (DEC-050)

- «Marcar como atendida» y «Regresar a pendientes» quedan en la bitácora, con el admin en la fecha y sin datos de
  quien escribió.

### Propuestas del implementador

- **Campo trampa para bots:** el formulario lleva un campo oculto que una persona no ve ni llena. Si llega lleno, el
  formulario responde como si se hubiera enviado, pero no guarda nada ni gasta el límite. Así los bots que llenan
  todos los campos no ensucian la bandeja.
- **Sin correo de confirmación a quien escribió:** cualquiera podría usar el formulario para mandar correos de Joby a
  direcciones ajenas, y cada uno cuesta.
- **El correo de una consulta ya atendida no sale (revisión):** mientras la cola salga una vez al día, un admin puede
  atender la consulta desde la campana antes de que salga su correo. Ese correo ya no avisa nada nuevo.

## User Stories

- Como persona que tiene una duda, quiero escribirle a la UT y que alguien me responda a mi correo.
- Como admin, quiero ver las consultas en un solo lugar, responderlas desde mi correo y marcar las que ya atendí.
- Como admin, quiero enterarme por correo y en la campana cuando llega una consulta.
- Como escuela, quiero que el formulario no pueda gastar la cuota de correos que necesitan los códigos de registro.

## Core Features

1. **Tabla de consultas** y su migración.
2. **Formulario** que guarda la consulta, con límite por correo y por conexión y el campo trampa.
3. **Aviso en la campana** a cada admin activo y **correo** dentro del tope diario.
4. **Sección Consultas** del panel, con «Pendientes» y «Atendidas», la página de cada consulta y su tarjeta en el
   Dashboard.
5. **Marcar como atendida** y **regresar a pendientes**, con la bitácora.

## Out of scope

- Que los correos salgan al momento: es KAN-29. Hasta entonces, el correo de cada consulta va a la cola y sale con
  la tarea diaria, como los demás.
- Responder desde Joby: el admin responde desde su correo (DEC-056).
- Borrar consultas: se decide después con Vinculación y el aviso de privacidad.
- Pasar a la tabla nueva los avisos de consultas que ya existen: no hay usuarios reales.
- Captcha: con el límite, el tope y el campo trampa no hace falta por ahora.

## Success Metrics

- Una consulta aparece en «Pendientes» y en la campana de cada admin activo, y prepara un correo para cada uno.
- La cuarta consulta del mismo correo en 24 horas no se guarda y el formulario dice cuánto falta.
- La consulta 21 del día se guarda y avisa en la campana, sin correo.
- Marcar como atendida la pasa a «Atendidas» con el admin y la fecha, y deja su registro en la bitácora.
