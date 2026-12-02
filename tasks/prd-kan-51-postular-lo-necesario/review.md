# Revisión · KAN-51 · Para postular solo se pide lo necesario

**Rama:** `feat/kan-51-postular-lo-necesario` contra `develop`

**Commits revisados:**
- `920c107` docs(spec): registra en develop el ticket 29 (solo alinea KAN-54)
- `7c38ce5` feat(postulaciones): para postular solo se pide lo necesario
- `2a4af1c` docs(spec): registra KAN-51 con su PRD y marca RN-POS-02 y RN-POS-16

**Después de la revisión:**
- `3e82f31` fix(postulaciones): corrige lo que encontró la revisión de KAN-51
- el commit de documentos de esta revisión

**Estado de la revisión:** APROBADA CON OBSERVACIONES. **Después de las correcciones:** el problema de
severidad media y los de severidad baja quedaron resueltos, salvo las simplificaciones del 8, que quedan
anotadas.

## Resumen de la revisión

El cambio cumplía el ticket:

- **Una sola lista.** Todo lo que decide si se puede postular usa `REQUISITOS_PARA_POSTULAR`: la acción
  (antes y dentro de la transacción), `/api/v1` (que delega en la acción), la vacante, `PostularButton`,
  «Perfil Incompleto», el aviso del perfil y el regreso a la vacante. Ya nada usa la regla vieja:
  `perfil_completado_at` solo decide los avisos del inicio y la barra lateral.
- **La casilla de estadía** funcionaba en la acción, en la app (JSON y multipart), en el modal y en el de
  edición; editar algo que no es estadía no cambia.
- **La barra** recibe `experienciasAcreditadas` en los cuatro lugares que la calculan, y `tsc` lo exige.
- **HZ-102:** al pintar ya no se llama a `revalidatePath`.

Casi todas las pruebas fallarían sin el cambio.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | Nada protegía que el modal de edición recibiera el tipo de contrato: la tarjeta recibe `postulacion` como `any`, la prop era opcional y no había prueba de `PostulacionCard`. Si se perdía (por ejemplo, con un `select` sin `tipo_contrato`), el servidor pediría la casilla y el modal no la mostraría: nadie podría editar una estadía. | `tipoContrato` es obligatorio en `ModalPostulacion`, en el portal de edición y en `PostularButton`, así `tsc` señala a quien no lo pase. Prueba nueva de `PostulacionCard`: al editar, el modal recibe el tipo de contrato. |
| 2 | Baja | Una biografía de solo espacios contaba en la barra pero no para postular: la barra llegaba al 100 % y la vacante decía «Te falta: Biografía». | La barra usa la misma condición que los requisitos. Prueba. |
| 3 | Baja | `marcarPerfilCompletoSiAplica(id, { revalidar })` era una bandera (contra `code-standards.md`), con el valor por defecto peligroso, y las cinco acciones que lo llaman ya revalidan después. | Ya no revalida ni recibe la opción; las acciones siguen revalidando. La prueba comprueba que no llama a `revalidatePath`. |
| 4 | Baja | La app respondía en inglés si la casilla llegaba como texto en JSON, y en multipart ignoraba `"on"`. | Mensaje en español; en multipart vale `"true"` u `"on"`. Pruebas. |
| 5 | Baja | La casilla no se revisaba otra vez dentro de la transacción, así que si la empresa cambiaba la vacante a estadía mientras se enviaba, se guardaba sin confirmar. | Se revisa otra vez con la vacante bloqueada, como los requisitos. Prueba. |
| 6 | Baja | RN-POS-01 no tenía prueba con su ID. | Prueba: un egresado con lo básico postula. |
| 7 | Baja | El Centro de ayuda pedía «CV y experiencia» para postular. | Enumera lo básico y dice que la foto y la experiencia no son obligatorias (texto provisional, en `tickets.md`). Anotado en HZ-54. |
| 8 | Baja | Textos desactualizados: la nota del ticket 8, la de HZ-39, la fila de HZ-09, «la barra no cambió» en `04-postulacion.md`, «la app la manda» en HZ-85, el README de la app que decía que el servidor rechaza las postulaciones, HZ-85 fuera de los hallazgos relacionados y `tasks.md` sin marcar. | Corregidos. El README conserva la decisión (la app no tiene pantalla para postular) y explica que `POST /api/v1/postulaciones` aplica las mismas reglas. |
| 9 | Baja (opcional) | Ramas que ya no se cumplen: `opcionCV === "perfil" && !cv_url` en la acción y `tieneCVPerfil=false` en el modal desde `PostularButton`, porque el CV del perfil ya es obligatorio. Un `as unknown[]` sobraba en `/perfil`. | Se quitó el `as unknown[]`. Las ramas se dejan: son defensivas y quitarlas toca el CV, que es de otro ticket. |

Matices de las pruebas que se aceptan:

- La prueba «al editar también se pide la casilla» en la acción recorre el mismo punto que la de crear,
  porque la revisión corre antes de leer la postulación. La del modal de edición queda en `PostulacionCard`.
- La de HZ-102 simula `next/cache`: prueba que no se llama, no el error real de Next. El error real se
  revisó en el navegador.

## Verificación

- `npx vitest run`: 2150 pruebas en verde. `npm run test:integracion` contra una base temporal: 78 en verde
  (la prueba de concurrencia ahora crea un estudiante con lo básico y manda la casilla).
- `npx tsc --noEmit`: sin errores. `npm run lint`: 458 problemas, los mismos de `develop`. `npm run build`:
  compila.
- En Chrome, con `npm run dev` y una base temporal:
  - con lo básico y sin foto ni experiencia, la vacante ofrece «Enviar mi Postulación ahora» y se guarda;
  - el modal de edición de una estadía muestra el aviso y la casilla;
  - por `POST /api/v1/postulaciones`, una estadía sin la casilla responde 400 con el aviso, y con ella 201;
  - sin CV, «Perfil Incompleto» lista solo «CV»;
  - con una experiencia del perfil, la barra pasa de 60 % a 70 %;
  - al llegar al 100 % sin la fecha guardada, el panel abre sin error y la guarda (HZ-102);
  - «Acerca de» ya no dice que solo postulan los últimos cuatrimestres.
