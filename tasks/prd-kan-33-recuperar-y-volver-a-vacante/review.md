# Revisión · KAN-33 · Recuperar la contraseña y volver a la vacante

**Rama:** `feat/kan-33-recuperar-y-volver-a-vacante` contra `develop`

**Commits revisados:**
- `8980b75` fix(auth): la recuperación de contraseña responde lo mismo exista o no el correo
- `939e971` feat(cuentas): regresa a la vacante después de registrarse y completar el perfil
- `af6d48d` docs(spec): marca KAN-33 como hecho

**Estado de la revisión:** CAMBIOS SOLICITADOS. **Después de las correcciones:** todos los problemas
quedaron atendidos (ver la columna «Cómo quedó»), salvo el 4, que depende de KAN-51 y queda anotado.

## Resumen de la revisión

El camino principal funcionaba: al verificar, quien guardó una vacante iba a `/perfil` con un aviso que
la nombraba, y los tres botones guardaban la vacante. La cookie `postular_intent` estaba bien protegida:
firma propia, solo HS256, la ruta la arma el servidor y se revisa con una lista de rutas permitidas. No
había redirecciones abiertas.

Los server actions que escriben cookies, en Next 16.1.6, marcan la ruta como revalidada
(`next/dist/server/web/spec-extension/adapters/request-cookies.js:115`), así que cada llamada vuelve a
pintar la página actual en el servidor.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Alta | Por el tiempo de respuesta se sabía qué correos existen: 400 ms con un correo inexistente, unos milisegundos con uno que pidió el enlace hace poco. Si el upsert fallaba, solo un correo registrado recibía error. | La acción y la ruta de la app validan el formato y responden enseguida. La búsqueda, el upsert y el envío corren en `after()` (`programarEnlaceRecuperacion`), y sus errores solo se registran. Se quitó la espera de 400 ms. |
| 2 | Media | La vacante guardada no era de nadie: sobrevivía a cerrar sesión y duraba 24 horas, así que en un equipo compartido le tocaba a otra persona. | Cerrar sesión (web, admin y app) la borra. Se liga a la cuenta al entrar, al verificar o al guardarla con sesión, y otra cuenta la ignora (`intencionEsDe`). Quien se registra sin pasar por una vacante no la hereda y se borra. |
| 3 | Media | Entrar al perfil con el perfil incompleto prometía el regreso aunque nadie lo pidió. | El aviso ya no marca nada. Solo marcan el regreso `destinoTrasVerificar` y «Completar mi Perfil». |
| 4 | Media | Con el mínimo actual (HZ-09), quien agrega su experiencia en `/perfil` no llega al 100 % y nunca regresa. | El aviso dice qué falta (`faltantesAlerta`). Corregir el mínimo es de KAN-51 (ticket 26); queda anotado en RN-CTA-16, HZ-39 y la fila 8 de `tickets.md`. |
| 5 | Baja | El regreso podía sacar al estudiante a mitad de un paso del asistente. El efecto no tenía limpieza ni `.catch`. | En los pasos de «Completa tu Perfil» solo se ofrece «Ir a la vacante»; el regreso automático es en `/perfil`. Si el estudiante ya se fue a otra página, no lo saca; si la llamada falla, se reintenta. |
| 6 | Baja (sospecha) | Podía haber doble aviso y doble navegación si dos avisos veían la marca a la vez. | `consumirRegresoAVacanteAction` quita la marca y responde `regresar: true` solo a la primera llamada que la encontró. El toast usa un `id` fijo. |
| 7 | Baja | El aviso no revisaba si ya se había postulado a la vacante, por ejemplo desde otro equipo. | Si la postulación existe, no se muestra el aviso. |
| 8 | Baja | Volver a firmar la cookie reiniciaba las 24 horas. | Se conserva el `exp` original y el `maxAge` es lo que queda; una vacante ya vencida se borra. |
| 9 | Baja | Si fallaba decidir el destino, una verificación exitosa respondía con error. | Se registra el error y se sigue al inicio. |
| 10 | Baja | La acción que cambiaba la marca no pedía sesión ni validaba su argumento. | La nueva acción no recibe argumentos, pide sesión y solo cambia la vacante de esa cuenta. |
| 11 | Baja | Algunas pruebas no probaban lo que decían sus nombres. | Se reescribieron. La prueba del modo estricto de React y la de «ya se fue a otra página» fallan si se quita su protección (se comprobó quitándola). Las de recuperación comprueban que la respuesta no espera el envío y que una falla después de responder solo se registra. Se agregaron las de dueño de la vacante, cerrar sesión, registro sin vacante, «ya se postuló» y la falla al decidir el destino. |
| 12 | Baja | `docs/spec` no coincidía del todo con el código. | Se actualizaron RN-CTA-16 («Cómo se cumple»), HZ-11, HZ-39 y la fila 8 de `tickets.md`. |
