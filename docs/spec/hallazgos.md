# Hallazgos

Problemas encontrados en el análisis del 2026-10-20 sobre `develop` @ `3b8c1da`. Cada uno es
candidato a ticket en Jira (proyecto **KAN**). Los tickets son uno por funcionalidad y agrupan varios
hallazgos (DEC-077): el ticket de cada hallazgo está en [`tickets.md`](tickets.md), así que los títulos de
**Ticket** de abajo son orientativos.

- **Verificado:** comprobado leyendo el código (y en HZ-01, ejecutándolo).
- **Sospecha:** depende de algo fuera del repositorio o no se probó.
- **Etapa:** según el plan del [`README.md`](README.md). Los de **Etapa 0** no requieren nuevas
  decisiones de negocio y se pueden tomar ya.
- **Decisión:** la pregunta que lo bloquea, `✅ DEC-…` si ya se decidió, o `DEC-…` sin ✅ si la
  decisión lo deja para después (se define después o por determinar).
- **Jira:** clave del ticket cuando se cree.

## Resumen

| ID | Sev. | Etapa | Dominio | Hallazgo | Decisión | Jira |
|---|---|---|---|---|---|---|
| HZ-01 | 🔴 Crítico | 0 | CTA/EMP | Las empresas no pueden registrarse con su correo | ✅ DEC-005 | KAN-32 ✅ |
| HZ-02 | 🔴 Crítico | 0 | NOT | Ningún cron está programado | ✅ DEC-052 | KAN-28 ✅, KAN-53 (producción), KAN-29 |
| HZ-03 | 🔴 Crítico | 0 | GEN | Las migraciones no reflejan la base de datos | — | KAN-26 ✅, KAN-53 (producción) |
| HZ-04 | 🟠 Alto | 0 | POS | El estudiante recibe notas internas y datos privados de la empresa | — | KAN-42 ✅ |
| HZ-05 | 🟠 Alto | 0 | CTA | Secretos con valor de respaldo en el código | — | KAN-31 ✅ |
| HZ-06 | 🟠 Alto | 0 | CTA | El código de verificación no limita intentos | ✅ DEC-007 | KAN-52 ✅ |
| HZ-07 | 🟠 Alto | 0 | CTA | Un tercero puede sobrescribir o borrar un registro pendiente | ✅ DEC-074 (se conserva liberar la matrícula o el RFC de un registro vencido) | KAN-32 ✅ |
| HZ-08 | 🟠 Alto | 0 | CTA | Redirección abierta después del login | — | KAN-52 ✅ |
| HZ-09 | 🟠 Alto | 0 | POS | La experiencia agregada en `/perfil` no cuenta para poder postular | ✅ DEC-039 (deja de bloquear; la barra del perfil ya la cuenta) | KAN-51 ✅ |
| HZ-10 | 🟡 Medio | 0 | CTA | El servidor no valida los datos del registro | — | KAN-32 ✅ |
| HZ-11 | 🟡 Medio | 0 | CTA | Login y reactivación sin límite de intentos; se puede saber qué correos existen | ✅ DEC-007, DEC-075 | KAN-52 ✅, KAN-33 ✅ |
| HZ-12 | 🟡 Medio | 0 | VAC | El vencimiento de vacantes es perezoso y hay desfase de zona horaria | ✅ DEC-061, DEC-031 | KAN-27 ✅ |
| HZ-13 | 🟡 Medio | 0 | POS | El servidor exige mensaje al decidir; el formulario no | ✅ DEC-030, DEC-040 | KAN-41 ✅ |
| HZ-14 | 🟡 Medio | 0 | CTA | Bucle de redirecciones con la cookie de registro pendiente | — | KAN-32 ✅ |
| HZ-15 | 🟡 Medio | 0 | POS | La paginación de "Mis postulaciones" deja pestañas vacías | ✅ DEC-041 | KAN-42 ✅ |
| HZ-16 | 🟡 Medio | 0 | POS | El CV se copia completo en cada postulación y viaja al navegador | ✅ DEC-042 | KAN-42 ✅ |
| HZ-17 | ⚪ Bajo | 0 | GEN | Rutas de prueba públicas y archivos sin uso versionados | ✅ DEC-058 (`/tv` se queda; `/test-slide` se retira) | KAN-30 ✅ |
| HZ-18 | ⚪ Bajo | 0 | ADM | Detalles del panel admin (ruta inexistente, pestaña inválida, sin paginación) | ✅ DEC-046 (tarjeta de vacantes) | KAN-47 ✅, KAN-46 ✅ (tarjeta de vacantes), KAN-36 ✅ (modal de cambios) |
| HZ-19 | ⚪ Bajo | 0 | ADM | Permisos de superadmin incompletos y contraseña por defecto del admin | ✅ DEC-048 | KAN-31 ✅, KAN-53 (contraseña en producción), KAN-47 ✅ |
| HZ-20 | ⚪ Bajo | 0 | CTA | La contraseña queda en `sessionStorage` durante el registro | — | KAN-32 ✅ |
| HZ-21 | ⚪ Bajo | 0 | CTA | Configuración valida la matrícula pero no la guarda | ✅ DEC-013 (solo la escuela la corrige) | KAN-35 ✅ |
| HZ-22 | 🟠 Alto | 2 | GEN | El panel del estudiante depende de comunidad y chat | DEC-058 (se define después) | 🟠 en parte (chat apagado por defecto) |
| HZ-23 | 🟠 Alto | 2 | POS | Aceptar a un candidato crea perfiles de comunidad y una invitación de chat | ✅ DEC-037 | KAN-41 ✅ |
| HZ-24 | 🟡 Medio | 2 | GEN | El chat en tiempo real no funciona entre instancias de Vercel | DEC-058 (se define después) | — |
| HZ-25 | 🟡 Medio | 0 | GEN | App móvil no lista para producción y API duplicada expuesta | ✅ DEC-058 (sigue activa) · DEC-064 | KAN-49 |
| HZ-26 | 🟡 Medio | 2 | ADM | Acciones de moderación sin efecto | ✅ DEC-049 · DEC-058 · ✅ DEC-096 | ✅ en parte 2026-12-02, sin ticket (falta avisar a quien reportó) |
| HZ-27 | 🔴 Crítico | 3-4 | POS/EMP | Postulaciones que nunca reciben respuesta | ✅ DEC-019, DEC-023, DEC-026, DEC-031, DEC-033, DEC-084 | KAN-28 ✅, KAN-37 ✅, KAN-50 ✅, KAN-46 ✅ |
| HZ-28 | 🟠 Alto | 3-4 | EMP | Empresa suspendida o rechazada sigue viendo CVs y escribiendo por chat | ✅ DEC-019, DEC-026, DEC-029, DEC-064 | KAN-37 ✅ (el chat sigue en pausa, P-GEN-05) |
| HZ-29 | 🟠 Alto | 3-4 | EMP | Devolver una empresa aprobada a correcciones no pausa sus vacantes | ✅ DEC-019 | KAN-37 ✅ |
| HZ-30 | 🟠 Alto | 3-4 | EMP | Perfil público de empresa visible en cualquier estado | ✅ DEC-027 | KAN-39 ✅ |
| HZ-31 | 🟠 Alto | 3-4 | CTA | La baja del estudiante borra sus postulaciones | ✅ DEC-009 | KAN-34 ✅ |
| HZ-32 | 🟠 Alto | 3-4 | CTA/ADM | No hay desactivación de cuentas ni corte de sesiones | ✅ DEC-007, DEC-011 · pantalla: DEC-045 | KAN-45 ✅ |
| HZ-33 | 🟠 Alto | 3-4 | POS | La reserva de plaza es opaca para ambos lados | ✅ DEC-024 (se retira) | KAN-41 ✅ |
| HZ-34 | 🟡 Medio | 3-4 | ADM | El admin no puede suspender ni rechazar desde REQUIERE_CAMBIOS o SIN_ENVIAR | ✅ DEC-047 | KAN-36 ✅ |
| HZ-35 | 🟡 Medio | 3-4 | EMP | Revisión de CSF frágil y sin aviso | ✅ DEC-016, DEC-020, DEC-022 | KAN-36 ✅ |
| HZ-36 | 🟡 Medio | 3-4 | ADM | Auditoría administrativa incompleta | ✅ DEC-021, DEC-050 | KAN-47 ✅, KAN-38 ✅ (descargas y revisiones de la CSF) |
| HZ-37 | 🟠 Alto | 3-4 | CTA | El borrado de cuentas probablemente falla por relaciones | ✅ DEC-009, DEC-010, DEC-012, DEC-080 | KAN-28 🟠, KAN-34 ✅ |
| HZ-38 | 🟡 Medio | 3-4 | CTA | Los registros sin verificar nunca se eliminan | ✅ DEC-006 | KAN-28 ✅ |
| HZ-39 | 🟡 Medio | 3-4 | CTA | El retorno a la vacante tras registrarse (D-01) funciona a medias | ✅ DEC-008 | KAN-33 ✅ |
| HZ-40 | ⚪ Bajo | 3-4 | POS | Los requisitos para postular contradicen D-03 | ✅ DEC-013, DEC-039 | KAN-35 ✅ (INACTIVO), KAN-51 ✅ |
| HZ-41 | ⚪ Bajo | 3-4 | CTA | El perfil público de un estudiante dado de baja sigue visible | ✅ DEC-009, DEC-069 | KAN-45 ✅ |
| HZ-42 | ⚪ Bajo | 3-4 | VAC | Editar una vacante no exige empresa aprobada | ✅ DEC-034, DEC-035 | KAN-40 ✅ |
| HZ-43 | 🟡 Medio | 3-4 | POS | El estudiante no puede retirarse pasados 5 minutos | ✅ DEC-038 (no se corrige) | — |
| HZ-44 | 🟡 Medio | 3-4 | ADM | La escuela no puede administrar estudiantes ni vacantes | ✅ DEC-045, DEC-046 | KAN-45 ✅ (estudiantes), KAN-46 ✅ (vacantes) |
| HZ-45 | ⚪ Bajo | 0 | GEN | El límite de frecuencia vive en la memoria del servidor y no funciona en Vercel | ✅ DEC-007 | KAN-52 ✅ (login); comunidad ✅ 2026-11-29, sin ticket |
| HZ-46 | 🟠 Alto | 0 | EMP | El perfil público dice "Empresa Verificada" en cualquier estado | ✅ DEC-027 | KAN-39 ✅ |
| HZ-47 | 🟡 Medio | 0 | EMP/VAC | La vacante de un enlace o QR se muestra en cualquier estado con "Postular" | ✅ DEC-027 | KAN-27 ✅, KAN-45 ✅ (comprobado en KAN-37) |
| HZ-48 | ⚪ Bajo | 0 | EMP | Abrir el perfil público crea un perfil de comunidad activo | ✅ DEC-027 | KAN-39 ✅ |
| HZ-49 | 🟡 Medio | 3-4 | GEN | Las direcciones públicas se pueden recorrer (ID reversible o numérico) | ✅ DEC-027 (mitiga) | KAN-39 ✅ (mitigado) |
| HZ-50 | 🟡 Medio | 0 | VAC | Las recomendaciones muestran vacantes de empresas no aprobadas y vencidas | — | KAN-45 ✅ (comprobado en KAN-37) |
| HZ-51 | ⚪ Bajo | 3-4 | EMP | La ubicación cuenta como capturada por valores por defecto | ✅ DEC-028 | KAN-36 ✅ |
| HZ-52 | 🟡 Medio | 3-4 | EMP/CTA | Nadie puede cambiar el nombre comercial ni el correo de una cuenta | ✅ DEC-018, DEC-045 | KAN-38 ✅ |
| HZ-53 | 🟡 Medio | 3-4 | EMP | La CSF no se borra si nunca se envía, su revisión se sobrescribe y no se registra quién la descarga | ✅ DEC-021, DEC-050 | KAN-38 ✅ |
| HZ-54 | ⚪ Bajo | 3-4 | EMP/ADM | Textos de pantalla que contradicen el comportamiento | ✅ DEC-023, DEC-026, DEC-040, DEC-044 | KAN-36 ✅ (rechazo y suspensión), KAN-37 ✅ (suspensión y «Mis Vacantes»), KAN-51 ✅ ("Acerca de"), KAN-41 ✅ (correos y avisos) |
| HZ-55 | ⚪ Bajo | 0 | ADM | El modal "Pedir nuevos cambios" no se cierra al confirmar | — | KAN-36 ✅ |
| HZ-56 | ⚪ Bajo | 0 | GEN | `/test-slide` es una página pública en producción | ✅ DEC-058 (`/test-slide` se retira) | KAN-30 ✅ |
| HZ-57 | ⚪ Bajo | 0 | ADM | Las acciones del admin refrescan una ruta que no existe | — | KAN-47 ✅ |
| HZ-58 | 🟡 Medio | 0 | POS | La lista de candidatos manda el CV completo de cada postulante al navegador | ✅ DEC-042 | KAN-42 ✅ |
| HZ-59 | 🟡 Medio | 2 | GEN | Las estadías se acreditan solas aunque la empresa esté suspendida | DEC-058 (se define después) · DEC-026 | KAN-41 🟠 |
| HZ-60 | ⚪ Bajo | 2 | GEN | Una empresa no aprobada puede comentar y dar "me gusta" en comunidad | DEC-058 (se define después) · DEC-026, DEC-064 | KAN-37 ✅ (la suspendida); lo demás se define después |
| HZ-61 | 🟡 Medio | 2 | POS | Seleccionar a un candidato le crea una experiencia laboral "actual" en su perfil | ✅ DEC-030 · DEC-065 (se elimina la creación automática) | KAN-41 ✅ |
| HZ-62 | 🟡 Medio | 3-4 | VAC/POS | El estudiante ve la vacante actual, no las condiciones con las que postuló | ✅ DEC-034 | KAN-42 ✅ |
| HZ-63 | 🟠 Alto | 0 | GEN | El perfil público de la empresa muestra nombre y foto de estudiantes sin respetar su visibilidad en Internet | DEC-059 (precisión 2026-11-20) | KAN-39 ✅ (la regla para quien tiene sesión es provisional) |
| HZ-64 | 🟠 Alto | 3-4 | POS | La empresa no tiene ningún dato de contacto del estudiante fuera del chat | ✅ DEC-037 | KAN-41 ✅ |
| HZ-65 | 🟠 Alto | 0 | CTA | El borrado definitivo de un estudiante con chat o invitaciones fallaría (duplicado de HZ-37) | DEC-080 | KAN-28 🟠, KAN-34 ✅ |
| HZ-66 | ⚪ Bajo | 0 | POS | Con una postulación cancelada, la vacante muestra "Solicitud Enviada con Éxito" | ✅ DEC-038 | KAN-54 ✅ |
| HZ-67 | ⚪ Bajo | 0 | POS | "Mensaje de la empresa" muestra textos del sistema y del estudiante | ✅ DEC-031 | KAN-42 ✅ |
| HZ-68 | 🟠 Alto | 0 | ADM/NOT | Las consultas del Centro de ayuda no le llegan a nadie | ✅ DEC-056 (límite: precisión del 2026-11-23) | KAN-44 ✅ |
| HZ-69 | ⚪ Bajo | 2 | GEN | Controles de comunidad que no hacen lo que dicen | DEC-049 · DEC-058 · ✅ DEC-097 | ✅ 2026-12-02: «Bloquear» se quitó (DEC-097) |
| HZ-70 | 🟠 Alto | 2 | NOT | Cada mensaje de chat manda un correo, sin límite | P-GEN-05 (chat por definir) · DEC-066 (ZeptoMail) | — |
| HZ-71 | 🟠 Alto | 0 | NOT | Los correos insertan textos de usuarios sin escapar HTML | — | KAN-29 ✅ |
| HZ-72 | 🟡 Medio | 3-4 | NOT | La empresa y el admin no tienen campana | ✅ DEC-053, DEC-055 | KAN-43 ✅ |
| HZ-73 | ⚪ Bajo | 3-4 | NOT | Interruptor de alertas activado por defecto que no hace nada | ✅ DEC-057, DEC-093 | KAN-43 ✅ (el aviso, 2026-11-30) |
| HZ-74 | 🟠 Alto | 0 | GEN | El chat entrega el documento compartido aunque el permiso esté revocado | DEC-058 (se define después) | — |
| HZ-75 | 🟠 Alto | 0 | GEN | El perfil público publica matrícula y CV contra lo que promete | ✅ DEC-059 | KAN-39 ✅ |
| HZ-76 | 🟡 Medio | 0 | GEN | El enlace del perfil público se podría falsificar | — | KAN-39 ✅ |
| HZ-77 | 🟠 Alto | 3-4 | GEN | CV con IA sin límite de uso, sin control de rol y con borrado de datos del perfil | DEC-060, DEC-093 | KAN-48 ✅ (el aviso, 2026-11-30) |
| HZ-78 | 🟡 Medio | 2 | GEN | El reloj no funciona y sus APIs públicas permiten probar códigos | ✅ DEC-058 (se congela) | KAN-30 🟠 |
| HZ-79 | 🟡 Medio | 2 | GEN | Insignias y tarjetas de logro que no reflejan una acreditación real | DEC-058 (se define después) · DEC-065 (sin acreditación automática) | KAN-41 🟠 |
| HZ-80 | ⚪ Bajo | 2 | GEN | Detalles del chat: descarga rota, invitación sin aviso y texto de monitoreo falso | DEC-058 (se define después) | — |
| HZ-81 | 🟡 Medio | 0 | GEN | El generador de CV guarda cualquier archivo como CV | — | KAN-42 ✅ |
| HZ-82 | ⚪ Bajo | 0 | GEN | La portada muestra cifras fijas o que incluyen cuentas sin verificar | ✅ DEC-086 | ✅ 2026-11-25, sin ticket (la portada ya no muestra cifras inventadas ni conteos) |
| HZ-83 | ⚪ Bajo | 2 | GEN | El catálogo de frases de testimonios podría estar vacío | DEC-058 (se define después) | — |
| HZ-84 | 🟡 Medio | 0 | CTA | El login acepta cualquier valor de `tipo` y deja entrar a cualquier rol | — | KAN-52 ✅ |
| HZ-85 | ⚪ Bajo | 0 | POS | El aviso de estadía solo lo exige el navegador | ✅ DEC-044, DEC-064 | KAN-51 ✅ |
| HZ-86 | ⚪ Bajo | 0 | EMP | Una prueba de integración de la cola de correos falla siempre | — | ✅ ya pasa (2026-11-24) |
| HZ-87 | 🟡 Medio | 0 | NOT | Sin `RESEND_API_KEY`, `npm run build` falla y la tarea diaria no corre | — | KAN-29 ✅ |
| HZ-88 | ⚪ Bajo | 0 | VAC | Al editar una vacante, el formulario no deja acortar la fecha límite y el servidor sí | ✅ PM 2026-11-09 | KAN-40 ✅ |
| HZ-89 | 🟡 Medio | 0 | CTA | El aviso de baja dice "tienes hasta el X", pero la cuenta se borra en la madrugada del día X | DEC-081 | KAN-34 ✅ |
| HZ-90 | ⚪ Bajo | 0 | POS | El mensaje de reserva de plaza muestra solo la fecha, aunque vence a una hora exacta | DEC-024 | KAN-41 ✅ |
| HZ-91 | ⚪ Bajo | 2 | GEN | La acreditación de experiencias compara fechas de calendario con instantes | DEC-058 (se define después) | — |
| HZ-92 | ⚪ Bajo | 0 | GEN | Las APIs JSON devuelven `fecha_limite` como instante a las 00:00Z | — | KAN-49 |
| HZ-93 | 🟡 Medio | 0 | CTA | Cualquiera puede agotar los reenvíos del código de un registro pendiente sabiendo su correo | — | KAN-52 ✅ |
| HZ-94 | ⚪ Bajo | 0 | CTA | Dos acciones del registro revelan si un correo es de empresa o tiene un registro pendiente | — | KAN-52 ✅ |
| HZ-95 | ⚪ Bajo | 0 | CTA | Un enlace con `?email=` pone a cualquiera en la pantalla del código de otro correo | — | KAN-52 ✅ |
| HZ-96 | 🟡 Medio | 0 | EMP | El registro de empresa crea la cuenta antes de enviar el código y falla si el envío falla | ✅ PM 2026-11-23 (sin código no hay cuenta) | KAN-29 ✅ |
| HZ-97 | 🟡 Medio | 0 | CTA | Alguien puede registrar el correo de otra persona con su propia contraseña | ✅ DEC-079 | KAN-52 ✅ |
| HZ-98 | ⚪ Bajo | 0 | CTA | Cambiar la contraseña y darse de baja revisan la contraseña sin límite de intentos | — | ✅ 2026-11-30, sin ticket |
| HZ-99 | 🟡 Medio | 2 | GEN | Los mensajes del chat mandan el documento completo al navegador | — | KAN-45 ✅ |
| HZ-100 | 🟡 Medio | 0 | CTA | Al volver al paso 2 del registro, «Continuar» crea la cuenta sin mostrar el paso 3 | — | KAN-54 ✅ |
| HZ-101 | 🟡 Medio | 0 | POS | En una vacante de estadía, el modal para postularse no cabe en la pantalla y no se desplaza | — | KAN-54 ✅ |
| HZ-102 | ⚪ Bajo | 0 | CTA | El panel del estudiante falla una vez si su perfil llega al 100 % sin marcarse | — | KAN-51 ✅ |
| HZ-103 | ⚪ Bajo | 3-4 | POS | El CV que genera Joby lleva el correo del estudiante, así que la empresa lo ve antes de seleccionarlo | ✅ DEC-037 (precisión 2026-11-12) | KAN-42 ✅ |
| HZ-104 | 🟡 Medio | 0 | GEN | Un interbloqueo en una escritura de Prisma no se reintenta, y cerrar una vacante puede cruzarse con la baja o la desactivación de un candidato | — | ✅ 2026-11-30, sin ticket (se reintenta) |
| HZ-105 | ⚪ Bajo | latente | EMP/ADM | Si algún día se borra una empresa, su bitácora y su cola conservarían los correos y nombres de sus responsables | — | ⏸️ 2026-11-30: aplica cuando exista la baja de empresas (anotado en RN-CTA-13) |
| HZ-106 | ⚪ Bajo | 2 | GEN | El aviso de una solicitud de seguimiento enlaza a un perfil que no existe | ✅ DEC-097 | ⚫ Retirado 2026-12-02: ya no hay solicitudes (DEC-097) |
| HZ-107 | ⚪ Bajo | 0 | GEN | En `/p`, una experiencia en una empresa de Joby dice «Empresa externa» | — | KAN-39 ✅ |
| HZ-108 | 🟡 Medio | 2 | GEN | Se puede publicar en el muro una experiencia sin confirmar o rechazada | — (comunidad, DEC-058) | — |
| HZ-109 | ⚪ Bajo | 2 | GEN | El interruptor de comunidad de la app borra la presentación y las propuestas | — (comunidad, DEC-058) | ✅ 2026-11-29, sin ticket |
| HZ-110 | ⚪ Bajo | 0 | POS | El vencimiento de reservas de plaza quedó sin uso | ✅ DEC-024 (sin plazas) | ✅ 2026-11-30, sin ticket (queda el modelo) |
| HZ-111 | ⚪ Bajo | 0 | CTA | El script del primer superadmin guarda el correo sin normalizar | — | KAN-47 ✅ |
| HZ-112 | 🟡 Medio | 0 | VAC/NOT | El enlace «Revisar candidatos» del recordatorio no abre la vacante | — | KAN-43 ✅ |
| HZ-113 | 🟡 Medio | 0 | GEN | En Vercel, un archivo de más de 4.5 MB truena con un error técnico | P-GEN-06 | ✅ (arreglo previo a producción) |
| HZ-114 | ⚪ Bajo | 2 | GEN | El estudiante no puede pedirle a una empresa que confirme su experiencia | — (insignias, DEC-058) | — |
| HZ-115 | 🟠 Alto | 0 | EMP | Una empresa recién registrada no puede subir su primera foto de instalaciones | — | ✅ 2026-11-28, sin ticket |
| HZ-116 | ⚪ Bajo | 0 | ADM | Al guardar su nombre por primera vez, el panel del admin se queda en «Guardando...» | — | ✅ 2026-11-28, sin ticket |
| HZ-117 | ⚪ Bajo | 0 | VAC | Algunas pantallas muestran valores internos («TIEMPO_COMPLETO», «HIBRIDO») en vez de su nombre | — | ✅ 2026-11-29, sin ticket |
| HZ-118 | ⚪ Bajo | 0 | VAC | En `/vacantes`, «Publicada» dice el día siguiente a partir de las 19:00 de Chetumal | — | ✅ 2026-11-30, sin ticket |
| HZ-119 | ⚪ Bajo | 0 | GEN | El panel de `/login` y el formulario de experiencia prometen cosas que Joby no hace | — (criterio de DEC-086) | ✅ 2026-11-30, sin ticket |
| HZ-120 | ⚪ Bajo | 0 | POS | El contador de «Mis Postulaciones» causa un error de hidratación de React | — | ✅ 2026-11-28, sin ticket |
| HZ-121 | 🟠 Alto | 0 | CTA | Desde el Magic Resume, un estudiante puede cambiar los proyectos, la educación y las experiencias de otro | — | ✅ 2026-11-29, sin ticket |
| HZ-122 | ⚪ Bajo | 0 | CTA | Los nombres que empiezan con acento se guardan mal («Luis Ángel» queda «Luis ÁNgel») | — | ✅ 2026-11-30, sin ticket |
| HZ-123 | ⚪ Bajo | 0 | CTA | Las habilidades pierden sus mayúsculas al guardar el perfil («TypeScript» queda «Typescript») | ✅ DEC-089 | ✅ 2026-11-29, sin ticket |
| HZ-124 | 🟡 Medio | 0 | CTA | El Magic Resume no incluye las experiencias que el estudiante captura hoy | — | ✅ 2026-11-30, sin ticket |
| HZ-125 | 🟡 Medio | 0 | GEN | El perfil del estudiante y el panel de empresa se desacomodan entre 1024 y 1600 px | — | ✅ 2026-11-29, sin ticket |
| HZ-126 | ⚪ Bajo | 0 | NOT | La campana no se actualiza al marcar avisos en la página y no explica su número | ✅ DEC-068 | ✅ 2026-11-29, sin ticket |
| HZ-127 | 🟡 Medio | 0 | VAC | «Ver convocatoria», «Búsqueda rápida» y «Compartir» llevan o dicen algo equivocado | — | ✅ 2026-11-29, sin ticket |
| HZ-128 | ⚪ Bajo | 0 | GEN | `/comunidad` y `/empresa/vacantes` a veces avisan de un desfase de hidratación en desarrollo | — | ✅ 2026-11-30, sin ticket (solo en desarrollo) |
| HZ-129 | 🟡 Medio | 2 | GEN | El muro no muestra lo recién publicado hasta recargar la página | — (comunidad, DEC-058) | ✅ 2026-11-29, sin ticket |
| HZ-130 | ⚪ Bajo | 2 | GEN | «Seguir» a una empresa dice algo falso, aparece sin sesión y no recarga su perfil | ✅ DEC-097 | ⚫ Retirado 2026-12-02: ya no se sigue a empresas (DEC-097) |
| HZ-131 | ⚪ Bajo | 2 | GEN | Los avisos de comunidad llevan a una empresa a `/comunidad`, que es del estudiante | — (comunidad, DEC-058) | ✅ 2026-11-29, sin ticket |
| HZ-132 | 🟡 Medio | 0 | ADM | Una empresa desactivada parece aprobada y activa en el panel, y «Empresas Activas» la cuenta | ✅ DEC-091 | ✅ 2026-11-29, sin ticket |
| HZ-133 | 🟡 Medio | 2 | VAC | `/vacantes` pesa 298 KB porque lleva cada logo en base64 dos veces, y alguna vez no hidrató | P-GEN-06 (manejo de archivos) | ✅ 2026-11-30 en las imágenes de la empresa, sin ticket (quedan las fotos de estudiantes) |
| HZ-134 | ⚪ Bajo | 0 | CTA | Quien cierra el aviso de postular sin entrar vuelve a esa vacante al iniciar sesión después desde la portada | ✅ DEC-093 | ✅ 2026-11-30, sin ticket |
| HZ-135 | 🟡 Medio | 0 | GEN | La barra inferior de la app no quedaba fija: sus clases `m-*` no estaban definidas | ✅ DEC-095 | ✅ 2026-12-01, sin ticket |
| HZ-136 | 🟠 Alto | 0 | GEN | Borrar una respuesta en la comunidad borraba el hilo completo, con comentarios de otros | ✅ DEC-096 | ✅ 2026-12-02, sin ticket |
| HZ-137 | ⚪ Bajo | 0 | GEN | La respuesta recién enviada a un comentario se veía dos veces | ✅ DEC-096 | ✅ 2026-12-02, sin ticket |
| HZ-138 | 🟡 Medio | 0 | GEN | La paginación de la comunidad se saltaba un elemento por página y «Ver más respuestas» repetía las visibles | ✅ DEC-096 | ✅ 2026-12-02, sin ticket |
| HZ-139 | ⚪ Bajo | 0 | GEN | En la app, «Reportar» y «Eliminar» de los comentarios quedaban fuera de la pantalla | ✅ DEC-096 | ✅ 2026-12-02, sin ticket |
| HZ-140 | 🟡 Medio | 0 | GEN | En la app, lo último de Comunidad, Perfil y Configuración quedaba debajo de la barra inferior | ✅ DEC-095 · DEC-096 | ✅ 2026-12-02, sin ticket |

---

## Etapa 0 · Estabilizar (no requieren nuevas decisiones)

### HZ-01 · Las empresas no pueden registrarse con su correo
- **Severidad:** 🔴 Crítico · **Verificado (ejecutado)**
- **Evidencia:** `src/app/registro/page.tsx:205` llama a `verificarCorreoDisponibleRegistro`, que desde
  el commit `59604ad` (2026-09-27) valida `@utchetumal.edu.mx` (`src/actions/registro.ts:244-247`).
  Con `rh@acme.com`, `contacto@hotelxcaret.com.mx` y `empresa@gmail.com` responde
  `"Debes usar tu correo institucional"`. Está en producción desde ~2026-10-07.
- **Impacto:** ninguna empresa nueva puede registrarse desde la web.
- **Ticket:** `[HZ-01] El registro de empresa vuelve a aceptar correos de cualquier dominio`
- **Resuelto (2026-11-03, KAN-32):** el paso 1 de la empresa y el servidor aceptan cualquier correo válido (`correoSchema` en `src/lib/registro/esquemas.ts`), y los estudiantes siguen necesitando `@utchetumal.edu.mx`.

### HZ-02 · Ningún cron está programado
- **Severidad:** 🔴 Crítico · **Verificado** (en el repositorio; ❓ confirmar que no hay un programador externo)
- **Evidencia:** no existe `vercel.json` en todo el historial, ni CI. Solo `/api/cron/process-outbox`
  invoca la cola, los cierres por lotes y el vencimiento de reservas.
- **Impacto:** no salen los correos del flujo; la empresa no recibe aviso de postulación nueva
  (`outboxProcessor.ts:82-98`); "concluir selección" y "cupo cubierto" nunca rechazan a los pendientes;
  las cuentas dadas de baja nunca se borran.
- **Más detalles (2026-10-21):** `process-outbox` corre en paralelo tres trabajos con tope de 25 cada
  uno (correos, postulaciones de una sola vacante y reservas; `process-outbox/route.ts:17-21`,
  `procesarCierreVacante.ts:246`); con una corrida diaria saldrían 25 correos al día. `cleanup-users`
  procesa todo, pero el primer error corta el lote (`cleanup-users/route.ts:34-64`). Ningún código
  envía un correo de la cola justo después de encolarlo.
- **Decisión:** DEC-052: correos al momento con `after()` y la cola solo para reintentos; una tarea
  diaria (Vercel Cron) para lo programado (RN-NOT-09).
- **Ticket:** `[HZ-02] Enviar los correos al momento y programar la tarea diaria`
- **Resuelto en parte (2026-11-03, KAN-28):** `vercel.json` programa `/api/cron/diaria` a las 06:00 UTC,
  que reemplaza a `process-outbox` y `cleanup-users`, procesa todo por lotes sin el tope de 25 y aísla
  los errores por elemento y por trabajo; falta que los correos salgan al momento (KAN-29).
- **Resuelto (2026-11-23, KAN-29):** cada correo que una acción guarda en la cola sale justo después de responder
  (`enviarCorreosAlMomento`, con `after()`); la tarea diaria solo reintenta lo que falló.

### HZ-03 · Las migraciones no reflejan la base de datos
- **Severidad:** 🔴 Crítico · **Verificado**
- **Evidencia:** ninguna migración crea `Postulacion`, `PostulacionEvento`, `Notificacion`,
  `OutboxEvento`, `AsignacionPlaza`, `TrabajoCierre` ni `PasswordResetToken`; columnas como
  `verifiedAt`, `scheduledDeletionAt`, `numPosiciones`, `procesoConcluidoAt` o `editableHasta` no
  aparecen en ninguna. El `README.md` indica usar `prisma db push`. Existe un SQL manual suelto
  (`prisma/migrations/manual_estatus_vacante.sql`).
- **Ampliación (2026-10-20):** en total 26 modelos no tienen `CREATE TABLE` (además de los anteriores:
  `ExperienciaEstudiante`, `TestimonioEmpresa`, `SolicitudContacto`, `Conversacion`, `Mensaje`,
  `ComentarioPublicacion`, `Subscription`, `AIUsageLog`, entre otros); `Notificacion`, `Conversacion` y
  `ComentarioPublicacion` reciben `ALTER` sin haberse creado; `Empresa.banner_url` no tiene migración; y
  `Publicacion.empresaId` es `NOT NULL` en la migración pero opcional en el esquema. No hay usuarios en
  producción (2026-10-20), lo que facilita generar una migración base.
- **Impacto:** no se puede recrear la base desde cero ni saber si producción coincide con el código.
- **Ticket:** `[HZ-03] Generar una migración base (baseline) contra la base de producción y dejar de usar db push`
- **Resuelto en parte (2026-11-03, KAN-26):** las 11 migraciones y el SQL manual se reemplazaron por
  `20261103000000_migracion_base`, que crea las 48 tablas en una base vacía y coincide con el esquema
  (`migrate diff` sin diferencias). Conserva 3 restricciones CHECK de la migración de comunidad; la de
  `Reporte` se quitó porque impedía reportar comentarios y testimonios. El README ya no usa `db push`.
  Falta el paso de producción, que hace el PM: comparar producción con el esquema y marcar la migración
  base como aplicada (`migrate resolve --applied`).

### HZ-04 · El estudiante recibe notas internas y datos privados de la empresa
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `src/app/(dashboard)/mis-postulaciones/page.tsx:61-73` incluye `empresa: true` y los
  eventos completos (con `notaInterna`) y los pasa sin filtrar a `PostulacionCard` (`"use client"`).
- **Impacto:** el navegador del estudiante recibe RFC, teléfono, motivo de suspensión de la empresa y
  las notas que la empresa escribió "solo para ella".
- **Ticket:** `[HZ-04] Mis postulaciones envía al cliente solo los campos necesarios`
- **Resuelto (KAN-42):** «Mis postulaciones» lee solo lo que muestra cada tarjeta
  (`SELECT_TARJETA_POSTULACION`, `aTarjetaPostulacion`): sin notas internas, sin datos privados de la empresa,
  sin el CV ni la copia completa del perfil. Del historial llega solo el último mensaje de la empresa o de
  Joby.

### HZ-05 · Secretos con valor de respaldo en el código
- **Severidad:** 🟠 Alto · **Verificado** (❓ confirmar las variables en Vercel)
- **Evidencia:** `src/lib/session.ts:5`, `src/lib/utils/encryption.ts:4`,
  `src/lib/intentPostulacion.ts:4-7`.
- **Impacto:** si falta `SESSION_SECRET` en producción, cualquiera puede fabricar una sesión, incluida
  la de un admin.
- **Ticket:** `[HZ-05] La aplicación falla al arrancar si faltan secretos obligatorios`
- **Resuelto (2026-11-03, KAN-31):** las tres claves son obligatorias siempre y sin valor de respaldo
  (`src/lib/env.ts`, `next.config.ts`, `src/instrumentation.ts`): sin una, `npm run dev`, `build` y
  `start` se detienen nombrándola, y `ENCRYPTION_KEY` debe tener 32 caracteres; antes de fusionar, el
  PM confirma que las tres existen en Vercel (Production y Preview).

### HZ-06 · El código de verificación no limita intentos
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `src/actions/auth.ts:135-160` y `src/app/api/v1/auth/verify-otp/route.ts` no cuentan
  fallos; iniciar sesión con el código vencido reinicia el contador de reenvíos (`auth.ts:64-74`).
- **Impacto:** se puede adivinar el código de 6 dígitos y saltarse la verificación del correo
  institucional.
- **Ticket:** `[HZ-06] Limitar intentos fallidos del código de verificación`
- **Resuelto (2026-11-04, KAN-52):** el código deja de servir al quinto intento fallido. Cada intento se cuenta antes de comparar (`User.intentos_otp_fallidos`), así que ni en paralelo pasan más de 5, y el login ya no reinicia el código ni la espera de reenvío (`src/lib/registro/codigoVerificacion.ts`). Igual en `/api/v1/auth/verify-otp`.

### HZ-07 · Un tercero puede sobrescribir o borrar un registro pendiente
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `registro.ts:73-101` y `registroEmpresa.ts:53-80` actualizan la contraseña de un
  registro sin verificar; `registro.ts:56-65` borra el registro indicado en `correoAnterior` sin
  autenticación; `auth.ts:354-384` permite borrar registros pendientes.
- **Impacto:** cuando la víctima verifica su correo, la cuenta queda con la contraseña del atacante.
  Además, si alguien escribe la matrícula o el RFC de un registro pendiente con el código vigente, se
  le manda a verificar el correo del otro, que aparece en la dirección (`registro.ts:147-149`,
  `registroEmpresa.ts:127-129`).
- **Decisión:** DEC-074 (nadie más modifica ni cancela un registro pendiente; se conserva, como hoy,
  que un registro con el código vencido libere su matrícula o RFC, `registro.ts:139-145`).
- **Ticket:** `[HZ-07] Proteger los registros pendientes contra modificaciones de terceros`
- **Resuelto (2026-11-03, KAN-32):** registrarse con el correo de un pendiente ya no lo modifica, se quitaron `correoAnterior` y `cancelarRegistroPendienteAction`, y con el código vigente la matrícula o el RFC de otro registro dan un aviso neutro (texto provisional, por confirmar con el PM) sin reenviar el código ni mostrar el otro correo.

### HZ-08 · Redirección abierta después del login
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `src/app/login/page.tsx:53,79` hace `router.push(redirect)` sin validar; igual en
  `OTPClient.tsx:156`.
- **Impacto:** un enlace de login puede llevar a un sitio falso justo después de autenticarse.
- **Ticket:** `[HZ-08] Aceptar solo rutas internas en el parámetro redirect`
- **Resuelto (2026-11-04, KAN-52):** `/login` y la pantalla del código solo siguen rutas que empiezan con una sola "/" y no salen de Joby (`src/lib/rutaInterna.ts`). Cualquier otra lleva al inicio del rol.

### HZ-09 · La experiencia agregada en `/perfil` no cuenta para poder postular
- **Severidad:** 🟠 Alto · **Verificado en código** (efecto en pantalla no probado)
- **Evidencia:** `src/lib/perfilEstudiante.ts:65` cuenta `experiencias` (modelo anterior) o
  `proyectos`. `/perfil` edita el modelo nuevo (`SeccionExperiencias` → `actions/experiencias/gestion`);
  el editor del modelo anterior (`ListaExperiencias`) ya no se usa.
- **Impacto:** un estudiante que agrega experiencia y no tiene proyectos se queda en 90 % y no puede
  postular, salvo que ya hubiera llegado al 100 % antes.
- **Ticket:** `[HZ-09] Contar la experiencia del modelo actual en el avance del perfil` (DEC-039: ya no
  bloquea la postulación; queda el indicador del perfil)
- **Resuelto (2026-11-05, KAN-51):** postular ya no depende del 100 % (RN-POS-02), y la barra suma el 10 %
  con las experiencias del perfil (`experienciasAcreditadas`), además de las del modelo anterior y los
  proyectos.

### HZ-10 · El servidor no valida los datos del registro
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `registro.ts:32-53` solo valida términos y correo; `registroEmpresa.ts` no usa zod ni
  normaliza el correo; el login no normaliza mayúsculas (`auth.ts:23`).
- **Impacto:** se aceptan contraseñas de 1 carácter, matrículas inválidas o estatus `INACTIVO`; un
  correo con mayúsculas falla al iniciar sesión.
- **Ticket:** `[HZ-10] Validar con zod en servidor el registro de estudiante y empresa`
- **Resuelto (2026-11-03, KAN-32):** el registro de estudiante y de empresa valida con los esquemas zod de `src/lib/registro/esquemas.ts`, los mismos del formulario, y el login de la web y de `/api/v1` busca el correo en minúsculas.

### HZ-11 · Login y reactivación sin límite de intentos; enumeración de cuentas
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `auth.ts:31-39` revisa el rol antes que la contraseña; `auth.ts:306` (reactivar) y
  `recovery.ts:49-53` delatan si un correo existe; `src/lib/rateLimit.ts` solo se usa en comunidad (se borró el
  2026-11-29: HZ-45).
- **Decisión:** DEC-007 (límites de intentos) y DEC-075 (la contraseña se revisa antes que el acceso;
  el aviso de acceso equivocado solo sale con la contraseña correcta).
- **Ticket:** `[HZ-11] Limitar intentos de login y unificar mensajes de error`
- **Resuelto en el login (2026-11-04, KAN-52):** la contraseña se revisa antes que el acceso, y con un correo inexistente se compara contra un hash de relleno. El login de la web y de la app y "Reactivar cuenta" dicen "Credenciales incorrectas." y tienen el límite de dos niveles en la base (`src/lib/auth/credenciales.ts`, `limiteIntentos.ts`). Falta el mensaje de recuperación (`recovery.ts`), que es de KAN-33.
- **Resuelto en la recuperación (2026-11-05, KAN-33):** pedir el enlace en la web y en la app (`src/lib/auth/recuperacion.ts`) responde siempre «Si el correo está registrado, recibirás un enlace de recuperación. Si no te llega en unos minutos, revisa tu carpeta de spam o vuelve a intentarlo.», exista o no el correo, aunque se haya pedido hace menos de 2 minutos o el correo no haya salido (PM, 2026-11-05). La búsqueda del correo y el envío corren después de responder (`after`), así que la respuesta también tarda lo mismo. «Reenviar correo de recuperación» ya no dice que se envió un enlace nuevo.

### HZ-12 · Vencimiento perezoso y desfase de zona horaria
- **Severidad:** 🟡 Medio · **Verificado** (el desfase depende de la zona del servidor)
- **Evidencia:** `sincronizarVacantesVencidas` solo se llama desde
  `src/app/empresa/(dashboard)/vacantes/page.tsx:40`; el catálogo compara `fecha_limite >= now`
  (`inicio/page.tsx:77`, `api/vacantes/route.ts:54`) y postular usa el día completo
  (`vacanteEstatus.ts:16-21`).
- **Decisión:** DEC-061 (hora de Chetumal; la fecha límite incluye el día completo) y DEC-031 (la
  tarea diaria marca las vacantes vencidas).
- **Ticket:** `[HZ-12] Calcular el vencimiento de vacantes con una sola regla de fecha`
- **Resuelto (2026-11-03, KAN-27):** el catálogo, el inicio, `GET /api/vacantes`, el botón y la acción de
  postular, el vencimiento al abrir `/empresa/vacantes` y la tarea diaria (KAN-28) deciden con una sola
  regla en hora de Chetumal (`src/lib/fechasChetumal.ts`): la vacante recibe postulaciones hasta las
  23:59:59 de su fecha límite.

### HZ-13 · El servidor exige mensaje al decidir; el formulario no
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `postulaciones.ts:549` exige mensaje; `ModalCambiarEstatusCandidato.tsx:81` envía
  `undefined` si está vacío.
- **Impacto:** la empresa ve un error al rechazar sin escribir mensaje.
- **Ticket:** `[HZ-13] Alinear formulario y servidor sobre el mensaje al candidato` (regla: DEC-030, DEC-040)
- **Resuelto (KAN-41):** el mensaje solo es obligatorio al seleccionar; en «En revisión» y «Rechazar» es opcional
  y Joby envía el texto predeterminado (RN-POS-11). El modal marca «(obligatorio)» u «(opcional)».

### HZ-14 · Bucle de redirecciones con la cookie de registro pendiente
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** `src/middleware.ts:9-31` con `verificar-correo/page.tsx:43-45`.
- **Impacto:** si la cookie apunta a un correo ya verificado o inexistente, `/`, `/login` y `/registro`
  rebotan durante 15 minutos.
- **Ticket:** `[HZ-14] Limpiar la cookie de registro pendiente cuando ya no aplica`
- **Resuelto (2026-11-03, KAN-32):** si la cookie apunta a un correo que no existe o ya está verificado, `/verificar-correo/limpiar` la borra y regresa a `/`, `/login` o `/registro`.

### HZ-15 · La paginación de "Mis postulaciones" deja pestañas vacías
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** `mis-postulaciones/page.tsx:56-108` toma 21 registros y filtra después en memoria.
- **Ticket:** `[HZ-15] Filtrar y paginar Mis postulaciones en la consulta`
- **Resuelto (KAN-42):** el filtro de cada pestaña va en la consulta (`filtroPestanaPostulaciones`); «Todas»
  deja fuera las terminadas hace más de 30 días y su conteo usa el mismo filtro.

### HZ-16 · El CV se copia completo en cada postulación y viaja al navegador
- **Severidad:** 🟡 Medio · **Sospecha de impacto** (no medido)
- **Evidencia:** `cv_url_snapshot` guarda el CV en base64 (hasta 5 MB) y se envía a componentes
  cliente en la tabla de candidatos y en "Mis postulaciones".
- **Ticket:** `[HZ-16] Servir el CV de la postulación por enlace, no incrustado` (DEC-042)
- **Relacionado:** HZ-58 (lista de candidatos), que es el mismo efecto del lado de la empresa.
- **Resuelto (KAN-42):** cada PDF es una fila de `ArchivoCV` (una vez por estudiante y contenido) y la
  postulación lo referencia; se abre por `/api/cv/postulacion/[id]`. La migración `kan42_cv_una_sola_vez`
  movió los CV y quitó `cv_url_snapshot`.

### HZ-17 · Rutas de prueba públicas y archivos sin uso
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `/test-slide` y `/tv` son públicas; versionados sin uso: `scripts/check-500.js`,
  `scratch/test_parser.js`, `scratch/test_worker.js`, `dummy.pdf`, `empresa.sql` (vacío),
  `opencode.json`, `skills-lock.json`.
- **Decisión:** DEC-058: `/tv` se queda como pantalla del campus; `/test-slide` se retira.
- **Ticket:** `[HZ-17] Retirar rutas de prueba y archivos sin uso`
- **Resuelto (2026-11-03, KAN-30):** se borraron `/test-slide`, `scripts/check-500.js`,
  `scratch/test_parser.js`, `scratch/test_worker.js`, `dummy.pdf` y `empresa.sql`; `/tv` se queda, y
  `opencode.json` y `skills-lock.json` también, porque configuran herramientas del equipo.

### HZ-18 · Detalles del panel admin
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `revalidatePath("/admin/dashboard")` apunta a una ruta inexistente (detalle en HZ-57); una pestaña
  inválida en `/admin/empresas` provoca un error; la lista no se pagina
  (`admin/(dashboard)/empresas/page.tsx:18-33`).
- **Más detalles (2026-10-21):**
  - "Vacantes Activas" del Dashboard enlaza a `#` y cuenta vacantes ABIERTA sin revisar empresa
    aprobada ni fecha vigente, así que no coincide con lo que ve el estudiante
    (`admin/(dashboard)/page.tsx:20,74`; `src/app/vacantes/page.tsx:67-73`). DEC-046 la conecta a la
    lista de vacantes.
  - No hay pestaña ni tarjeta para empresas SIN_ENVIAR (`empresas/page.tsx:36-43`).
  - El modal "Pedir nuevos cambios" no se cierra al terminar: es HZ-55.
  - El "Volver" de `/perfil-estudiante-snapshot/[id]` lleva a `/admin/vacantes`, que no existe
    (`:78`).
- **Ticket:** `[HZ-18] Corregir revalidación, pestañas y paginación del panel admin`
- **Resuelto (2026-11-22, KAN-47):**
  - las acciones refrescan `/admin`, `/admin/empresas` y la ficha (HZ-57);
  - una pestaña desconocida muestra «Todas»;
  - hay pestaña «Sin enviar» y su tarjeta en el Dashboard;
  - la lista se pagina de 20 en 20.
  - La tarjeta «Vacantes Activas» y `/admin/vacantes` son de KAN-46, y el modal de cambios, de KAN-36 (HZ-55). Desde
    KAN-47 el admin ya no abre el expediente de una postulación (DEC-045), así que su «Volver» ya no existe.

### HZ-19 · Permisos de superadmin incompletos y contraseña por defecto
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `/admin/configuracion` no usa `puedeAcceder`; `src/scripts/seed-admin.ts:8` usa
  `AdminUtch2026` si no se define `ADMIN_PASSWORD`.
- **Más detalles (2026-10-21):**
  - `prisma/seed.ts:43-62` crea el mismo superadmin con la contraseña fija `AdminUtch2026`.
  - Ambos scripts solo crean superadmins (`esSuperAdmin: true`) y `seed-admin.ts:42` imprime la
    contraseña.
  - Un admin normal entra a "Personal y Config" con el botón "Configurar sistema" del Dashboard
    (`admin/(dashboard)/page.tsx:117`) y ve la lista de admins con su correo
    (`configuracion/page.tsx:17-20,54-70`).
  - No hay forma de crear un admin normal ni de quitarle el acceso a un admin.
- **Decisión:** DEC-048.
- **Ticket:** `[HZ-19] Aplicar permisos de superadmin en configuración y quitar la contraseña por defecto`
- **Resuelto en parte (2026-11-03, KAN-31):** ya no hay contraseña por defecto: `seed-admin.ts` exige
  `ADMIN_EMAIL` y `ADMIN_PASSWORD` y no la muestra, y `prisma/seed.ts` usa `ADMIN_PASSWORD`; los
  permisos de "Personal y Config", el alta y la baja de admins siguen en KAN-47.
- **Resuelto (2026-11-22, KAN-47):**
  - «Personal y Config» revisa en el servidor que sea superadmin; «Configurar sistema» solo lo ve el superadmin;
  - el superadmin crea admins con un enlace para crear su contraseña y los desactiva o reactiva
    (`src/lib/admins/personal.ts`);
  - el script queda solo para el primer superadmin. Cambiar su contraseña en producción va en el 28.

### HZ-20 · La contraseña queda en `sessionStorage` durante el registro
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `src/app/registro/page.tsx:274,309`.
- **Ticket:** `[HZ-20] No guardar la contraseña en el almacenamiento del navegador`
- **Resuelto (2026-11-03, KAN-32):** el borrador del formulario en `sessionStorage` ya no guarda la contraseña y se limpia el que dejó una versión anterior.

### HZ-21 · Configuración valida la matrícula pero no la guarda
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `src/actions/perfil/cuenta.ts:24-52` frente a `:83-88`.
- **Decisión:** DEC-013: el estudiante no cambia su matrícula; solo la escuela la corrige (RN-ADM-09).
- **Ticket:** `[HZ-21] Quitar la edición de matrícula del formulario de configuración`
- **Resuelto (2026-11-05, KAN-35):** `actualizarConfiguracionEstudiante` ya no recibe ni revisa la
  matrícula; la corrige la escuela desde la ficha del estudiante (RN-CTA-20).

### HZ-25 · App móvil no lista para producción y API duplicada expuesta
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `capacitor.config.json` apunta a `http://localhost:3000`; `/m/*` y `/api/v1/*` están
  desplegadas; `api/v1/auth/login` reimplementa el login; la API no expone reservas.
- **Más detalles (2026-10-21):**
  - `api/v1/auth/login` entrega sesión también a empresas y admins (`route.ts:12,41-58,103`); la app
    solo debería ser para estudiantes.
  - `api/v1` también duplica verificar y reenviar el código y recuperar la contraseña, sin límite de
    intentos.
  - La app no compila desde el repositorio (falta `@capacitor/android` y `@capacitor/cli`), no hay
    versión iOS ni build de tienda; la cookie `joby_native` no la lee nadie; el README describe
    endpoints que no existen.
  - La app solo tiene comunidad, chat, perfil de solo lectura y ajustes; al entrar lleva a la comunidad.
- **Decisión:** DEC-058: la app y `/api/v1` siguen activas en el MVP. En `/api/v1` rigen las mismas
  reglas del núcleo y restricciones por estado que en la web (DEC-064).
- **Ticket:** `[HZ-25] Restringir /api/v1 a estudiantes y dejar la app lista para compilar`

### HZ-45 · El límite de frecuencia vive en la memoria del servidor
- **Severidad:** ⚪ Bajo · **Verificado en código** (el efecto en Vercel es el esperado; no se probó)
- **Evidencia:** `src/lib/rateLimit.ts` guarda los contadores en un `Map` en memoria. En Vercel cada
  instancia tiene su propia memoria y se reinicia, así que el límite no se aplica de forma fiable.
  Hoy solo lo usa comunidad.
- **Impacto:** no sirve como base para el límite de login (RN-CTA-18), que debe guardar sus
  contadores en la base de datos.
- **Decisión:** DEC-007 (límite de login en dos niveles, RN-CTA-18).
- **Ticket:** `[HZ-45] Guardar los límites de frecuencia en la base de datos`
- **Resuelto para el login (2026-11-04, KAN-52):** los contadores del login viven en la tabla `ContadorIntentos`, con una sola sentencia atómica por fallo, y la tarea diaria borra los vencidos. El Centro de ayuda puede usar la misma tabla (KAN-44). Comunidad sigue con `src/lib/rateLimit.ts` en memoria porque se define después (DEC-058).
- **Resuelto para comunidad (2026-11-29, sin ticket):** `src/lib/comunidad/limiteFrecuencia.ts` cuenta en la misma tabla, con una
  clave por acción y usuario y los mismos números por minuto (30 «me gusta», 10 comentarios, 20 seguimientos o compartidos
  y 5 reportes). `src/lib/rateLimit.ts` se borró. Reportar ahora también usa su límite (HZ-69).

---

### HZ-46 · El perfil público dice "Empresa Verificada" en cualquier estado
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** el texto está fijo en `src/app/perfil-publico-empresa/[id]/page.tsx:430-432`; las
  publicaciones de la empresa en su perfil fuerzan `estatus_verificacion: "APROBADA"` (`:316`) y por eso
  muestran "Validada". Una cuenta recién creada, incluso sin verificar su correo, ya tiene ese perfil.
- **Impacto:** cualquiera puede presentarse como empresa verificada por la UT (nombre y logo sin revisar).
- **Ticket:** `[HZ-46] Mostrar "Empresa Verificada" y "Validada" solo para empresas aprobadas`
- **Resuelto (2026-11-20, KAN-39):** «Empresa Verificada» solo sale si la empresa se muestra, y sus publicaciones
  llevan su estado real.

### HZ-47 · La vacante de un enlace o QR se muestra en cualquier estado con "Postular"
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** si la vacante del enlace no está entre las abiertas, se busca sin filtrar estado
  (`perfil-publico-empresa/[id]/page.tsx:150-174`) y se muestra el botón "Postular" (`:551-564`), que
  luego falla en el servidor. Pasa también con empresas aprobadas. La lista de vacantes de la empresa se
  calcula (`:176`) pero nunca se muestra.
- **Decisión:** DEC-027 (el perfil público solo se muestra si la empresa está aprobada).
- **Ticket:** `[HZ-47] La vacante destacada indica si ya no recibe postulaciones`
- **Resuelto (KAN-27 y KAN-45; comprobado en KAN-37):** el botón decide con la misma regla que la acción de postular
  y, si la vacante no recibe postulaciones, dice «Esta vacante ya no recibe postulaciones»; el perfil de una empresa
  que no está aprobada y activa no se muestra (RN-GEN-05).

### HZ-48 · Abrir el perfil público crea un perfil de comunidad activo
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `perfil-publico-empresa/[id]/page.tsx:233-245` crea `PerfilComunidad` con
  `presenciaSocialActiva` y `mostrarEnInternet` en `true` al recibir una visita, en cualquier estado.
  Contradice `src/actions/comunidad/helpers.ts:33-41`.
- **Ticket:** `[HZ-48] El perfil público no escribe en la base de datos`
- **Resuelto (2026-11-20, KAN-39):** abrir el perfil no escribe en la base. El perfil de comunidad se crea al aprobar a
  la empresa; la migración `kan39_perfil_publico` se lo crea a las aprobadas que no lo tenían.

### HZ-50 · Las recomendaciones muestran vacantes de empresas no aprobadas y vencidas
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `src/actions/vacantes/recomendaciones.ts:51-52` solo filtra `estatus: "ABIERTA"`; no
  exige empresa aprobada ni fecha vigente, a diferencia de `/vacantes` e `/inicio`.
- **Ticket:** `[HZ-50] Las recomendaciones usan el mismo filtro de visibilidad que el catálogo`
- **Resuelto (KAN-45; comprobado en KAN-37):** las recomendaciones usan `filtroVacanteVisibleParaEstudiantes`, el
  mismo filtro del catálogo.

### HZ-55 · El modal "Pedir nuevos cambios" no se cierra al confirmar
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `src/app/admin/(dashboard)/empresas/[id]/RevisionWizardClient.tsx:138-147` no cierra el
  modal tras el éxito.
- **Ticket:** `[HZ-55] Cerrar el modal de cambios tras confirmar`
- **Resuelto (2026-11-19, KAN-36):** el modal se cierra al confirmar.


### HZ-56 · `/test-slide` es una página pública en producción
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `src/app/test-slide/page.tsx` consulta vacantes sin sesión ni protección.
- **Decisión:** DEC-058: `/test-slide` se retira (ver HZ-17).
- **Ticket:** `[HZ-56] Quitar la página de prueba /test-slide`
- **Resuelto (2026-11-03, KAN-30):** se borró `src/app/test-slide/page.tsx`; `/test-slide` responde "no
  encontrado".

### HZ-57 · Las acciones del admin refrescan una ruta que no existe
- **Severidad:** ⚪ Bajo · **Verificado** (impacto bajo: las páginas son dinámicas)
- **Evidencia:** `revalidatePath("/admin/dashboard")` en `src/actions/adminEmpresas.ts:112,202,248` y
  otras; el panel está en `/admin`.
- **Ticket:** `[HZ-57] Refrescar las rutas reales del panel admin`
- **Resuelto (2026-11-22, KAN-47):** `adminEmpresas.ts` refresca `/admin`, `/admin/empresas` y la ficha de la empresa.

### HZ-58 · La lista de candidatos manda el CV completo de cada postulante al navegador
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `src/app/empresa/(dashboard)/candidatos/[vacanteHashId]/page.tsx:40-41` selecciona
  `cv_url_snapshot` y `perfil_snapshot` completos y los pasa a un componente cliente
  (`TablaCandidatosClient.tsx:1`), aunque la tabla no los muestra.
- **Impacto:** páginas pesadas y datos personales de más en el navegador. Es el equivalente, del lado de
  la empresa, de HZ-04.
- **Ticket:** `[HZ-58] La lista de candidatos solo envía los campos que muestra`
- **Relacionado:** HZ-16 (copia del CV en cada postulación).
- **Resuelto (KAN-42):** a la tabla llega un resumen de la copia (nombre, biografía y habilidades); el CV se
  abre en el expediente por su dirección.

### HZ-63 · El perfil público de la empresa muestra nombre y foto de estudiantes sin respetar su visibilidad en Internet
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `src/app/perfil-publico-empresa/[id]/page.tsx:332-350` muestra, a cualquier visitante sin
  cuenta, nombre, apellido paterno, foto y carrera de los estudiantes que compartieron su experiencia en
  el muro (`compartidaEnMuro`, `src/actions/experiencias/publicacion.ts:94`). No revisa
  `mostrarEnInternet`, el ajuste "Visibilidad Pública en Internet" de Configuración, que viene apagado
  (`SeccionComunidadConfiguracion.tsx:84-106`). Los testimonios muestran nombre y carrera
  (`src/actions/empresas/testimonios.ts:209-211`).
- **Impacto:** datos personales de estudiantes publicados en Internet sin su consentimiento; el detalle de
  cada vacante pública vive en esa página (DEC-036).
- **Ticket:** `[HZ-63] El perfil público solo muestra estudiantes con visibilidad en Internet activada`
- **Resuelto (2026-11-20, KAN-39):** solo se listan experiencias confirmadas. La comunidad de Joby (un estudiante o
  un admin activos, o una empresa aprobada y activa) ve a todos los que compartieron en el muro; los demás, solo a los
  que activaron «Compartir mi Perfil» (provisional, en espera del PM). Los testimonios están apagados (DEC-085).
  «Visibilidad Pública en Internet» se quitó de Configuración (precisión de DEC-059).

### HZ-65 · El borrado definitivo de un estudiante con chat o invitaciones fallaría
- **Severidad:** 🟠 Alto · **Sospecha** (no probado contra la base real; no hay migración de las tablas de
  chat)
- **Evidencia:** `SolicitudContacto` usa `onDelete: Restrict` sobre `PerfilComunidad`
  (`prisma/schema.prisma:1024-1025`), `Mensaje.emisorUsuario` sobre `User` (`:1091`) y
  `PermisoDocumento` también (`:1134-1135`), mientras `PerfilComunidad` se borra en cascada desde
  `Estudiante` (`:729`). Todo estudiante seleccionado tiene una invitación, así que su borrado debería
  fallar. El cron `cleanup-users` no atrapa errores por usuario: uno que falle detiene el lote
  (`src/app/api/cron/cleanup-users/route.ts:34-52`).
- **Impacto:** DEC-010 (borrar la cuenta a los 15 días) no se cumpliría.
- **Ticket:** `[HZ-65] El borrado de cuentas no se bloquea por chat ni invitaciones`
- **Duplicado de HZ-37:** mismo problema; se conserva por el detalle de las líneas. Un solo ticket.
- **Resuelto en parte (2026-11-03, KAN-28):** el borrado de las cuentas dadas de baja ya no se detiene en el primer error: cada cuenta se borra por separado y las demás siguen. Qué se borra y las relaciones que lo bloquean siguen en KAN-34.
- **Resuelto (2026-11-05, KAN-34):** las relaciones `Restrict` que impedían borrar la cuenta ahora dejan el registro sin autor (`SET NULL`), y los permisos de sus documentos se borran (migración `kan34_baja_conserva_historial`, DEC-080). Antes de borrar, la tarea deja sin autor, en instrucciones aparte, mensajes, invitaciones, publicaciones, comentarios y reportes: en una sola cascada, PostgreSQL rechazaba el borrado al poner en null dos llaves de la misma fila de `Mensaje`. Los reportes sobre su testimonio se desligan antes, porque el testimonio se borra en cascada y su llave impedía el borrado (lo encontró la revisión). Se comprobó contra PostgreSQL con un estudiante con chat, documento compartido, publicación, comentario, reportes, un testimonio reportado y reacciones (`src/lib/cuentas/baja.integration.test.ts`).

### HZ-66 · Con una postulación cancelada, la vacante muestra "Solicitud Enviada con Éxito"
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `src/app/perfil-publico-empresa/[id]/page.tsx:219-227` marca `yaPostulado` con
  cualquier postulación, incluida una CANCELADA, y el botón queda desactivado con ese texto
  (`src/components/PostularButton.tsx:75-84`), aunque el servidor permite volver a postular dentro de la
  gracia (`src/actions/postulaciones.ts:93`).
- **También (2026-11-05, prueba visual):** desde KAN-34 y KAN-45 pasa igual con lo que se canceló con la
  baja o la desactivación de la cuenta, que ya no se puede volver a enviar.
- **Ticket:** KAN-54 (antes en KAN-42).
- **Resuelto (2026-11-05, KAN-54):** `estadoBotonPostular` (`src/lib/reglasPostulacion.ts`) decide el
  botón con la misma regla que la acción de postular. Lo cancelado dentro de la gracia se puede volver a
  enviar desde la vacante. Pasada la gracia dice «Postulación cancelada» con «Ya no puedes volver a
  postularte a esta vacante.», y lo cancelado con la cuenta, con el aviso de la cuenta. «Postulación
  cancelada» y el texto de debajo son provisionales (ticket 29 en `tickets.md`).

### HZ-67 · "Mensaje de la empresa" muestra textos del sistema y del estudiante
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** la tarjeta toma el último evento con mensaje, excepto el de creación
  (`src/app/(dashboard)/mis-postulaciones/PostulacionCard.tsx:212,382-389`), así que puede mostrar
  "Postulación actualizada por el estudiante…" (`postulaciones.ts:198-200`) o el cierre automático, que
  además se registra con actor EMPRESA (`procesarCierreVacante.ts:152-164`).
- **Decisión:** DEC-031 (los cierres los firma Joby, no la empresa).
- **Ticket:** `[HZ-67] Distinguir los mensajes de la empresa, de Joby y del estudiante`
- **Resuelto (KAN-42):** `PostulacionEvento.autorMensaje` guarda quién escribió cada mensaje; la tarjeta usa
  «Mensaje de la empresa» o «Aviso de Joby» y no muestra lo del estudiante ni el «Vista» (DEC-083).

### HZ-68 · Las consultas del Centro de ayuda no le llegan a nadie
- **Severidad:** 🟠 Alto · **Verificado en código**
- **Evidencia:** el formulario "¿Necesitas apoyo personalizado?" de `/centro-de-ayuda` promete
  "Recibirás respuesta al correo que indiques" (`src/app/centro-de-ayuda/page.tsx:103`), pero
  `enviarConsultaSoporteAction` solo crea una notificación interna para cada admin
  (`src/actions/soporte.ts:35-61`). El panel admin no tiene campana (`SidebarAdmin.tsx`) y
  `/notificaciones` exige perfil de estudiante: a un admin le muestra "Error cargando perfil"
  (`src/app/(dashboard)/layout.tsx:22-31`).
- **Impacto:** nadie lee las consultas. DEC-023 manda ahí a las empresas rechazadas.
- **Ojo (2026-10-21):** el formulario es público y no limita envíos; con DEC-056 cada envío mandará un
  correo a todos los admins, así que hay que limitarlo para no gastar la cuota de correos.
- **Decisión:** DEC-056: bandeja en el panel admin, con correo y campana a todos los admins. El riesgo
  para la cuota de correos queda por determinar (DEC-066).
- **Ticket:** `[HZ-68] Bandeja de consultas del Centro de ayuda en el panel admin`
- **Resuelto (KAN-44, 2026-11-23):**
  - cada consulta se guarda en la sección **Consultas** del panel, con «Pendientes» y «Atendidas»;
  - avisa en la campana a los admins activos y, las primeras 20 del día, por correo;
  - límite de 3 por correo en 24 horas y 10 por conexión por hora (precisión de DEC-056).

### HZ-71 · Los correos insertan textos de usuarios sin escapar HTML
- **Severidad:** 🟠 Alto · **Verificado en código** (no se probó un envío)
- **Evidencia:** `sendEmail` inserta `title`, `message` y `buttonText` directo en el HTML
  (`src/lib/mail.ts:59-67`). Llegan ahí textos escritos por usuarios: el mensaje de la empresa al
  estudiante, su nombre comercial y el título de la vacante (`src/actions/postulaciones.ts:687-692`) y
  el texto de un mensaje de chat (`src/actions/chat/mensajes.ts:238`).
- **Impacto:** una empresa o un usuario puede meter enlaces o formato engañoso en un correo que sale
  con el remitente de Joby (riesgo de *phishing*).
- **Ticket:** `[HZ-71] Escapar los textos de usuario en las plantillas de correo`
- **Mitigado en un caso (2026-11-22, revisión de KAN-43):** el correo a los admins por cada solicitud de empresa lleva
  el nombre comercial solo en el asunto (texto plano), no en el cuerpo HTML, porque la escuela todavía no lo revisa.
  Cuando `sendEmail` escape los textos (KAN-29), el nombre puede volver al cuerpo.
- **Resuelto (2026-11-23, KAN-29):** la plantilla única (`src/lib/correo/plantilla.ts`) escapa el título, el mensaje,
  el texto del botón y el código, y el botón solo lleva a direcciones de Joby; si no, el correo sale sin botón. El
  código del registro de empresa usa la misma plantilla y el nombre comercial volvió al cuerpo del correo a los admins.

### HZ-74 · El chat entrega el documento compartido aunque el permiso esté revocado
- **Severidad:** 🟠 Alto · **Verificado en código** (no se ejecutó)
- **Evidencia:** al enviar y consultar mensajes, la consulta incluye `documentoPermiso.documento`
  completo (`src/actions/chat/mensajes.ts:55-61,149-155,335-344`); el archivo está guardado en base64
  en la base de datos (`src/actions/chat/documentos.ts:105-106`). Así llega al navegador de la otra
  parte aunque el estudiante haya revocado el permiso o haya vencido, saltándose las validaciones de la
  ruta de descarga (`src/app/api/chat/documentos/[id]/descargar/route.ts:49-66`).
- **Ticket:** `[HZ-74] No enviar el contenido del documento en los mensajes del chat`

### HZ-75 · El perfil público publica matrícula y CV contra lo que promete
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `/p/[id]` muestra la matrícula (`src/app/p/[id]/page.tsx:234`) y el enlace al CV
  (`:440-452`) sin importar los ajustes de secciones; Configuración dice "Tus datos de contacto,
  matrícula y CV nunca se exponen públicamente"
  (`src/components/comunidad/SeccionComunidadConfiguracion.tsx:94`). El ajuste `mostrarEnInternet` solo
  se guarda; nada lo lee para bloquear la página.
- **Decisión:** DEC-059: nunca la matrícula; el CV solo con "Compartir mi CV".
- **Resuelto (2026-11-20, KAN-39):** `/p` no muestra la matrícula; el CV se abre en `/api/cv/publico/<enlace>` solo con
  «Compartir mi CV» y la cuenta activa. El texto de Configuración se quitó junto con su interruptor.

### HZ-76 · El enlace del perfil público se podría falsificar
- **Severidad:** 🟡 Medio · **Sospecha** (análisis del código, no probado)
- **Evidencia:** el id del enlace se cifra con AES-256-CBC con vector aleatorio y sin firma
  (`src/lib/utils/encryption.ts:1-31`), con clave de respaldo en el código (HZ-05; quitada en KAN-31, 2026-11-03). En CBC, alterar el
  vector de un enlace válido cambia el número descifrado, lo que permitiría fabricar enlaces a otros
  estudiantes con perfil público. Además, el enlace cambia en cada visita a `/perfil`.
- **Ticket:** `[HZ-76] Usar un identificador firmado o aleatorio para el perfil público`
- **Relacionado:** HZ-49 (IDs reversibles del perfil de empresa).
- **Resuelto (2026-11-20, KAN-39):** el enlace es el id firmado con HMAC-SHA256 (`src/lib/perfilPublico/enlace.ts`):
  siempre el mismo y no se puede alterar para llegar a otro estudiante.

### HZ-81 · El generador de CV guarda cualquier archivo como CV
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** `saveMagicCVAction` guarda como `cv_url` lo que mande el navegador, sin validar que sea
  PDF (`src/actions/cvGenerator.ts:408-410,541-548`); la subida normal sí lo valida
  (`src/actions/cv.ts:25`). Acepta hasta 6 MB (`next.config.ts:15`). Ese archivo lo ven las empresas y
  el perfil público.
- **Ticket:** `[HZ-81] Validar el archivo que guarda el generador de CV`
- **Resuelto (KAN-42):** `saveMagicCVAction` revisa el archivo con `validarPdfSeguro` antes de escribir nada;
  si no es un PDF válido, responde con error.

### HZ-82 · La portada muestra cifras fijas o que incluyen cuentas sin verificar
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** "Más de 1,200 estudiantes activos en Quintana Roo" está fijo en el código
  (`src/app/page-components/LandingClient.tsx:374`) junto al contador real; "Convenio institucional" es
  fijo (`:235,282`); el conteo de estudiantes incluye cuentas sin verificar o dadas de baja
  (`src/lib/indicadoresPublicos.ts:12`). Contradice D-07 ("solo cifras verificables en portada").
- **Ticket:** `[HZ-82] Mostrar en la portada solo cifras reales`
- **Estado (2026-11-20):** el conteo de estudiantes ya solo cuenta cuentas activas (KAN-45). Las cifras fijas
  («1,200 estudiantes», el «100%» de «Convenio institucional») se quitan después (PM, 2026-11-19); salió de KAN-39.
- **Resuelto (2026-11-25 y 2026-11-26, DEC-086):** la portada ya no tiene fila de indicadores, ni conteos ni cifras
  inventadas, y se quitaron las demás frases sin respaldo. La prueba `src/app/page-components/LandingClient.test.tsx` lo revisa.

### HZ-84 · El login acepta cualquier valor de `tipo` y deja entrar a cualquier rol
- **Severidad:** 🟡 Medio · **Verificado en código** (no se ejecutó)
- **Evidencia:** `loginAction` toma `tipo` del formulario sin validarlo (`src/actions/auth.ts:17`) y solo
  compara el rol cuando `tipo` es `admin`, `empresa` o `estudiante` (`src/actions/auth.ts:31-39`). Con otro
  valor, cualquier rol obtiene sesión desde cualquier pantalla de acceso. `/api/v1/auth/login` entrega
  sesión a empresas y admins (HZ-25).
- **Ticket:** `[HZ-84] Validar el tipo de acceso en el login`
- **Resuelto (2026-11-04, KAN-52):** un `tipo` distinto de `estudiante`, `empresa` o `admin` se rechaza con "Acceso no válido.", en la web y en la app; si falta, es `estudiante`, como hoy. Que `/api/v1` sea solo para estudiantes queda en KAN-49 (HZ-25).

### HZ-85 · El aviso de estadía solo lo exige el navegador
- **Severidad:** ⚪ Bajo · **Verificado en código**
- **Evidencia:** el modal muestra el aviso y la casilla "Entiendo que…"
  (`src/components/ModalPostulacion.tsx:49-58,103-127`), pero `postularVacanteAction` no recibe ni revisa
  esa confirmación (`src/actions/postulaciones.ts:28-250`); `POST /api/v1/postulaciones` tampoco la pide
  (`src/app/api/v1/postulaciones/route.ts:109-170`) y el modal de edición no recibe `tipoContrato`
  (`src/app/(dashboard)/mis-postulaciones/PostulacionCard.tsx:501-507`).
- **Decisión:** DEC-044 (se mantiene el aviso); DEC-064 (las reglas del núcleo aplican igual en `/api/v1`).
- **Resuelto (2026-11-05, KAN-51):** el modal manda `aceptaTramitesEstadia` y la acción rechaza una estadía
  sin ella, al postular y al editar, y otra vez con la vacante bloqueada. `POST /api/v1/postulaciones` la
  acepta en JSON (`aceptaTramitesEstadia: true`) o en multipart (`"true"` u `"on"`). El modal de edición
  recibe el tipo de contrato, que ahora es obligatorio, y muestra el aviso.

### HZ-86 · Una prueba de integración de la cola de correos falla siempre
- **Severidad:** ⚪ Bajo · **Verificado** (la causa es una sospecha)
- **Evidencia:** en `src/lib/postulaciones/concurrencia.integration.test.ts`, la prueba "a standalone
  admin-produced company event is delivered without a post or inbox mutation" espera que
  `procesarOutboxEventos()` procese 1 correo tras `suspenderEmpresa`, y procesa 2. Falla igual en una base
  creada con `db push` y en una creada con la migración base (2026-11-03, KAN-26); las otras 44 pruebas
  del archivo pasan. Solo corre con `JOBY_TEST_DATABASE_URL`, por eso `npm test` no la muestra.
- **Sospecha:** la suspensión también encola correos para los candidatos de la empresa, y la prueba es
  anterior a eso.
- **Impacto:** ninguno en producción; la prueba no protege lo que dice.
- **Resuelto (verificado el 2026-11-24):** la prueba, hoy «a standalone admin-produced company event is delivered
  without a post; the worker adds no inbox mutation», pasa en una base nueva con todas las migraciones, junto con las
  otras 141 de integración.

### HZ-87 · Sin `RESEND_API_KEY`, `npm run build` falla y la tarea diaria no corre
- **Severidad:** 🟡 Medio · **Verificado** (2026-11-03)
- **Evidencia:** el cliente de Resend se crea al cargar el módulo (`src/lib/mail.ts:3`,
  `src/actions/registro.ts:15`, `src/actions/registroEmpresa.ts:11`), y `new Resend(undefined)` lanza
  "Missing API key". Con la clave vacía, `npm run build` falla en "Collecting page data", y
  `/api/cron/diaria` responde 500 sin correr ningún trabajo, porque su módulo de correo no carga.
- **Impacto:** quien no tenga una clave de Resend no puede compilar en local; si la clave faltara en
  Vercel, el despliegue fallaría y la tarea diaria no correría.
- **Ticket:** KAN-29, que cambia `mail.ts` y el envío de `registroEmpresa.ts`: crear el cliente al enviar,
  no al cargar el módulo.
- **Resuelto (2026-11-23, KAN-29):** `sendEmail` llama al API de ZeptoMail (o al de Resend, de respaldo mientras
  ZeptoMail no esté listo, DEC-066) con `fetch` al enviar, sin el paquete `resend`, así que compila sin claves. Sin
  ninguna clave de correo, en local el correo directo se muestra en la terminal; en
  producción el servidor avisa al arrancar y cada envío directo falla con un error claro. La cola no se procesa sin
  clave: sus correos esperan en PENDIENTE hasta que la haya.

### HZ-88 · Al editar una vacante, el formulario no deja acortar la fecha límite y el servidor sí
- **Severidad:** ⚪ Bajo · **Verificado en código** (2026-11-03, KAN-27)
- **Evidencia:** al editar, la fecha mínima del campo es la fecha límite original
  (`src/components/empresa/FormularioVacante.tsx:412-417`), mientras el servidor acepta cualquier fecha
  desde mañana.
- **Pregunta:** ¿una empresa puede acortar la fecha límite? Va con el límite de 90 días de KAN-40.
- **Respuesta (PM, 2026-11-09):** sí; al editar, la fecha va de mañana a 90 días, igual que al crear y al
  extender.
- **Resuelto (KAN-40):** el calendario y el servidor usan la misma regla (`vacanteFechaLimite.ts`).

### HZ-89 · El aviso de baja dice "tienes hasta el X", pero la cuenta se borra en la madrugada del día X
- **Severidad:** 🟡 Medio · **Verificado en código** (2026-11-03, KAN-27)
- **Evidencia:** el texto de la baja (`src/actions/perfil/cuenta.ts:233-256`, `src/actions/auth.ts:46-56`)
  y la tarea diaria, que borra en la corrida de la 1:00 del día X (`src/lib/tareaDiaria/cuentasProgramadas.ts:12-14`).
- **Impacto:** el estudiante pierde el último día que el aviso le promete. Se decide si cambia el texto o
  el borrado espera una corrida más (DEC-010, DEC-061).
- **Resuelto (2026-11-05, KAN-34):** la cuenta se borra en la corrida del día siguiente al último día que
  promete el aviso (DEC-081): `corteCuentasProgramadas` corta al inicio de hoy en Chetumal. El aviso al
  iniciar sesión dice «Tienes hasta el … para reactivarla».

### HZ-90 · El mensaje de reserva de plaza muestra solo la fecha, aunque vence a una hora exacta
- **Severidad:** ⚪ Bajo · **Verificado en código** (2026-11-03, KAN-27)
- **Evidencia:** `src/lib/postulaciones/seleccionarCandidato.ts:214` dice "reservada hasta el 5 nov 2026";
  "Mis postulaciones" sí muestra la hora.
- **Nota:** KAN-41 deja de usar las reservas (DEC-024); si se quitan, este hallazgo desaparece con ellas.
- **Resuelto (KAN-41):** las reservas se dejaron de usar, así que el mensaje ya no existe.

### HZ-91 · La acreditación de experiencias compara fechas de calendario con instantes
- **Severidad:** ⚪ Bajo · **Verificado en código** (2026-11-03, KAN-27)
- **Evidencia:** `src/actions/experiencias/acreditaciones.ts:151-152, 263-264` compara en milisegundos, así
  que "en curso" cambia a las 19:00 de Chetumal del día anterior.
- **Decisión:** las experiencias se definen después (DEC-058).

### HZ-92 · Las APIs JSON devuelven `fecha_limite` como instante a las 00:00Z
- **Severidad:** ⚪ Bajo · **Sospecha** (ninguna pantalla del repositorio la muestra así)
- **Evidencia:** `/api/vacantes` y `/api/v1` devuelven la fecha límite en ISO a las 00:00Z. Un cliente que
  la convierta a su hora local, como la app, mostraría el día anterior.

### HZ-93 · Cualquiera puede agotar los reenvíos del código de un registro pendiente sabiendo su correo
- **Severidad:** 🟡 Medio · **Verificado en código** (2026-11-03, KAN-32)
- **Evidencia:** `reenviarOTPAction(correo)` (`src/actions/auth.ts`) es una acción pública que solo recibe el
  correo: reemplaza el código del dueño, gasta sus 4 reenvíos y extiende el vencimiento, así que la
  matrícula o el RFC siguen ocupados. Sus errores distinguen "Usuario no encontrado" de "ya está
  verificado", y eso revela qué correos tienen cuenta.
- **Relacionado:** HZ-06, HZ-11.
- **Resuelto (2026-11-04, KAN-52, opción 1 del PM):** reenviar, verificar y la pantalla del código solo funcionan con acceso al registro. Ese acceso lo da la cookie firmada que ponen el registro y el login con la contraseña correcta, o una sesión de esa cuenta; el botón del correo lleva a iniciar sesión (DEC-079) (`src/lib/registro/accesoPendiente.ts`). En la app lo da `tokenVerificacion`. Volver a registrarse con el correo de un pendiente o escribirlo en el paso 1 de la empresa reenvía el código solo con la misma contraseña. Las respuestas ya no distinguen "no encontrado" de "ya verificado".

### HZ-94 · Dos acciones del registro revelan si un correo es de empresa o tiene un registro pendiente
- **Severidad:** ⚪ Bajo · **Verificado en código** (2026-11-03, KAN-32)
- **Evidencia:** `prepararModificacionCorreoAction` devuelve el rol de la cuenta y
  `establecerCookieRegistroPendienteAction` responde distinto si el correo tiene un registro pendiente
  (`src/actions/auth.ts`).
- **Resuelto (2026-11-04, KAN-52):** se borró `establecerCookieRegistroPendienteAction`, y `prepararModificacionCorreoAction` ya no recibe un correo: el rol sale del acceso al registro.

### HZ-95 · Un enlace con `?email=` pone a cualquiera en la pantalla del código de otro correo
- **Severidad:** ⚪ Bajo · **Verificado en código** (2026-11-03, KAN-32)
- **Evidencia:** el middleware guarda la cookie `registro_pendiente` con cualquier `?email=`
  (`src/middleware.ts:10-21`). Desde KAN-32 la cookie se borra sola si ese correo no existe o ya está
  verificado, pero un enlace armado sigue llevando a la pantalla del código de otra persona.
- **Resuelto (2026-11-04, KAN-52):** el middleware ya no pone la cookie con `?email=`, la pantalla del código ignora `?email=` y ninguna dirección ni correo lleva el correo en claro. El botón del correo lleva a `/login?aviso=verificar` (DEC-079).

### HZ-96 · El registro de empresa crea la cuenta antes de enviar el código y falla si el envío falla
- **Severidad:** 🟡 Medio · **Verificado en código** (2026-11-03, KAN-32)
- **Evidencia:** `registrarEmpresa` (`src/actions/registroEmpresa.ts`) crea el usuario y después llama a
  Resend; si el envío falla, responde con error aunque la cuenta ya existe. Si la empresa vuelve a
  intentarlo, la pantalla del código le dice "Ya tienes un código de verificación activo", aunque nunca
  le llegó.
- **Estudiantes (2026-11-04):** `registrarEstudiante` sí lleva a la pantalla del código con
  `warning=mail_failed` (`src/actions/registro.ts`), pero esa pantalla no lee el parámetro: el estudiante
  no se entera de que el código no salió.
- **Cuándo pasa:** solo cuando el envío falla, por ejemplo al agotarse los 100 correos al día del plan
  gratis de Resend. ZeptoMail entra antes de que haya usuarios reales (DEC-066).
- **Ticket:** KAN-29, que cambia ese envío.
- **Resuelto (2026-11-23, KAN-29, PM):** sin código no hay cuenta. Si el envío falla, el registro de estudiante o de
  empresa se deshace (`deshacerRegistroSinCodigo`), el correo y la matrícula o el RFC quedan libres, y el formulario
  dice «No pudimos enviar el código a tu correo. Revisa que esté bien escrito e inténtalo de nuevo.». El estudiante ya
  no va a la pantalla del código con `warning=mail_failed`.

### HZ-97 · Alguien puede registrar el correo de otra persona con su propia contraseña
- **Severidad:** 🟡 Medio · **Verificado en código** (2026-11-04, revisión de KAN-52; no es una regresión)
- **Evidencia:** el registro (`src/actions/registro.ts`, `src/actions/registroEmpresa.ts`) acepta cualquier
  correo con la contraseña que escriba quien se registra. El correo del código le llega al dueño del
  correo, y el botón vale 7 días en cualquier navegador (`/verificar-correo/abrir`). Si el dueño lo abre
  y escribe el código, la cuenta queda verificada con la contraseña del tercero, a nombre del dueño.
  Antes de KAN-52 pasaba igual con el enlace `?email=`.
- **Relacionado:** HZ-07 (resuelto en KAN-32), RN-CTA-06.
- **Decisión:** DEC-079. El botón del correo lleva a iniciar sesión y el correo dice «Si no fuiste tú,
  ignora este correo».
- **Resuelto (2026-11-04, KAN-52):** para verificar hacen falta el código y la contraseña, o el navegador
  del registro. Quien registró un correo ajeno no recibe el código, y el dueño del correo no tiene la
  contraseña, así que ese registro nunca se verifica y se borra solo a los 7 días (RN-CTA-05). Se quitó
  `/verificar-correo/abrir`. El enlace "No fui yo", que lo borraría al momento, queda para después.

### HZ-98 · Cambiar la contraseña y darse de baja revisan la contraseña sin límite de intentos
- **Severidad:** ⚪ Bajo · **Verificado en código** (2026-11-04, revisión de KAN-52)
- **Evidencia:** `src/actions/perfil/cuenta.ts:161` (cambiar la contraseña) y `:207` (darse de baja)
  comparan la contraseña actual con `bcrypt.compare`, sin `comprobarCredenciales`
  (`src/lib/auth/credenciales.ts`), así que no cuentan en el límite de RN-CTA-18.
- **Cuándo pasa:** solo con una sesión abierta, por ejemplo en una computadora compartida que alguien
  dejó con la sesión iniciada.
- **Resuelto (2026-11-30, sin ticket, lote 7):** cambiar la contraseña y darse de baja revisan la contraseña actual con
  el mismo límite que el nivel 1 del login (10 fallos en 15 minutos dan 15 minutos de espera), con un contador por
  cuenta compartido por las dos acciones. El cambio de correo de la empresa usa la misma función
  (`src/lib/auth/contrasenaActual.ts`).

### HZ-99 · Los mensajes del chat mandan el documento completo al navegador
- **Severidad:** 🟡 Medio · **Verificado en código** (2026-11-04, KAN-45)
- **Evidencia:** `src/actions/chat/mensajes.ts` incluía `documento: true` en los cuatro lugares donde
  devuelve mensajes: reintento, envío, choque de idempotencia y consulta. Eso manda al navegador `DocumentoEstudiante.archivoUrl`, que es el
  archivo entero en base64 (`src/actions/chat/documentos.ts:129`).
- **Impacto:**
  - Quien recibió un documento lo sigue teniendo en el chat aunque el estudiante revoque el permiso, o
    aunque la cuenta se oculte (RN-GEN-05).
  - Esto se salta la ruta de descarga, que sí revisa el permiso.
  - Además, cada consulta de mensajes pesa lo que pesa el archivo.
- **Resuelto (KAN-45):**
  - Los mensajes traen solo el título, el nombre, el tipo y el tamaño (`SELECT_DOCUMENTO_EN_MENSAJE`).
  - El chat flotante descarga por `/api/chat/documentos/[id]/descargar`, igual que la bandeja.
  - El mensaje de una cuenta oculta llega sin documento.

### HZ-100 · Al volver al paso 2 del registro, «Continuar» crea la cuenta sin mostrar el paso 3
- **Severidad:** 🟡 Medio · **Verificado en el navegador** (2026-11-05, prueba visual; dos de dos veces)
- **Evidencia:** `src/app/registro/page.tsx:803-837`. «Continuar» y «Finalizar y Crear Cuenta» están en
  la misma posición de un ternario y React reutilizaba el mismo `<button>`. El clic en «Continuar» pasa al
  último paso mientras dura el clic, el botón ya es `type="submit"` y el navegador envía el formulario.
- **Cuándo pasa:** con el paso 3 ya lleno, por ejemplo al regresar porque la matrícula ya estaba
  registrada. En el registro de empresa no pasa con un solo clic, porque su paso 1 consulta el correo en
  el servidor antes de avanzar. Con un doble clic sí pasaba en los dos: el segundo clic caía sobre
  «Finalizar y Crear Cuenta», que aparece en el mismo lugar (revisión de KAN-54).
- **Resuelto (2026-11-05, KAN-54):** cada botón lleva su `key`, así React pone uno nuevo y el del clic ya
  no envía nada. Al llegar al último paso, el freno de 600 ms que ya tenía el envío descarta el segundo
  clic de un doble clic, y el foco pasa al título del paso.

### HZ-101 · En una vacante de estadía, el modal para postularse no cabe en la pantalla y no se desplaza
- **Severidad:** 🟡 Medio · **Verificado en el navegador** (2026-11-05, prueba visual)
- **Evidencia:** `src/components/ModalPostulacion.tsx:83-84`: el panel tenía `overflow-hidden` y no tenía
  alto máximo. Con el aviso de estadía mide más que una ventana de 663 px de alto: «Confirmar y Enviar
  Postulación» quedaba cortado abajo y la rueda del ratón no movía el modal. En un celular, igual.
- **Resuelto (2026-11-05, KAN-54):** el panel no pasa del alto de la pantalla, el encabezado queda fijo y
  el formulario se desplaza por dentro. Vale también para «Editar Postulación».

### HZ-102 · El panel del estudiante falla una vez si su perfil llega al 100 % sin marcarse
- **Severidad:** ⚪ Bajo · **Verificado en el navegador** (2026-11-05, prueba de KAN-54)
- **Evidencia:** el layout del estudiante llama a `obtenerEstudianteYSincronizarHito`
  (`src/app/(dashboard)/layout.tsx:23`). Si el perfil está al 100 % sin `perfil_completado_at`, guarda
  la fecha y llama a `revalidatePath` mientras se pinta la página (`src/lib/syncPerfilEstudiante.ts:7`),
  lo que Next no permite: la página responde con error 500. La fecha ya quedó guardada, así que la
  siguiente carga funciona. `src/app/(dashboard)/inicio/page.tsx:57` hace lo mismo.
- **Cuándo pasa:** cuando el perfil se completa por un camino que no marca la fecha, por ejemplo
  importarlo con IA (`src/app/api/perfil/importar-ia/route.ts`, que solo llama a `revalidatePath`). Las
  acciones del perfil sí la marcan (`src/actions/perfil/_shared.ts`). Con KAN-51, que cuenta en la barra
  la experiencia del perfil, también al agregar una experiencia (`src/actions/experiencias/gestion.ts` no
  la marca) o al abrir el panel quien ya la tenía.
- **Resuelto (2026-11-05, KAN-51):** `marcarPerfilCompletoSiAplica` ya no llama a `revalidatePath`. Al
  pintar, la página ya usa la fecha recién guardada; las cinco acciones que lo llaman revalidan después con
  `revalidateDashboardEstudiante`.

## Etapa 2 · Funciones extra (congelar o definir después, DEC-058)

### HZ-22 · El panel del estudiante depende de comunidad y chat
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `src/app/(dashboard)/layout.tsx:23-26,56` consulta conversaciones y solicitudes de
  chat y crea un perfil de comunidad en cada carga; `DashboardShell.tsx:78` monta el chat flotante.
- **Impacto:** si falla alguna tabla de comunidad o chat, cae todo el panel, incluido "Mis
  postulaciones".
- **Ticket:** `[HZ-22] Desacoplar el layout del estudiante de comunidad y chat`
- **Resuelto en parte (2026-11-24, interruptores del chat y la comunidad):** con el chat apagado, que es como viene, el
  layout ya no consulta conversaciones ni invitaciones, no crea el perfil de comunidad y no monta el chat flotante. Con
  el chat encendido sigue como antes.

### HZ-23 · Aceptar a un candidato crea perfiles de comunidad y una invitación de chat
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `src/lib/postulaciones/seleccionarCandidato.ts:254-298` (perfil público de la empresa
  con `mostrarEnInternet: true`, sin su consentimiento).
- **Ticket:** `[HZ-23] Aceptar un candidato sin depender de chat ni comunidad`
- **Resuelto (KAN-41):** seleccionar ya no crea perfiles de comunidad ni invitación de chat (RN-POS-13).

### HZ-24 · El chat en tiempo real no funciona entre instancias de Vercel
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** `src/lib/chatPubSub.ts` usa memoria del proceso; `FloatingMessagingDock.tsx:156-193`
  abre una conexión y consulta cada 20 s en cada página.
- **Ticket:** se define después (DEC-058).

### HZ-26 · Acciones de moderación sin efecto
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** `src/actions/comunidad/moderacion.ts:343-355` solo registra `SUSPENDER_PERFIL`,
  `RESTRINGIR_PUBLICACIONES` y `ADVERTENCIA`; el módulo no aparece en el menú admin.
- **Más detalles (2026-10-21):** el módulo no está en el menú (`SidebarAdmin.tsx:60-75`); "Ocultar
  contenido" solo funciona en publicaciones y comentarios del muro y no se puede deshacer; nadie recibe
  aviso (ni el admin de un reporte nuevo, ni quien reportó, ni el reportado); el estatus `EN_REVISION`
  existe pero no se usa. Ver [`05-administracion.md`](05-administracion.md) §1.5.
- **Decisión:** DEC-049: se documenta como está y se resuelve junto con la comunidad, que se define
  después (DEC-058).
- **Resuelto en parte (2026-12-02, DEC-096, lote 12):**
  - «Moderación» está en el menú, con los reportes pendientes.
  - Cada reporte nuevo avisa en la campana de los admins.
  - Las medidas vigentes tienen efecto: la advertencia llega al autor por campana y correo, y «Suspender cuenta»
    aplica la acción del panel según el autor. «Restringir publicaciones» ya no se ofrece.
  - Un reporte ya resuelto no se resuelve otra vez, y el caso dice quién es el autor.
  - Falta avisar a quien reportó del resultado, deshacer «Ocultar» y ocultar perfiles, testimonios y publicaciones
    de grupo.

---

### HZ-59 · Las estadías se acreditan solas aunque la empresa esté suspendida
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `src/actions/experiencias/acreditaciones.ts:155-170` pasa una experiencia a
  `ACREDITACION_AUTOMATICA` tras 3 recordatorios o 45 días, sin revisar el estado de la empresa; los
  recordatorios tampoco lo revisan (`:226-290`).
- **Decisión:** DEC-026 (empresa suspendida) y DEC-058 (experiencias se definen después).
- **Ticket:** `[HZ-59] Detener recordatorios y acreditación automática con la empresa suspendida`
- **Resuelto en parte (KAN-41):** ya no hay acreditación automática (DEC-065). Los recordatorios con la empresa
  suspendida se definen con las experiencias (DEC-058).

### HZ-60 · Una empresa no aprobada puede comentar y dar "me gusta" en comunidad
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `src/actions/comunidad/comentarios.ts` no revisa el estado de la empresa; publicar sí lo
  exige (`src/actions/comunidad/publicaciones.ts:32`).
- **Decisión:** una empresa suspendida no comenta ni da "me gusta" (DEC-026), también en la app
  (DEC-064); el resto de la comunidad se define después (DEC-058).
- **Ticket:** `[HZ-60] Comentar y reaccionar exigen empresa aprobada`
- **Resuelto en parte (2026-11-19, KAN-37):** la empresa suspendida no comenta ni da «me gusta» (quitarlo sí); su
  página de comunidad lo avisa. Lo demás de la comunidad se define después (DEC-058).

### HZ-61 · Seleccionar a un candidato le crea una experiencia laboral "actual" en su perfil
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** al abrir la empresa su menú "Acreditaciones" (`/empresa/experiencias`),
  `src/actions/experiencias/confirmacion.ts:213-258` crea, por cada postulación ACEPTADA, una
  `ExperienciaEstudiante` ("empleo formal" o "estadía", `esActual: true`, desde la fecha de selección)
  pendiente de confirmar. Es una escritura que ocurre al leer la página. El estudiante la ve en `/perfil`
  (`acreditaciones.ts:50-110`) y, tras 3 recordatorios sin respuesta, se acredita sola (HZ-59).
- **Impacto:** "Seleccionada" significa que la empresa quiere continuar con el estudiante, no que lo
  contrató (DEC-030); un seleccionado al que no contrataron acaba con una experiencia en esa empresa.
- **Decisión:** DEC-065 (2026-10-28): se elimina la creación automática de experiencias y la
  acreditación automática; la experiencia la crea el estudiante.
- **Ticket:** `[HZ-61] Dejar de crear experiencias laborales al seleccionar candidatos`
- **Resuelto (KAN-41):** abrir «Acreditaciones» o «Mi Perfil» ya no crea experiencias ni las acredita; la
  experiencia la crea el estudiante y pide la confirmación.

### HZ-69 · Controles de comunidad que no hacen lo que dicen
- **Severidad:** ⚪ Bajo · **Verificado en código**
- **Evidencia:**
  - "Permitir publicar" dice "No podrás crear publicaciones ni comentar" (`ToggleComunidad.tsx:89`),
    pero comentar (`src/actions/comunidad/comentarios.ts`) y publicar en el grupo de carrera
    (`gruposCarrera.ts:100-147`) no lo revisan.
  - El estudiante ve "borrar" en su publicación (`PublicacionCard.tsx:251`), pero el servidor solo deja
    borrar a la empresa dueña o a un admin (`publicaciones.ts:109-114`).
  - La pestaña "Empresas" del muro no filtra (`MuroClient.tsx:155`, `publicaciones.ts:304-310`).
  - Se puede reportar lo mismo muchas veces: la clave de duplicados incluye la hora
    (`ModalReportar.tsx:71`) y `crearReporteAction` no usa el límite "reporte" (`src/lib/rateLimit.ts:22`).
  - Bloquear existe en el servidor (`seguimientos.ts:109`), pero ninguna pantalla lo usa.
- **Decisión:** DEC-049 (se resuelve después, junto con la comunidad: DEC-058).
- **Resuelto en parte (2026-11-29, sin ticket; la comunidad sigue apagada):**
  - «Permitir publicar» (`presenciaSocialActiva`) ahora también frena comentar y publicar en el grupo de carrera, con el
    mismo aviso que el muro (`puedePublicarEnComunidad`). Solo aplica al estudiante; la empresa sigue con sus reglas
    (RN-EMP-07). Configuración en la web ahora lo dice.
  - El estudiante retira su publicación, igual que la empresa dueña o un admin. Si es su tarjeta de logro, la experiencia
    deja de marcarse como compartida; si la retira un admin, sigue marcada para que no se ofrezca volver a publicarla. La
    confirmación es el diálogo de Joby, y en la publicación propia ya no aparece «Reportar». Lo retirado se quita de todas
    las pestañas del muro.
  - La pestaña «Empresas» pide solo lo que publican las empresas.
  - La clave del reporte la arma el servidor con lo reportado y quien reporta. Cada persona tiene a lo más un reporte en
    revisión por cosa («Ya reportaste esto y está en revisión»), también si llegan dos a la vez; si el admin ya lo
    resolvió, puede volver a reportarla. Se aplican 5 reportes por minuto (HZ-45).
  - **Falta:** «Bloquear» sigue sin pantalla.
  - **Para el PM:** como `presenciaSocialActiva` viene apagado en cada estudiante nuevo, al encender la comunidad nadie
    comenta ni publica hasta activarlo en Configuración, y la caja de comentarios no lo avisa antes de enviar.

### HZ-70 · Cada mensaje de chat manda un correo, sin límite
- **Severidad:** 🟠 Alto · **Verificado en código** (el efecto en la cuota depende del plan de Resend,
  no verificado)
- **Evidencia:** `src/actions/chat/mensajes.ts:215-249` manda un correo directo por cada mensaje si el
  destinatario no leyó la conversación en los últimos 60 segundos; no agrupa ni limita, y se lanza sin
  esperar el resultado (`:203`).
- **Impacto:** el plan gratuito de Resend permite 100 correos al día compartidos con los códigos de
  registro y recuperación; una conversación activa puede agotarlos y dejar a nuevos usuarios sin poder
  verificar su cuenta.
- **Decisión:** el chat se define al completar el MVP (P-GEN-05); mientras, RN-NOT-11 queda abierta.
  Los correos pasan a ZeptoMail, de pago por uso (DEC-066).

### HZ-78 · El reloj no funciona y sus APIs públicas permiten probar códigos
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** el QR que entrega `/api/smartwatch/poll` lleva a `/perfil-publico-estudiante/…`, una
  ruta que no existe, y codifica el id con un método distinto al de `/p` (`poll/route.ts:32-33`).
  `/api/smartwatch/code` crea códigos sin sesión ni límite (`code/route.ts:5-15`) y `poll` responde a un
  código vinculado aunque haya vencido (`poll/route.ts:22-38`), así que se pueden probar los 900 mil
  códigos posibles.
- **Decisión:** DEC-058: se congela con interruptor.
- **Resuelto en parte (2026-11-03, KAN-30):** el reloj ya se puede congelar con `INTERRUPTOR_RELOJ`
  apagado: Configuración oculta la sección, `/reloj` responde "no encontrado" y sus acciones y APIs se
  niegan sin tocar la base. Falta apagar la variable en cada entorno, porque viene encendido (DEC-058,
  2026-11-03); el QR roto y los códigos sin límite siguen sin corregir y no tienen ticket, porque el
  reloj queda congelado.

### HZ-79 · Insignias y tarjetas de logro que no reflejan una acreditación real
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:**
  - Abrir `/perfil` crea estadías y acredita automáticamente (`src/app/(dashboard)/perfil/page.tsx:75` →
    `src/actions/experiencias/acreditaciones.ts:116-170`); agrava HZ-61.
  - El propio estudiante dispara la acreditación automática: tras 30 días manda 3 recordatorios con 48 h
    de espera y la insignia llega hacia el día 34 sin que la empresa confirme
    (`acreditaciones.ts:158-170,262-287`); agrava HZ-59.
  - Editar una experiencia acreditada automáticamente no le quita la insignia
    (`src/actions/experiencias/gestion.ts:165-172`).
  - Se puede publicar una tarjeta de logro "Insignia Oficial Verificada" de una experiencia no
    acreditada, y volver a publicarla quita la ocultación de moderación
    (`src/actions/experiencias/publicacion.ts:34-58,67-75`).
  - `ConfirmacionExperiencia` es `Restrict` sobre el usuario que confirmó (`prisma/schema.prisma:1299`):
    borrar esa cuenta fallaría (como HZ-65).
- **Decisión:** DEC-058 (se define después). La creación automática de experiencias al abrir `/perfil`
  y la acreditación automática se eliminan (DEC-065).
- **Resuelto en parte (KAN-41):** abrir `/perfil` ya no crea estadías ni las acredita, y ya no hay acreditación
  automática. Lo demás (editar una acreditada, publicar tarjetas sin acreditación, `Restrict`) sigue
  pendiente (DEC-058).

### HZ-80 · Detalles del chat: descarga rota, invitación sin aviso y texto de monitoreo falso
- **Severidad:** ⚪ Bajo · **Verificado en código**
- **Evidencia:**
  - El enlace de descarga del chat flotante usa `archivo_url`, un campo que no existe
    (`src/components/chat/FloatingMessagingDock.tsx:638-640`).
  - La invitación a conversar no crea aviso en la campana ni correo; solo un evento en memoria
    (`src/actions/chat/solicitudes.ts:187-209`), que con HZ-24 puede no llegar.
  - La app móvil dice que la administración "puede revisar" las conversaciones
    (`src/app/(mobile)/m/(protected)/chat/page.tsx:22-23`); no existe esa herramienta.
  - La conexión en tiempo real solo valida la cookie, no si la cuenta sigue activa
    (`src/app/api/chat/stream/route.ts:17-41`).
- **Decisión:** DEC-058 (se define después).

### HZ-83 · El catálogo de frases de testimonios podría estar vacío
- **Severidad:** ⚪ Bajo · **Sospecha** (no verificado en producción)
- **Evidencia:** crear un testimonio exige al menos una frase del catálogo
  (`src/actions/empresas/testimonios.ts:123-135`), pero el catálogo no tiene datos iniciales ni
  migración, y el código lo consulta con SQL directo de respaldo (`:7-37`). Si la tabla está vacía,
  nadie puede crear testimonios.
- **Decisión:** DEC-058 (se define después).

## Etapas 3-4 · Derivados de las decisiones

Sus preguntas ya están respondidas; los tickets se redactan a partir de las decisiones y se crean
cuando el PM lo pida (DEC-077).

### HZ-27 · Postulaciones que nunca reciben respuesta
- **Severidad:** 🔴 Crítico · **Verificado**
- **Evidencia:** si la empresa no está aprobada no puede decidir ni concluir (`postulaciones.ts:451,545`,
  `vacantes.ts:401`); el admin no tiene acciones sobre vacantes; pausar, vencer y cerrar recepción no
  resuelven nada; concluir depende del cron (HZ-02).
- **Impacto:** el estudiante ve "en proceso" indefinidamente. Ver [`07-matriz-eventos.md`](07-matriz-eventos.md).
- **Decisión:** DEC-019, DEC-023, DEC-026, DEC-031 y DEC-033 dan respuesta en cada caso (RN-POS-10).
- **Resuelto en parte (2026-11-03, KAN-28):** la tarea diaria vence las vacantes, recuerda a la empresa
  los días 15 y 27 y al día 30 cierra los pendientes con mensaje de Joby, aviso y correo (RN-VAC-07), y
  "Concluir selección" ya se resuelve cada noche; faltan las empresas no aprobadas (KAN-37) y que
  "Cerrar vacante" resuelva al momento (KAN-50).
- **Resuelto en parte (2026-11-05, KAN-50):** "Cerrar vacante" reemplaza a "Cerrar recepción" y a
  "Concluir selección" y responde en la misma transacción a todos los pendientes, también a los que siguen en
  su gracia (DEC-067). Faltan las empresas no aprobadas (KAN-37) y el retiro por la escuela (KAN-46).
- **Resuelto en parte (2026-11-17, KAN-46):** el retiro por la escuela responde al momento con el mismo cierre
  (RN-VAC-12). Faltan las empresas no aprobadas (KAN-37).
- **Resuelto (2026-11-19, KAN-37):** en correcciones la empresa rechaza y cierra; a los 30 días de suspensión la
  tarea diaria cierra sus vacantes y sus postulaciones en proceso con mensaje neutro, campana y correo (RN-EMP-09);
  una rechazada nunca tiene candidatos (DEC-084).

### HZ-28 · Empresa suspendida o rechazada sigue viendo CVs y escribiendo por chat
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** la página de candidatos (`candidatos/[vacanteHashId]/page.tsx:17-19`), el snapshot y
  `enviarMensajeAction` (`chat/mensajes.ts:22-90`) no revisan el estado de la empresa. El panel admin
  dice "Penalizadas sin acceso" (`admin/(dashboard)/page.tsx:54`).
- **Decisión:** DEC-019, DEC-026 y DEC-029 definen qué hace cada estado; DEC-064 lo extiende a chat y comunidad.
- **Resuelto (2026-11-19, KAN-37):** `permisosEmpresa` decide qué ve y qué decide la empresa según su estado. La
  suspendida no abre candidatos, expedientes ni CV, tampoco escribiendo la dirección; el Dashboard ya no dice
  «Penalizadas sin acceso». Una rechazada nunca tiene candidatos (DEC-084). El chat sigue en pausa (P-GEN-05).

### HZ-29 · Devolver una empresa aprobada a correcciones no pausa sus vacantes
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `adminEmpresas.ts:255-303` no toca vacantes; siguen en recomendaciones
  (`vacantes/recomendaciones.ts:51-52`), perfil público y comunidad con un botón "Postular" que falla.
- **Decisión:** DEC-019: sus vacantes abiertas pasan a PAUSADA; al reaprobarla, la empresa las reabre.
- **Resuelto (2026-11-19, KAN-37):** «Solicitar nuevos cambios» pausa sus vacantes abiertas en la misma operación
  (`pausarVacantesAbiertas`).

### HZ-30 · Perfil público de empresa visible en cualquier estado
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** la consulta de `src/app/perfil-publico-empresa/[id]/page.tsx:93-126` no filtra por
  estado de la empresa. `/e/[id]` y `/v/[id]` solo redirigen a esa página con `?vacante=`
  (`src/app/e/[id]/page.tsx:8-17`, `src/app/v/[id]/page.tsx:23-38`), que es el formato de los QR. Ver
  también HZ-46 a HZ-49.
- **Decisión:** DEC-027: solo se muestra si la empresa está APROBADA.
- **Resuelto (2026-11-20, KAN-39):** solo se muestra una empresa aprobada y activa; las demás dicen «Esta empresa no
  está disponible por ahora», sin sus datos. La propia empresa y los admins la ven como vista previa. Lo mismo por
  `/e/…`, `/v/…` y el QR, que solo redirigen.

### HZ-31 · La baja del estudiante borra sus postulaciones
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `src/actions/perfil/cuenta.ts:231` (`postulacion.deleteMany`).
- **Resuelto (2026-11-05, KAN-34):** la baja ya no borra postulaciones: las que estaban en proceso pasan a
  CANCELADA con el motivo de la baja y la empresa las sigue viendo (RN-CTA-12).

### HZ-32 · No hay desactivación de cuentas ni corte de sesiones
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** nada asigna `User.activo = false`; el login no lo revisa; la sesión dura 7 días y no
  se puede revocar; `(dashboard)/layout.tsx`, `admin/(dashboard)/layout.tsx` y `perfil/_shared.ts`
  solo leen la cookie.
- **Decisión:** DEC-007 y DEC-011; la pantalla para desactivar es DEC-045.
- **Resuelto (2026-11-05, KAN-45):**
  - La escuela desactiva y reactiva cuentas desde la sección Estudiantes y la ficha de la empresa
    (`src/lib/cuentas/desactivacion.ts`), con sus cierres en cascada.
  - Las sesiones se cortan: el token lleva `User.sesionVersion`, y `getSession()` revisa en la base el
    estado y la versión. La versión sube al desactivar o al cambiar o restablecer la contraseña.
  - `activo` se reemplazó por `User.estadoCuenta` (DEC-014).
  - Una cuenta desactivada no se muestra en ninguna pantalla (RN-GEN-05, segundo MR de KAN-45).

### HZ-33 · La reserva de plaza es opaca para ambos lados
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** declinar o vencer deja la postulación en `ACEPTADA` (`responderOfertaPlaza.ts:79-81`);
  la tabla de candidatos no lee `AsignacionPlaza`; la declinación se registra como evento
  `RECHAZADA` con estado `ACEPTADA` (`responderOfertaPlaza.ts:89-94`); la API móvil no permite
  responder.
- **Resuelto (KAN-41):** ya no hay reservas de plaza: «Seleccionada» es el final y los dos lados ven el mismo
  estado (RN-POS-09).

### HZ-34 · El admin no puede suspender ni rechazar desde REQUIERE_CAMBIOS o SIN_ENVIAR
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `src/lib/transicionesEmpresa.ts:9-19`. En SIN_ENVIAR y REQUIERE_CAMBIOS la pantalla
  ofrece "Prevenir / Regresar" y "Rechazar" y el servidor responde "No puedes realizar esta transición…"
  (`RevisionWizardClient.tsx:399-423`, `src/actions/adminEmpresas.ts:34`). "Suspender" solo se ofrece en
  APROBADA, así que no falla; tampoco se puede suspender desde PENDIENTE ni rechazar desde APROBADA o
  SUSPENDIDA. DEC-026 pide poder suspender desde REQUIERE_CAMBIOS.
- **Decisión:** DEC-047: rechazar solo en PENDIENTE; suspender en APROBADA y en REQUIERE_CAMBIOS si ya
  había sido aprobada; la pantalla solo muestra los botones válidos.
- **Resuelto (2026-11-19, KAN-36):** la ficha y la lista solo muestran los botones que acepta el servidor
  (`accionesAdminEmpresa`); se suspende desde correcciones si la empresa ya fue aprobada (RN-ADM-03).


### HZ-35 · Revisión de CSF frágil y sin aviso
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** `revisarConstanciaFiscal` no recibe la versión revisada (la empresa puede cambiar la
  CSF mientras tanto); un dictamen negativo no cambia el estado ni avisa; tras reactivar, la empresa
  queda en PENDIENTE sin CSF y sin indicación.
- **Decisión:** DEC-016 (no edita en revisión), DEC-020 (la discrepancia la regresa a correcciones con
  motivo y aviso) y DEC-022 (la reactivación ya no la deja en PENDIENTE).
- **Resuelto (2026-11-19, KAN-36):** en revisión la empresa no cambia la CSF; la discrepancia regresa a
  correcciones con motivo y aviso; la reactivación ya no deja a la empresa en PENDIENTE (RN-EMP-13, RN-EMP-18,
  RN-EMP-10).


### HZ-36 · Auditoría administrativa incompleta
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** aprobar no crea historial ni registra al admin; reactivar o devolver a correcciones
  borra quién dictaminó la CSF (`adminEmpresas.ts:269-278,380-389`).
- **Más detalles (2026-10-21):**
  - La empresa también borra el dictamen de la CSF al volver a subirla o al cambiar su RFC o razón
    social (`perfilEmpresa.ts:87-112,155-164`).
  - El envío de la solicitud no deja fecha ni historial (`perfilEmpresa.ts:476-520`).
  - Descargar la CSF no se registra (`api/admin/empresas/[id]/constancia-fiscal/route.ts`; ver HZ-53).
    **Resuelto en KAN-38:** las descargas y las revisiones de la CSF quedan en la bitácora.
  - Los cambios automáticos de una postulación se guardan con rol ADMIN y sin id
    (`expirarReservas.ts:34-41`).
  - El historial muestra el nombre actual del admin, no el de la fecha, y al navegador le llega su
    registro completo con teléfono (`empresas/[id]/page.tsx:17-22`).
  - Borrar la cuenta de una empresa borra su historial en cascada (`schema.prisma:262,574`).
- **Decisión:** DEC-050 (bitácora completa).
- **Resuelto (2026-11-22, KAN-47):**
  - toda acción de un admin queda en `BitacoraAdmin` con quién, cuándo, motivo y estados: aprobar, rechazar, pedir
    correcciones, suspender y reactivar empresas, desactivar y reactivar cuentas, crear, desactivar y reactivar
    admins, resolver reportes, quitar de la comunidad una publicación ajena y el cambio de nombre del superadmin
    (`registrarEnBitacora`, `src/lib/cuentas/bitacora.ts`);
  - el envío de la solicitud queda como de la empresa, con su fecha (`Empresa.solicitudEnviadaAt`);
  - lo automático (vencer una vacante, cerrarla a los 30 días de una suspensión, borrar una cuenta con la baja
    programada) queda como «Sistema»; en el historial de una postulación, los cierres automáticos ya son SISTEMA y no
    ADMIN sin id;
  - la bitácora y los mensajes guardan el nombre del admin en la fecha, y la ficha y la moderación solo mandan ese
    nombre al navegador;
  - la bitácora no depende de la empresa: si se borra su cuenta, lo registrado se conserva. El historial de mensajes
    (`HistorialComunicacion`) sigue borrándose con ella; lo que importa queda en la bitácora.
  - Las acciones de una empresa se ven en el «Historial de la cuenta» de su ficha; no hay pantalla de toda la
    bitácora (PM, 2026-11-22).

### HZ-37 · El borrado de cuentas probablemente falla por relaciones
- **Severidad:** 🟠 Alto (ver HZ-65) · **Sospecha** (análisis del esquema, no probado contra una base)
- **Evidencia:** relaciones `Restrict` en `SolicitudContacto`, `Mensaje`, `Reporte` y
  `PermisoDocumento`; aceptar a un candidato siempre crea una `SolicitudContacto`; `cleanup-users`
  aborta el lote al primer error.
- **Decisión:** DEC-009 y DEC-010 (borrado a los 15 días); DEC-012 (la empresa no se da de baja sola, así que solo aplica a estudiantes).
- **Duplicado:** HZ-65 describe el mismo problema con las líneas exactas del esquema; se atiende en un solo ticket.
- **Resuelto en parte (2026-11-03, KAN-28):** el borrado de las cuentas dadas de baja ya no se detiene en el primer error: cada cuenta se borra por separado y las demás siguen. Qué se borra y las relaciones que lo bloquean siguen en KAN-34.
- **Resuelto (2026-11-05, KAN-34):** las relaciones `Restrict` que impedían borrar la cuenta ahora dejan el registro sin autor (`SET NULL`), y los permisos de sus documentos se borran (migración `kan34_baja_conserva_historial`, DEC-080). Antes de borrar, la tarea deja sin autor, en instrucciones aparte, mensajes, invitaciones, publicaciones, comentarios y reportes: en una sola cascada, PostgreSQL rechazaba el borrado al poner en null dos llaves de la misma fila de `Mensaje`. Los reportes sobre su testimonio se desligan antes, porque el testimonio se borra en cascada y su llave impedía el borrado (lo encontró la revisión). Se comprobó contra PostgreSQL con un estudiante con chat, documento compartido, publicación, comentario, reportes, un testimonio reportado y reacciones (`src/lib/cuentas/baja.integration.test.ts`).

### HZ-38 · Los registros sin verificar nunca se eliminan
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `cleanup-users` solo borra cuentas con `scheduledDeletionAt`.
- **Resuelto (2026-11-03, KAN-28):** la tarea diaria borra los registros de estudiante y empresa sin
  verificar 7 días después del último código, y libera su correo y su matrícula o RFC (RN-CTA-05).

### HZ-39 · El retorno a la vacante tras registrarse funciona a medias
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** tras verificar se va a la vacante, no al perfil (`OTPClient.tsx:156`); el aviso de
  perfil incompleto lleva a `/perfil` sin retorno (`ProfileWarningModal.tsx:66`).
- **Resuelto (2026-11-05, KAN-33):**
  - "Regístrate aquí" guarda la vacante igual que "Iniciar Sesión para Postularte", y la vacante guardada
    dura 24 horas (PM, 2026-11-05).
  - Después de escribir el código, el estudiante con una vacante guardada va a `/perfil` con un aviso que
    la nombra (`src/lib/postulaciones/regresoAVacante.ts`, `src/components/perfil/AvisoVacantePendiente.tsx`).
  - "Completar mi Perfil", en "Perfil Incompleto", también guarda la vacante.
  - En cuanto su perfil tiene lo necesario para postular (`perfilListoParaPostular`, la misma revisión que
    usa la acción de postular), Joby lo regresa a la vacante, donde se abre el formulario.
  - La vacante guardada queda ligada a la cuenta y se borra al cerrar sesión.
  - Desde KAN-51, «lo necesario» es el mínimo de RN-POS-02 y el aviso dice qué falta de esa lista.

### HZ-40 · Los requisitos para postular contradicen D-03
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `postulaciones.ts:42` bloquea `INACTIVO`; D-03 dice no bloquear por estatus.
- **Resuelto en parte (2026-11-05, KAN-35):** `INACTIVO` ya no existe y la acción de postular no revisa el
  estatus. Lo demás del mínimo para postular sigue en KAN-51.
- **Resuelto (2026-11-05, KAN-51):** el mínimo es el de DEC-039 y no se mira el estatus académico.

### HZ-41 · El perfil público de un estudiante dado de baja sigue visible
- **Severidad:** ⚪ Bajo · **Verificado en código**
- **Evidencia:** `src/app/p/[id]/page.tsx:37-57` no filtra `deletedAt`; el correo de baja dice que ya
  no es visible.
- **Decisión:** DEC-069: una cuenta dada de baja o desactivada no se muestra en ninguna pantalla.
- **Resuelto (KAN-45, RN-GEN-05):** `/p/[id]` muestra "Acceso restringido" si la cuenta no está activa,
  salvo a su dueño.

### HZ-42 · Editar una vacante no exige empresa aprobada
- **Severidad:** ⚪ Bajo · **Verificado en código**
- **Evidencia:** `src/actions/vacantes.ts:205-271`.
- **Decisión:** DEC-034 y DEC-035 (editar y eliminar exigen empresa aprobada).
- **Resuelto (KAN-40):** editar y eliminar exigen empresa aprobada en el servidor, y la pantalla no ofrece el
  lápiz ni "Eliminar Vacante" a una empresa no aprobada.

### HZ-43 · El estudiante no puede retirarse pasados 5 minutos
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `postulaciones.ts:285-300` solo cancela en `ENVIADA` dentro de la gracia; para una
  postulación rechazada el mensaje dice "La empresa ya está revisando tu postulación"
  (`postulaciones.ts:93-95`).

### HZ-44 · La escuela no puede administrar estudiantes ni vacantes
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** solo existen rutas admin de empresas, configuración y moderación; "Vacantes
  activas" enlaza a `#` (`admin/(dashboard)/page.tsx:74`).
- **Decisión:** DEC-045 (sección de Estudiantes y ficha de la empresa) y DEC-046 (lista de vacantes y
  "Retirar vacante").
- **Resuelto en la parte de estudiantes (2026-11-05, KAN-45):** sección Estudiantes con búsqueda y ficha (`/admin/estudiantes`). Corregir la matrícula es de KAN-35, y las vacantes, de KAN-46.
- **Resuelto en la parte de vacantes (2026-11-17, KAN-46):** lista `/admin/vacantes` con filtro por empresa y estado, sección «Vacantes» en la ficha de la empresa y «Retirar vacante» con motivo (RN-ADM-06, RN-VAC-12). La tarjeta «Vacantes Activas» cuenta lo mismo que el catálogo y lleva a la lista.

### HZ-49 · Las direcciones públicas se pueden recorrer
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `src/lib/hash.ts:8-22` ofusca el ID con una sal fija y reversible, y `decodeId` acepta
  también números directos (`:61-66`). Se pueden recorrer `/perfil-publico-empresa/1..N`.
- **Impacto:** hoy revela todas las empresas, incluidas rechazadas y sin enviar. Con DEC-027 solo
  quedarían visibles las aprobadas.
- **Relacionado:** HZ-76 (el enlace cifrado de `/p` también se podría recorrer).
- **Mitigado (2026-11-20, KAN-39):** las direcciones no cambian, pero recorrerlas solo muestra empresas aprobadas.
  Mientras `decodeId` acepte números, se pueden seguir recorriendo.

### HZ-51 · La ubicación cuenta como capturada por valores por defecto
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:** `Empresa.estado` y `municipio` tienen valores por defecto ("Quintana Roo", "Othón P.
  Blanco", `prisma/schema.prisma:242-243`); el registro no los asigna, así que una empresa nueva ya suma
  el 10 % de ubicación (`src/lib/perfilEmpresa.ts:61-66`) y arranca en 15 %.
- **Resuelto (2026-11-19, KAN-36):** la migración `kan36_revision_empresa` quita los valores por defecto; una
  empresa nueva arranca en 5 %.


### HZ-52 · Nadie puede cambiar el nombre comercial ni el correo de una cuenta
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** `nombre_comercial` solo se escribe al registrarse (`src/actions/registroEmpresa.ts:71,158`);
  ninguna acción actualiza `User.correo`; la empresa no tiene pantalla de configuración.
- **Impacto:** si el reclutador deja la empresa, conserva el acceso a los CVs y la empresa no puede
  abrir otra cuenta (RFC único).
- **Decisión:** DEC-018 (cambio de correo y de nombre comercial); pantalla del admin en DEC-045.
- **Resuelto (2026-11-18, KAN-38):** la empresa cambia su correo desde «Cuenta» con su contraseña y un código
  en el correo nuevo; el admin cambia el correo (con motivo y enlace para crear la contraseña) y el nombre
  comercial desde la ficha. Se cierran las demás sesiones, la cola pasa al correo nuevo y queda en la
  bitácora (RN-EMP-16).

### HZ-53 · La CSF no se borra si nunca se envía, su revisión se sobrescribe y no se registra quién la descarga
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** solo se borra al revisar, rechazar, pedir correcciones, reactivar o cambiar RFC/razón
  social (`src/actions/adminEmpresas.ts:142-151,174-182,220-229,269-278,380-389`); una CSF subida en
  SIN_ENVIAR o REQUIERE_CAMBIOS sin enviar se queda indefinidamente. El resultado y el revisor se
  sobrescriben en cada ciclo. La ruta de descarga
  (`src/app/api/admin/empresas/[id]/constancia-fiscal/route.ts`) no registra quién descarga.
- **Impacto:** el aviso de privacidad promete otra cosa (`src/app/aviso-de-privacidad/page.tsx:118`).
- **Decisión:** DEC-021 (retención, historial y registro de descargas de la CSF); bitácora en DEC-050.
- **Resuelto (2026-11-18, KAN-38):** cada descarga y cada revisión quedan en la bitácora, que no se sobrescribe,
  y la ficha de la empresa las muestra; la CSF que no se envió a revisión se borra a los 30 días en la tarea
  diaria (RN-EMP-12). El aviso de privacidad sigue esperando la revisión con Vinculación (DEC-076).

### HZ-54 · Textos de pantalla que contradicen el comportamiento
- **Severidad:** ⚪ Bajo · **Verificado**
- **Evidencia:**
  - "Esta empresa perderá su acceso público…" al suspender (`RevisionWizardClient.tsx:570`): sigue
    entrando y su perfil sigue visible. **Resuelto (KAN-36):** dice que sus vacantes abiertas se pausan y a
    qué estado volverá (texto provisional).
  - "Rechazo Definitivo… veredicto final" (`:535-537`): el admin puede reactivarla. **Resuelto (KAN-36):**
    «Rechazar solicitud» aclara que la escuela puede reabrirla (texto provisional).
  - "Cuenta Suspendida Temporalmente" (`empresa/(dashboard)/inicio/page.tsx:210`): no existe un plazo.
    **Resuelto (KAN-37):** «Tu cuenta está suspendida», qué implica y el día en que se cierran sus postulaciones
    (texto provisional).
  - "Tu cuenta corporativa está siendo revisada…" para cualquier estado no aprobado
    (`src/components/empresa/VacantesClient.tsx:115`), incluida la suspensión. **Resuelto (KAN-37):** el aviso
    cambia según el estado (`avisoVacantesEmpresa`, textos provisionales).
  - "Penalizadas sin acceso" en el panel admin (`admin/(dashboard)/page.tsx:54`): sí tienen acceso.
    **Resuelto (KAN-37):** «Sin candidatos y con vacantes pausadas» (texto provisional).
  - "Los alumnos de los últimos cuatrimestres aplican…" (`src/app/acerca-de/AcercaDeClient.tsx:160`):
    cualquier estudiante puede postular (D-03, DEC-044). **Resuelto (KAN-51):** dice «Cualquier estudiante
    o egresado con su cuenta verificada se postula a las vacantes que le interesan, sin importar su
    cuatrimestre.» (texto provisional).
  - La ayuda pública (`src/components/PublicHelpCenter.tsx:24`) pedía «CV y experiencia» para postular.
    **Resuelto (KAN-51):** enumera lo básico de RN-POS-02 y dice que la foto y la experiencia no son
    obligatorias (texto provisional).
  - El correo de cambio de estado sin mensaje dice "…ahora se encuentra en estado: EN_REVISION", con el
    nombre interno del estado (`src/actions/postulaciones.ts:690-692`). DEC-040 define los textos
    predeterminados.
- **Ticket:** ajustar los textos al implementar DEC-023, DEC-026 y DEC-044.
- **Resuelto en parte (KAN-41):** ningún aviso ni correo de una decisión muestra el nombre interno de un estado;
  el modal de decisión, el expediente y la tabla de candidatos usan las etiquetas. Los demás textos son de
  KAN-36 y KAN-37.
- **Resuelto (KAN-36 y KAN-37):** los textos del rechazo y de la suspensión (admin, panel de la empresa, «Mis
  Vacantes» y Dashboard) dicen lo que pasa.

### HZ-62 · El estudiante ve la vacante actual, no las condiciones con las que postuló
- **Severidad:** 🟡 Medio · **Verificado**
- **Evidencia:** al postular se guarda `vacante_snapshot` (título, descripción, contrato, modalidad,
  ubicación, horario, sueldo y empresa; `src/lib/postulaciones/snapshot.ts:171-184`), pero ninguna
  pantalla lo muestra. "Mis postulaciones" consulta la vacante actual
  (`src/app/(dashboard)/mis-postulaciones/page.tsx:61-64`) y "Detalles" la abre
  (`src/components/ModalDetalleVacante.tsx:59-139`); el expediente de la empresa solo usa el título del
  snapshot (`src/app/perfil-estudiante-snapshot/[id]/page.tsx:87,162-163`). Editar una vacante con
  postulantes permite cambiar sueldo, modalidad y ubicación sin avisar (`src/actions/vacantes.ts:242-263`).
- **Impacto:** un estudiante que postuló a "$12,000, remoto" ve "$8,000, presencial" sin aviso. La spec
  decía que conservaba las condiciones originales; era incorrecto.
- **Mitigado (KAN-40):** con postulantes, las condiciones ya no se pueden editar (RN-VAC-09), así que la
  vacante actual coincide con lo que el estudiante aceptó.
- **Decisión:** DEC-034 bloquea las condiciones con postulantes.
- **Resuelto (KAN-42):** «Detalles» sigue con la vacante actual, que desde KAN-40 conserva las condiciones con
  que el estudiante postuló (DEC-034).

### HZ-64 · La empresa no tiene ningún dato de contacto del estudiante fuera del chat
- **Severidad:** 🟠 Alto · **Verificado**
- **Evidencia:** `Estudiante` no tiene campo de teléfono (`prisma/schema.prisma:162-200`); la copia del
  perfil no incluye el correo de la cuenta (`src/lib/postulaciones/snapshot.ts:128-141`); el ícono de
  sobre del expediente muestra la matrícula (`src/app/perfil-estudiante-snapshot/[id]/page.tsx:223-224`).
  Solo el CV generado en Joby lleva el correo (`src/actions/cvGenerator.ts:87`).
- **Impacto:** "Seleccionada" significa continuar fuera de Joby (DEC-030), pero sin chat la empresa no
  tiene cómo contactar al estudiante.
- **Decisión:** DEC-037: al seleccionar, la empresa ve el correo y un teléfono opcional.
- **Resuelto (KAN-41):** `Estudiante.telefono` opcional (paso 1 del perfil, formato abierto); del seleccionado,
  el expediente muestra el correo de la cuenta y el teléfono, y ya no muestra la matrícula junto al sobre
  (RN-POS-15).

### HZ-72 · La empresa y el admin no tienen campana
- **Severidad:** 🟡 Medio · **Verificado en código**
- **Evidencia:** solo el panel del estudiante tiene campana (`DashboardShell.tsx:41-71`);
  `DashboardShellEmpresa.tsx` y `DashboardShellAdmin.tsx` no la incluyen, y `/notificaciones` exige
  perfil de estudiante (`src/app/(dashboard)/layout.tsx:29-31`). Los avisos que se crean para ellos
  (plaza confirmada o declinada, recordatorio de acreditación, consultas de soporte, postulación nueva)
  se guardan y nadie los ve.
- **Decisión:** DEC-053 (empresa) y DEC-055 (admin): ambos tienen campana.
- **Resuelto (2026-11-22, KAN-43):** la empresa y el admin tienen campana en celular y en computadora, con su página
  «Ver todas» (`/empresa/notificaciones`, `/admin/notificaciones`); una empresa o un admin que abre `/notificaciones`
  va a su panel.

### HZ-73 · Interruptor de alertas activado por defecto que no hace nada
- **Severidad:** ⚪ Bajo · **Verificado en código**
- **Evidencia:** el registro muestra "Alertas inteligentes de vacantes afines" (estudiante) y "Avisos
  sobre candidatos altamente calificados" (empresa) ya activados (`src/app/registro/page.tsx:131,141`);
  ninguna pantalla permite cambiarlo; solo lo lee `despacharNotificacionesNuevaVacante`
  (`src/lib/empleos/matchingNotificaciones.ts:68-150`), que nadie llama y cuyo enlace `/vacantes/{id}`
  no existe. El aviso de privacidad promete esas alertas (`aviso-de-privacidad/page.tsx:160`).
- **Decisión:** DEC-057: se quitan los interruptores y, con Vinculación, la promesa del aviso.
- **Resuelto en parte (2026-11-22, KAN-43):** el registro ya no muestra los interruptores ni guarda la preferencia. La
  promesa del aviso de privacidad sigue, hasta revisarla con Vinculación (DEC-076).
- **Resuelto (2026-11-30, DEC-093, lote 10):** el aviso de privacidad y los términos ya no prometen alertas por
  compatibilidad. Vinculación los revisa después (DEC-076).

### HZ-77 · CV con IA sin límite de uso, sin control de rol y con borrado de datos del perfil
- **Severidad:** 🟠 Alto · **Verificado en código**
- **Evidencia:**
  - **Costo sin tope:** el límite de 3 usos al mes está comentado
    (`src/app/api/perfil/importar-ia/route.ts:48-77`); `cv-upload` hace 2 llamadas a MiniMax por archivo
    y no las registra; `AIUsageLog` guarda 0 tokens y nadie lo lee.
  - **Cualquier rol con sesión** puede llamar `cv-upload`, `cv-assistant` y `cv-optimize`
    (`cv-upload/route.ts:133-138`, `cv-assistant/route.ts:79-84`, `cv-optimize/route.ts:81-86`);
    `cv-optimize` no lo usa ninguna pantalla pero está expuesto.
  - **Borra datos:** importar deja la biografía vacía y las habilidades en `[]` si la IA no las trae, y
    borra toda la educación y las experiencias declaradas (`importar-ia/route.ts:100-170`); el aviso
    solo menciona experiencias, habilidades e idiomas. Sin biografía o habilidades, el estudiante ya no
    puede postular (DEC-039). `importar-ia` además acepta cualquier dato del navegador.
  - **Privacidad:** el CV completo se envía a MiniMax, que el aviso de privacidad no menciona
    (`src/app/aviso-de-privacidad/page.tsx:183`); la respuesta de la IA queda en los logs
    (`cv-upload/route.ts:299`, `cv-assistant/route.ts:182`). Si solo existe `GEMINI_API_KEY`, esa clave
    se manda a MiniMax (`cv-upload/route.ts:102`).
- **Decisión:** DEC-060: interruptor para apagarlo; límite y correcciones al trabajarlo.
- **Resuelto (2026-11-23, KAN-48), menos el aviso de privacidad:**
  - **Costo:** analizar un CV es una sola llamada, antes eran dos, y el texto del PDF tiene tope (40,000 caracteres).
    El límite de RN-GEN-02 se reserva antes de llamar, cuenta en cuanto MiniMax responde y guarda los tokens.
  - **Rol:** solo estudiantes con su cuenta activa (`estudianteParaIa`).
  - **Datos:** importar ya no deja vacía ninguna sección que llegue sin datos, y el aviso dice todo lo que reemplaza.
    `importar-ia` valida los tamaños de lo que llega del navegador.
  - **`cv-optimize`:** se borró.
  - **Registros:** ya no se escriben la respuesta de la IA ni el cuerpo de los errores de MiniMax.
  - **Pendiente:** mencionar a MiniMax en el aviso de privacidad (DEC-060, DEC-076). El respaldo a `GEMINI_API_KEY`
    sigue como lo documenta `.env.example`.
- **Aviso de privacidad (2026-11-30, DEC-093, lote 10):** con `INTERRUPTOR_CV_IA` encendido, el aviso dice que el
  texto del CV o de la consulta se procesa para sugerir contenido, nombra a MiniMax entre los encargados y aclara que
  Joby solo guarda cuántas veces se usó; los términos dicen que las sugerencias son orientativas. Apagado, no lo
  mencionan. Vinculación lo revisa después (DEC-076).

### HZ-103 · El CV que genera Joby lleva el correo del estudiante, así que la empresa lo ve antes de seleccionarlo
- **Severidad:** ⚪ Bajo · **Verificado en código** (2026-11-09, revisión de KAN-41)
- **Evidencia:** el generador pone el correo de la cuenta en el PDF (`src/actions/cvGenerator.ts:87`) y, al
  postular con ese CV, se copia en la postulación (`cv_url_snapshot`, `src/actions/postulaciones.ts:173`).
  La empresa lo lee en el expediente aunque no haya seleccionado al estudiante.
- **Impacto:** RN-POS-15 (DEC-037) dice que la empresa ve el correo solo al seleccionar, y el modal de
  postular avisa «Si la empresa te selecciona, verá tu correo y tu teléfono». Viene de antes de KAN-41; el
  teléfono no está en el CV.
- **Pregunta al PM:** ¿se quita el correo del CV que genera Joby, o se acepta porque el estudiante lo eligió
  al generarlo (como en un CV propio)?
- **Resuelto (PM, 2026-11-12; KAN-42):** se acepta: la empresa ve el CV completo desde que el estudiante
  postula, con los datos que traiga, y Joby no lo modifica (precisión de DEC-037). El modal de postular ya no
  promete otra cosa: «Tu CV lo ve desde que te postulas, con los datos que incluya.»

### HZ-104 · Un interbloqueo en una escritura de Prisma no se reintenta, y cerrar una vacante puede cruzarse con la baja o la desactivación de un candidato
- **Severidad:** 🟡 Medio · **Verificado** (2026-11-17, revisión de KAN-46). El interbloqueo en un `create` se
  reprodujo contra PostgreSQL; el cruce con la baja es por lectura de código.
- **Evidencia:**
  - `ejecutarTransaccionSeleccion` (`src/lib/postulaciones/transaccion.ts:16-19`) reintenta P2034, y P2010 con
    40P01 o 40001. Un 40P01 dentro de un `create` de Prisma llega como `PrismaClientUnknownRequestError`, sin
    código, así que no se reintenta y el usuario ve un error genérico. Afecta a todas las transacciones que lo
    usan.
  - El cierre compartido (`responderPendientesAlCerrar`, `src/lib/postulaciones/cierreVacante.ts`) bloquea
    Empresa → Vacante → Postulación y después crea las notificaciones de los estudiantes. Esas inserciones toman
    la cuenta de cada uno (`FOR KEY SHARE`, por la llave foránea). La baja y la desactivación de un estudiante
    toman su cuenta `FOR UPDATE` y después las empresas de sus postulaciones (`bloquearCuentaCascada`,
    `bloquearCascadasCuenta`).
- **Impacto:** si se usa «Cerrar vacante» o «Retirar vacante» justo cuando un candidato pide su baja o la
  escuela lo desactiva, PostgreSQL aborta una de las dos transacciones tras ~1 s y no se reintenta. Nada queda
  a medias, porque todo va en una transacción, pero la acción falla y hay que repetirla.
- **Relacionado:** el retiro por la escuela ya toma la cuenta de la empresa antes que su Empresa (KAN-46), con
  una prueba contra PostgreSQL.
- **Sugerencia:** reconocer 40P01 y 40001 también en `PrismaClientUnknownRequestError`, o bloquear las cuentas
  de los estudiantes antes que la Empresa.
- **Más detalles (2026-11-18, revisión de KAN-38):** la cola de correos (`src/lib/notificaciones/outboxProcessor.ts`)
  bloquea Empresa → Vacante → Postulación y después crea la notificación de la empresa, que toma su cuenta
  (`FOR KEY SHARE`). El cambio de correo de una empresa toma su cuenta `FOR UPDATE` y después su Empresa, como
  la desactivación. Si coinciden, PostgreSQL aborta una (verificado con dos sesiones de psql). La cola usa
  `$transaction` sin reintento, así que gasta uno de sus cuatro intentos y lo vuelve a intentar más tarde.
- **Resuelto (2026-11-30, sin ticket, lote 7):** `ejecutarTransaccionSeleccion` también reintenta el interbloqueo o la
  serialización que Prisma entrega sin código (`PrismaClientUnknownRequestError` con 40P01 o 40001 en el mensaje,
  `esAbortoRecuperable`). La transacción completa se repite hasta 3 veces; el orden de los bloqueos no cambió.

### HZ-105 · Si algún día se borra una empresa, su bitácora y su cola conservarían los correos y nombres de sus responsables
- **Severidad:** ⚪ Bajo · **Verificado por lectura** (2026-11-18, revisión de KAN-38). Latente: hoy no pasa.
- **Evidencia:**
  - El cambio de correo guarda en la bitácora el correo, el nombre y el cargo de la persona anterior y de la
    nueva (`src/lib/empresas/cambioCorreo.ts`, `aplicarCambioCorreo`).
  - `anonimizarBitacoraDeEstudiante` (`src/lib/cuentas/bitacora.ts`) solo vacía los registros de estudiantes.
  - El borrado de cuentas (`src/lib/tareaDiaria/cuentasProgramadas.ts`) borra la cola solo por el correo actual;
    los avisos al correo anterior se quedan.
- **Impacto:** DEC-050 dice que la bitácora se conserva sin datos personales cuando se borra la cuenta. Hoy no
  aplica: la empresa no se da de baja sola (RN-CTA-13) y la purga de registros sin verificar no alcanza a una
  cuenta que cambió de correo.
- **Sugerencia:** cuando exista la baja o el borrado de empresas, vaciar `antes` y `despues` de la bitácora con
  objetivo EMPRESA y borrar la cola por los correos que aparecen en ella.
- **Pospuesto (2026-11-30):** sigue sin camino que lo provoque. La baja solo existe para estudiantes
  (`suspenderCuentaEstudiante` exige el rol ESTUDIANTE) y nadie borra empresas (RN-CTA-13). No se escribe código para un
  borrado que no existe: la regla quedó en RN-CTA-13 para quien implemente la baja o el borrado de empresas.

### HZ-106 · El aviso de una solicitud de seguimiento enlaza a un perfil que no existe
- **Severidad:** ⚪ Bajo · **Verificado** (lectura del código, KAN-39)
- **Evidencia:** `src/actions/comunidad/solicitudesSeguimiento.ts:115` arma el enlace de la notificación con
  `/p/${receptorPerfilId}`: el id del perfil de comunidad de quien recibe la solicitud, no un enlace de `/p` (antes,
  el id cifrado; desde KAN-39, el firmado). Abrirlo da 404. Los `revalidatePath("/p/…")` de las líneas 123 y 233
  tampoco corresponden a ninguna página.
- **Impacto:** quien recibe una solicitud de seguimiento no llega desde el aviso a ver quién la mandó.
- **Sugerencia:** enlazar a donde se aceptan las solicitudes, o al perfil de quien la mandó con
  `urlPerfilPublico` si compartió su perfil. Es de comunidad (DEC-058, se define después).
- **Resuelto (2026-11-29, sin ticket):** el aviso lleva al perfil público de quien la mandó (`urlPerfilPublico`), donde
  están «Aceptar» y «Rechazar», si lo compartió; si no, va sin enlace. Se quitaron los dos `revalidatePath("/p/…")`.
  **Queda para cuando se defina la comunidad:** no hay una lista de solicitudes recibidas
  (`obtenerSolicitudesSeguimientoRecibidasAction` no la usa ninguna pantalla), así que la solicitud de quien no compartió
  su perfil, o de una empresa, no se puede contestar.
- **Retirado (2026-12-02, DEC-097):** ya no hay solicitudes de seguimiento; sus avisos guardados no se muestran.

### HZ-107 · En `/p`, una experiencia en una empresa de Joby dice «Empresa externa»
- **Severidad:** ⚪ Bajo · **Verificado** (en Chrome, KAN-39)
- **Evidencia:** `src/app/p/[id]/page.tsx` muestra `exp.empresaNombreExterno ?? "Empresa externa"` y no lee la
  empresa de la experiencia, así que una estadía en una empresa registrada sale como «Empresa externa».
- **Resuelto (2026-11-20, KAN-39):** `/p` lee la empresa de la experiencia: su nombre comercial, o «Usuario no
  disponible» si ya no se muestra (RN-GEN-05).

### HZ-108 · Se puede publicar en el muro una experiencia sin confirmar o rechazada
- **Severidad:** 🟡 Medio · **Verificado** (lectura del código, revisión de KAN-39)
- **Evidencia:** `publicarTarjetaLogroAction` (`src/actions/experiencias/publicacion.ts:37-101`) no revisa
  `estatusConfirmacion` antes de poner `compartidaEnMuro`. La pantalla solo ofrece «Presumir en Muro» con las
  confirmadas, pero llamando la acción a mano se publica una DECLARADA o RECHAZADA_EMPRESA.
- **Impacto:** la tarjeta de logro del muro la presenta como acreditada. En el perfil público de la empresa ya no
  aparece: desde KAN-39 solo se listan las confirmadas.
- **Sugerencia:** exigir en el servidor los mismos estados que la pantalla. Parecido a HZ-79; es de comunidad
  (DEC-058).

### HZ-109 · El interruptor de comunidad de la app borra la presentación y las propuestas
- **Severidad:** ⚪ Bajo · **Verificado** (lectura del código, revisión de KAN-39)
- **Evidencia:** `src/components/mobile/ToggleComunidad.tsx:35-39` llama `actualizarConfiguracionComunidadAction` con
  `permitirPropuestas: false` y `biografiaCorta: null`, porque la acción pide todos los campos.
- **Impacto:** cada vez que el estudiante usa ese interruptor en `/m` pierde su presentación y vuelve a
  «no recibir propuestas».
- **Sugerencia:** que la acción acepte solo los campos que cambian, o que el interruptor mande los valores actuales.
  Es de comunidad (DEC-058).
- **Resuelto (2026-11-29, sin ticket):** `actualizarConfiguracionComunidadAction` guarda solo los campos que recibe, y el
  interruptor de la app manda solo `presenciaSocialActiva`.

### HZ-110 · El vencimiento de reservas de plaza quedó sin uso
- **Severidad:** ⚪ Bajo · **Verificado** (KAN-47)
- **Evidencia:** `src/lib/postulaciones/expirarReservas.ts` solo lo llama `responderOfertaPlaza.ts`, y a este no lo
  llama nadie desde que no hay plazas (DEC-024, KAN-41). Siguen en el repositorio con sus pruebas.
- **Impacto:** ninguno en el uso; es código que confunde (el ticket de KAN-47 lo citaba como algo vigente).
- **Sugerencia:** borrarlos junto con `AsignacionPlaza` cuando se limpie lo de plazas.
- **Resuelto (2026-11-30, sin ticket, lote 7):** se borraron `expirarReservas.ts`, `responderOfertaPlaza.ts` y sus
  pruebas, y `bloquearAsignacion` y `contarOcupacionVigente`, que solo ellos usaban. **Queda:** el modelo
  `AsignacionPlaza` y sus lecturas en la eliminación de vacantes y en las bajas; quitarlo necesita una migración.

### HZ-111 · El script del primer superadmin guarda el correo sin normalizar
- **Severidad:** ⚪ Bajo · **Verificado en código** (KAN-47)
- **Evidencia:** `crearSuperAdminDesdeEntorno` (`src/scripts/superAdmin.ts`) guarda `ADMIN_EMAIL` tal cual; el login
  normaliza el correo a minúsculas (`normalizarCorreo`) y lo busca exacto.
- **Impacto:** si `ADMIN_EMAIL` lleva mayúsculas, el primer superadmin no puede entrar.
- **Resuelto (2026-11-22, KAN-47):** el script guarda `ADMIN_EMAIL` sin espacios y en minúsculas, como lo busca el login.

### HZ-112 · El enlace «Revisar candidatos» del recordatorio no abre la vacante
- **Severidad:** 🟡 Medio · **Verificado** (KAN-43, con una prueba que codifica y decodifica el id)
- **Evidencia:** el recordatorio de candidatos sin respuesta (`src/lib/tareaDiaria/candidatosSinRespuesta.ts`) armaba
  `/empresa/candidatos/<id>` con `encodeId` de `@/lib/hash`, pero esa página lee el id con `decodeId` de
  `@/lib/utils/hash` (sqids), que devuelve `null` para el otro formato. Lo mismo pasaba con el enlace que
  `vacanteEliminacion.ts` busca en los avisos de una vacante antes de dejarla eliminar.
- **Impacto:** el botón del correo de los días 15 y 27 no llevaba a los candidatos, y un aviso con el enlace correcto no
  frenaba la eliminación de su vacante.
- **Resuelto (2026-11-22, KAN-43):** `rutaCandidatosVacante` (`src/lib/vacanteUrls.ts`) arma ese enlace con el
  codificador que usa la página, y lo usan el recordatorio, su aviso en la campana, las postulaciones sin abrir y
  `vacanteEliminacion.ts`.

### HZ-113 · En Vercel, un archivo de más de 4.5 MB truena con un error técnico
- **Severidad:** 🟡 Medio · **Verificado** (límite documentado de Vercel; revisado al analizar el hosting, P-GEN-06)
- **Evidencia:** Vercel no acepta peticiones de más de 4.5 MB: responde 413 (`FUNCTION_PAYLOAD_TOO_LARGE`) antes de que
  llegue a Joby. Joby dejaba subir 5 MB:
  - el CV del perfil (`MAX_BYTES_CV`);
  - el CV de una postulación (`src/actions/postulaciones.ts`);
  - los documentos del chat (`src/actions/chat/documentos.ts`).

  `next.config.ts` permitía 6 MB en las acciones del servidor.
- **Impacto:** un estudiante con un PDF de entre 4.5 y 5 MB veía un error técnico al subirlo o al postularse, en lugar
  de un mensaje que le dijera qué hacer.
- **Resuelto (2026-11-23, antes de producción):** `src/lib/limitesSubida.ts` pone el tope en 4 MB, con margen para el
  resto del formulario. Lo usan:
  - el CV del perfil, la postulación y el chat;
  - `validarPdfSeguro` por defecto;
  - las pantallas, que avisan antes de enviar: «El archivo no debe pesar más de 4 MB.».

  `next.config.ts` queda en 4.5 MB. La constancia fiscal ya era de 4 MB, y las imágenes de 2 y 3 MB.

### HZ-114 · El estudiante no puede pedirle a una empresa que confirme su experiencia
- **Severidad:** ⚪ Bajo · **Verificado en código** (revisión de la portada, 2026-11-25)
- **Evidencia:** la «Insignia Verificada de Empresa» existe en el código (`otorgarInsigniaEmpresaAction`, la bandeja
  `/empresa/experiencias`), pero ninguna pantalla deja pedirla:
  - `ModalExperiencia.tsx` guarda toda experiencia como externa (`empresaId: null`); la lista de empresas que recibe
    no se usa;
  - ningún componente llama a `solicitarConfirmacionEmpresaAction`, que además rechaza las experiencias sin empresa;
  - desde DEC-065 nada liga una experiencia a una postulación aceptada, así que «Recordar» no tiene qué mostrar;
  - una experiencia confirmada no lleva marca en `/p`; solo suma un contador en `/perfil`.
- **Impacto:** la bandeja de confirmaciones de la empresa nunca recibe nada; anunciar las insignias sería prometer algo
  que no pasa. La portada ya no las anuncia (DEC-086).
- **Ticket:** — (experiencias e insignias se definen después, DEC-058). Si se encienden: dejar elegir una empresa de
  Joby al capturar la experiencia, el botón «Pedir confirmación» y la marca en `/p`.
- **Avance (2026-11-29, DEC-090):** quedan apagadas con `INTERRUPTOR_ACREDITACIONES`, sin rastro en las pantallas; lo
  que falta definir para encenderlas está en P-GEN-07.

### HZ-115 · Una empresa recién registrada no puede subir su primera foto de instalaciones
- **Severidad:** 🟠 Alto · **Verificado** (prueba de punta a punta con navegador, 2026-11-26)
- **Evidencia:** `registrarEmpresa` creaba la empresa sin `fotos_empresa`, y la columna (`TEXT[]` sin valor por
  defecto) quedaba en NULL. Prisma la lee como `[]`, y `agregarFotoEmpresa` condiciona la escritura a la lista observada
  (DEC-070) con `fotos_empresa: { equals: [] }`, que no encuentra un NULL. La escritura no cambiaba nada y la empresa
  veía «El perfil o el estado de tu empresa cambió. Recarga la página e intenta de nuevo.», también al recargar.
  Las empresas de `prisma/seed.ts` no lo tenían porque se crean con `fotos_empresa: []`.
- **Impacto:** sin al menos una foto el perfil no llega al 100 %: ninguna empresa nueva podía enviar su solicitud ni
  publicar vacantes.
- **Resuelto (2026-11-28, sin ticket):** la empresa se registra con `fotos_empresa: []`, y `agregarFotoEmpresa` y
  `eliminarFotoEmpresa` aceptan como lista vacía tanto `[]` como NULL (`condicionFotosObservadas`), para las que ya se
  hayan registrado. Sin migración.

### HZ-116 · Al guardar su nombre por primera vez, el panel del admin se queda en «Guardando...»
- **Severidad:** ⚪ Bajo · **Verificado** (prueba de punta a punta con navegador, 2026-11-26)
- **Evidencia:** el layout de `/admin` muestra «Bienvenido al Sistema» mientras el admin no tiene nombre.
  `completarPerfilAdmin` guardaba sin refrescar ese layout, y la pantalla hacía `router.push("/admin")` y
  `router.refresh()` sobre la misma página: salía «¡Perfil actualizado!» y el botón seguía en «Guardando...» hasta
  recargar.
- **Impacto:** le pasa una vez a cada admin sin nombre, empezando por el superadmin de producción, que
  `src/scripts/superAdmin.ts` crea sin nombre.
- **Resuelto (2026-11-28, sin ticket):** la acción refresca el layout (`revalidatePath("/admin", "layout")`) y la
  pantalla solo navega al inicio del panel.

### HZ-117 · Algunas pantallas muestran valores internos en vez de su nombre
- **Severidad:** ⚪ Bajo · **Verificado** (prueba de punta a punta, 2026-11-26)
- **Evidencia:** se ven los valores de la base («TIEMPO_COMPLETO», «MEDIO_TIEMPO», «HIBRIDO», «ESTADIA»,
  «PRESENCIAL») en:
  - las tarjetas de «Mis Vacantes» de la empresa;
  - el detalle de la vacante en el perfil público de la empresa (`/perfil-publico-empresa/…?vacante=…`);
  - las recomendaciones de «Buscar Vacantes» del estudiante.

  `/vacantes` y los filtros ya usan los nombres («Tiempo completo», «Híbrido», «Estadía»).
- **Impacto:** se ve sin terminar; «HIBRIDO» además va sin acento.
- **Ticket:** — (detalle de pantalla).
- **Resuelto (2026-11-29, sin ticket):** una sola tabla de nombres (`src/lib/etiquetasVacante.ts`) en todas las
  pantallas que los mostraban: «Mis Vacantes» y su detalle, el detalle público de la vacante, `/inicio` y sus
  recomendaciones, el catálogo `/vacantes`, el muro de comunidad, la cartelera, y los tipos de contrato del perfil, del
  perfil público, de la copia que ve la empresa y del menú del estudiante («Estadía» con acento).

### HZ-118 · En `/vacantes`, «Publicada» dice el día siguiente a partir de las 19:00 de Chetumal
- **Severidad:** ⚪ Bajo · **Verificado** (prueba de punta a punta, 2026-11-26)
- **Evidencia:** `src/app/vacantes/page.tsx` muestra `createdAt` con `formatearFechaGuardada`, que es para fechas de
  calendario guardadas a medianoche UTC (como `fecha_limite`). `createdAt` es un instante: va con `formatearInstante`,
  que usa la hora de Chetumal.
- **Impacto:** una vacante publicada a las 22:00 del 26 aparece como «Publicada 27 nov».
- **Ticket:** — (detalle de pantalla).
- **Resuelto (2026-11-30, sin ticket, lote 7):** «Publicada» usa `formatearInstante`, con el día de Chetumal; la fecha
  de cierre sigue con `formatearFechaGuardada`, porque es de calendario.

### HZ-119 · El panel de `/login` y el formulario de experiencia prometen cosas que Joby no hace
- **Severidad:** ⚪ Bajo · **Verificado** (prueba de punta a punta, 2026-11-26)
- **Evidencia:**
  - el panel lateral de `/login` dice «100% Convenios Acreditados», «empresas vinculadas formalmente con la UT
    Chetumal», «Directo Vinculación Inmediata» y, para empresas, «100% Validación Universitaria», frases que DEC-086
    quitó de la portada;
  - `ModalExperiencia` dice que una estadía aceptada en Joby «aparecerá automáticamente» en «Insignias Verificadas»,
    lo que no pasa (HZ-114), y tiene una errata («Si te postularas y fuiste aceptado»);
  - la postulación ofrece «Snapshoot de tu archivo guardado».
- **Impacto:** las mismas promesas sin sustento que se quitaron de la portada siguen a un clic.
- **Ticket:** — (textos; aplicar el criterio de DEC-086).
- **Avance (2026-11-29):** el aviso de `ModalExperiencia` se quitó junto con el apagado de las acreditaciones
  (DEC-090), porque era falso con o sin ellas (HZ-114). Quedan el panel de `/login` y «Snapshoot».
- **Resuelto (2026-11-30, sin ticket, lote 7):** el panel de `/login` ya no tiene «100% Convenios Acreditados»,
  «Validación Universitaria», «Directo Vinculación Inmediata» ni «empresas vinculadas formalmente»; dice «empresas que
  revisa la UT Chetumal». La postulación dice «Se envía una copia del CV de tu perfil» y «Copia fija de tu postulación»
  en lugar de «Snapshoot».

### HZ-120 · El contador de «Mis Postulaciones» causa un error de hidratación de React
- **Severidad:** ⚪ Bajo · **Verificado** (prueba de punta a punta, 2026-11-28: «Minified React error #418» en la consola)
- **Evidencia:** `CountdownTimer` (`src/app/(dashboard)/mis-postulaciones/PostulacionCard.tsx`) calcula el tiempo
  restante con `Date.now()` al renderizar, en el servidor y otra vez en el navegador. Si cambia el segundo entre los dos
  («EDITABLE: 4:59» contra «4:58»), el texto no coincide.
- **Impacto:** React avisa en la consola y vuelve a pintar esa parte en el navegador; el estudiante no ve nada raro.
- **Resuelto (2026-11-28, sin ticket):** el texto del contador lleva `suppressHydrationWarning`, que es lo que React
  indica para horas y contadores; el intervalo lo corrige en el primer segundo.

### HZ-121 · Desde el Magic Resume, un estudiante puede cambiar los proyectos, la educación y las experiencias de otro
- **Severidad:** 🟠 Alto · **Verificado (código y base de prueba, 2026-11-29)**
- **Evidencia:** `saveMagicCVDraftAction` y `saveMagicCVAction` (`src/actions/cvGenerator.ts`) actualizaban
  `experiencia`, `proyecto` y `educacionExtra` con `update({ where: { id } })`, usando los ids que manda el navegador y
  sin revisar que fueran del estudiante de la sesión. Las demás acciones del perfil sí filtran por `estudianteId`.
- **Impacto:** cualquier estudiante con sesión podía reescribir el nombre y los puntos de los proyectos, la educación y
  las experiencias de otro (los ids son consecutivos), y las empresas verían un perfil alterado. No tenía interruptor.
- **Resuelto (2026-11-29, sin ticket):** las dos acciones usan `actualizarSeccionesPropias`
  (`src/lib/cv/seccionesMagicCV.ts`), que cambia cada fila con `updateMany` filtrado por el estudiante de la sesión; un
  id ajeno o que no es número no cambia nada. Probado en la base de prueba: con la sesión de otro estudiante el proyecto
  no cambia y con la del dueño sí.

### HZ-122 · Los nombres que empiezan con acento se guardan mal
- **Severidad:** ⚪ Bajo · **Verificado (registro en la base de prueba, 2026-11-29)**
- **Evidencia:** `toTitleCase` (`src/lib/toTitleCase.ts`) busca palabras con `/\w\S*/`, y `\w` no incluye letras con
  acento: en «Ángel» la palabra empieza en la «n». Lo usan el registro de estudiantes y empresas, el perfil de empresa y
  el alta de admins.
- **Impacto:** «Luis Ángel» queda «Luis ÁNgel», y lo mismo con Óscar, Úrsula o Élmer, en el perfil, las postulaciones y
  los correos.
- **Resuelto (2026-11-30, sin ticket, lote 6):** `toTitleCase` busca las palabras con `\p{L}` (cualquier letra, también
  con acento). Lo que ya se guardó mal se queda así; la empresa o el admin pueden corregirlo.

### HZ-123 · Las habilidades pierden sus mayúsculas al guardar el perfil
- **Severidad:** ⚪ Bajo · **Verificado (perfil en la base de prueba, 2026-11-29)**
- **Evidencia:** el paso 2 del perfil guarda cada habilidad con la primera letra en mayúscula y el resto en minúsculas
  (`src/actions/perfil/wizard.ts:51`).
- **Impacto:** «TypeScript» queda «Typescript», «PostgreSQL» queda «Postgresql» y «SQL» queda «Sql», en el perfil, la
  copia que ve la empresa y las búsquedas.
- **Resuelto (2026-11-29, DEC-089):** las habilidades se guardan con `normalizarHabilidad` (`src/lib/habilidades.ts`)
  en el perfil, el formulario de vacante, la importación con IA, el Magic Resume y la app: la forma del catálogo si
  corresponde y, si no, como se escribió. `npm run datos:normalizar-habilidades` deja igual las ya guardadas.

### HZ-124 · El Magic Resume no incluye las experiencias que el estudiante captura hoy
- **Severidad:** 🟡 Medio · **Verificado (código y base de prueba, 2026-11-29)**
- **Evidencia:** «Agregar Experiencia» en «Mi Perfil» guarda en `ExperienciaEstudiante`, pero el Magic Resume lee y
  guarda el modelo anterior `Experiencia` (`src/actions/cvGenerator.ts`, `getEstudianteCVDataAction` y
  `generarCVAction`). En la base de prueba, los 6 estudiantes tienen su experiencia en `ExperienciaEstudiante` y ninguna
  en `Experiencia`.
- **Impacto:** el CV que arma el Magic Resume sale sin la trayectoria laboral del estudiante.
- **Resuelto (2026-11-30, sin ticket, lote 7):** el Magic Resume lee las experiencias de «Mi Perfil»
  (`ExperienciaEstudiante` sin `postulacionId`, igual que la copia del perfil al postular): puesto, empresa, fechas y
  una viñeta por renglón de las actividades y del logro (`src/lib/cv/experienciasMagicCV.ts`).
  - Lo que el estudiante retoca ahí se guarda en su borrador del CV, sin cambiar el perfil ni el estado de
    confirmación de la experiencia. Se guarda solo el campo que cambió (puesto, empresa o viñetas).
  - Si después cambia ese mismo campo en «Mi Perfil», el CV muestra lo nuevo del perfil y el retoque deja de valer.
    Dejarlo igual que el perfil borra el retoque.
  - La web ya no escribe el modelo `Experiencia`; se sigue leyendo en algunos lugares (la copia al postular cuando no
    hay otras experiencias, el perfil).

### HZ-125 · El perfil del estudiante y el panel de empresa se desacomodan entre 1024 y 1600 px
- **Severidad:** 🟡 Medio · **Verificado (capturas a 1000 y 1440 px, 2026-11-29)**
- **Evidencia:**
  - **Perfil:** la columna derecha de «Mi Perfil» tomaba 1/3 del ancho entre 1024 y 1279 px y 1/4 desde 1280 px
    (`(dashboard)/perfil/page.tsx`), unos 200 a 260 px. El texto de «Compartir mi Perfil» se partía casi palabra por
    palabra, los nombres de las secciones se cortaban y los botones del QR se salían de la tarjeta, porque se ponían
    lado a lado según el ancho de la ventana (`sm:grid-cols-2`) y no el de la tarjeta.
  - **Panel de empresa:** limitaba todo a 896 px (`max-w-4xl` en `DashboardShellEmpresa.tsx`). A unos 1000 px la
    tabla de candidatos escondía «Ver» y «Decidir» detrás de un scroll horizontal que en Mac no se ve. Además decía
    «1 CANDIDATOS RECIBIDOS» y forzaba las habilidades a mayúsculas.
  - **Admin:** en la ficha de una empresa, un correo largo se salía de la tarjeta «Datos del Reclutador».
- **Resuelto (2026-11-29, sin ticket):**
  - La columna derecha del perfil tiene 22 rem fijos desde 1280 px y va abajo, a todo el ancho, en pantallas menores.
  - Los botones del QR se acomodan por el ancho de la tarjeta (consulta de contenedor).
  - El panel de empresa usa el mismo ancho máximo que el del estudiante (`max-w-7xl`); se revisaron a 1440 px Inicio,
    Mis Vacantes, Perfil Empresarial, Cuenta y Candidatos (Notificaciones tiene su propio ancho).
  - Con poco ancho, la tabla de candidatos esconde las habilidades (abajo de 1280 px) y la fecha de envío (abajo de
    1024 px), para que «Ver» y «Decidir» siempre se vean. Las habilidades siguen en el expediente y la fecha pasa debajo
    del estatus. La página ya no suma su propio margen lateral al del panel.
  - El encabezado dice «1 Candidato Recibido», y las habilidades se ven como se escribieron.
  - El correo se parte para no salirse (`break-all` y `min-w-0`).

### HZ-126 · La campana no se actualiza al marcar avisos en la página y no explica su número
- **Severidad:** ⚪ Bajo · **Verificado (demo local, 2026-11-29)**
- **Evidencia:** el número de la campana suma los avisos sin leer y las postulaciones sin abrir (DEC-068). Al usar
  «Marcar todas como leídas» en `/empresa/notificaciones`, la página actualizaba su lista, pero la campana guardaba su
  propio conteo hasta su siguiente consulta, 30 s después. Aun así seguía en «1», porque ese 1 era una postulación
  sin abrir, que baja al abrir el expediente, y nada lo explicaba. La campana también consultaba con la pestaña oculta.
- **Resuelto (2026-11-29, sin ticket):**
  - La página avisa a la campana (`avisarCambioNotificaciones`) y la campana se actualiza en ese momento.
  - El botón dice qué cuenta («1 postulación sin abrir»), y la campana explica que esas se quitan al abrir cada
    expediente.
  - Con la pestaña oculta no consulta.
  - DEC-068 no cambia.

### HZ-127 · «Ver convocatoria», «Búsqueda rápida» y «Compartir» llevan o dicen algo equivocado
- **Severidad:** 🟡 Medio · **Verificado (código y demo local, 2026-11-29)**
- **Evidencia:**
  - «Ver Convocatoria» de las recomendaciones enlazaba a `/inicio`, la página donde ya está el estudiante
    (`RecomendacionesExplicablesWidget.tsx`).
  - En el perfil público de la empresa, «Búsqueda Rápida» tenía dos botones que al estudiante lo llevaban al mismo
    lugar («Ver todas las vacantes» e «Ir a mi Panel», los dos a `/inicio`), y al visitante sin sesión lo mandaba a
    `/inicio`, que lo redirige al login, en lugar del catálogo público.
  - Con una vacante abierta, «Compartir» decía «Mira las vacantes de…» y el modal del QR ponía «Compartir Oferta» en
    el lugar del nombre de la empresa (`ShareButton.tsx`).
- **Resuelto (2026-11-29, sin ticket):**
  - La recomendación trae el enlace al detalle de la vacante (`urlPerfilPublicoVacante`).
  - El bloque es un solo acceso según quién mira (`elegirAccesoPerfilPublico` en `src/lib/empresas/accesoPerfilPublico.ts`):
    «Explorar vacantes» al catálogo público sin sesión, a `/inicio` para el estudiante, e «Ir a mi panel» para la empresa
    o el admin.
  - Con una vacante abierta se comparte la vacante, con la empresa como subtítulo del QR; el enlace solo lleva la vacante
    si de verdad se abrió (un `?vacante=` inválido ya no se comparte).

### HZ-128 · `/comunidad` y `/empresa/vacantes` a veces avisan de un desfase de hidratación en desarrollo
- **Severidad:** ⚪ Bajo · **Sospecha** (visto en `next dev` el 2026-11-29; no se repitió en la siguiente carga)
- **Evidencia:** React avisa «A tree hydrated but some attributes of the server rendered HTML didn't match» en esas
  dos páginas, de forma intermitente. Lo intermitente apunta a un valor que depende de la hora, calculado al pintar en
  el servidor y otra vez en el navegador. Candidatos: el `min` y el `max` de «Cierre de vacante», que se calculan al
  pintar el formulario de vacante (`src/components/empresa/FormularioVacante.tsx:408-409`), y la fecha de cada
  publicación del muro (`src/components/comunidad/PublicacionCard.tsx:177`).
- **Impacto:** solo un aviso en la consola de desarrollo; React vuelve a pintar esa parte en el navegador.
- **Avance (2026-11-29, lote 4):** en `/perfil-publico-empresa` y `/empresa/comunidad` el atributo que no coincide es
  `bis_skin_checked="1"`, que agrega una extensión del navegador antes de que cargue React. No viene de Joby; falta
  confirmar en un navegador sin extensiones que no quede ningún otro.
- **Resuelto (2026-11-30, sin ticket, lote 8):** se revisó con el Chromium de Playwright, sin extensiones.
  - En `next dev`, 1 de cada 6 cargas de `/comunidad` y `/empresa/vacantes` avisa: no coincide el `aria-controls` que
    Radix pone en la campana de notificaciones (`useId`). Ninguna fecha está involucrada: los dos candidatos de arriba ya
    calculan con la zona de Chetumal y dan lo mismo en el servidor y en el navegador.
  - Con la compilación de producción (`next start`), 24 cargas de esas páginas sin desfase: la campana siempre apunta a
    su panel. Es un efecto del modo desarrollo, sin efecto para el usuario.
  - En `/vacantes` sí hubo un desfase real, también en producción; quedó como HZ-133.

### HZ-129 · El muro no muestra lo recién publicado hasta recargar la página
- **Severidad:** 🟡 Medio · **Verificado** (lectura del código, lote 4; comprobado en la demo)
- **Evidencia:** `MuroClient.tsx` guardaba el muro en React Query y nadie lo invalidaba al publicar. Además no usaba la
  primera página que ya trae la página del servidor (la volvía a pedir) y avisaba los errores con un `toast` en cada
  render. Publicar como empresa no recargaba `/empresa/comunidad`.
- **Resuelto (2026-11-29, sin ticket):** los dos modales de publicar invalidan `CLAVE_MURO`; el muro arranca con la
  página del servidor (contada desde que se abrió, para que no pase por nueva si se vuelve a usar) y, si no carga, lo dice
  con «Reintentar»; publicar y retirar recargan los dos muros y el perfil público de la empresa.

### HZ-130 · «Seguir» a una empresa dice algo falso, aparece sin sesión y no recarga su perfil
- **Severidad:** ⚪ Bajo · **Verificado** (lectura del código, lote 4; comprobado en la demo)
- **Evidencia:** `BotonSeguirEmpresa.tsx` decía «Verás sus novedades en tu inicio», pero salen en Comunidad, en
  «Siguiendo». En el perfil público de la empresa el botón salía sin sesión (el servidor responde «No autorizado») y,
  para otra empresa, siempre como «Seguir» aunque ya la siguiera. `seguimientos.ts`, `publicaciones.ts` y
  `empresas/testimonios.ts` recargaban `/perfil-publico-empresa/<id numérico>`, que no es la dirección de la página (lleva
  el id cifrado).
- **Resuelto (2026-11-29, sin ticket):** el texto dice dónde salen; sin sesión, o para la propia empresa, solo se ve
  cuántos la siguen. Con sesión de estudiante o de otra empresa sí sale, aunque todavía no tenga perfil de comunidad (se
  crea al seguir), y si lo tiene se sabe si ya la sigue. Las recargas usan `encodeId`.
- **Retirado (2026-12-02, DEC-097):** ya no se sigue a empresas; el botón y su contador se quitaron.

### HZ-131 · Los avisos de comunidad llevan a una empresa a `/comunidad`, que es del estudiante
- **Severidad:** ⚪ Bajo · **Verificado** (lectura del código, lote 4)
- **Evidencia:** los avisos de «me gusta», compartido, comentario, respuesta y solicitud aceptada llevaban siempre a
  `/comunidad`; una empresa que lo abre ve «Error cargando perfil».
- **Resuelto (2026-11-29, sin ticket):** `rutaMuroComunidad` manda a la empresa a `/empresa/comunidad` y al estudiante a
  `/comunidad`.

### HZ-132 · Una empresa desactivada parece aprobada y activa en el panel, y «Empresas Activas» la cuenta
- **Severidad:** 🟡 Medio · **Verificado** (lectura del código y en la demo, lote 5)
- **Evidencia:** la lista de empresas (`admin/(dashboard)/empresas/page.tsx`) filtraba solo por el estado de
  verificación y no mostraba el estado de la cuenta, así que una aprobada desactivada seguía en «Aprobadas» sin ninguna
  marca. Las tarjetas del panel (`admin/(dashboard)/page.tsx`) contaban igual: «Empresas Activas» incluía a las
  desactivadas.
- **Resuelto (2026-11-29, sin ticket, DEC-091):** la fila dice «Desactivada», hay pestaña «Desactivadas» y las desactivadas
  ya no salen en las pestañas de su estado ni en sus tarjetas; el panel tiene «Cuentas Desactivadas». La lista y el panel
  usan el mismo filtro (`filtroPestanaEmpresas`).

### HZ-133 · `/vacantes` pesa 298 KB porque lleva cada logo en base64 dos veces, y alguna vez no hidrató
- **Severidad:** 🟡 Medio · **Sospecha** en lo de hidratar (2 cargas de unas 190; no se repitió), **verificado** en el
  peso (2026-11-30, lote 8, demo con 12 vacantes).
- **Evidencia:**
  - Los logos se guardan como `data:image/...;base64` en `Empresa.logo_url` (P-GEN-06) y la tarjeta los pone en un
    `<img>` (`src/app/vacantes/page.tsx`). La página con 12 vacantes pesa 298 KB, y 200 KB son 24 imágenes en base64:
    cada logo va en el HTML y otra vez en los datos de React que Next agrega a la página.
  - Dos cargas, una en `next dev` y otra en `next start`, no hidrataron (error #418 en producción): en el HTML del servidor
    la 4.ª tarjeta llegó sin su `<article>`. No se repitió en unas 190 cargas más (con y sin sesión, con el navegador
    recién abierto y justo después de arrancar el servidor).
  - Next mete esos datos en el flujo del HTML después de una espera, y su propio código advierte que eso depende de cómo
    lleguen los pedazos del HTML (`createFlightDataInjectionTransformStream`). Una página tan pesada lo hace más probable.
    Es la causa probable, no comprobada.
- **Impacto:** cuando pasa, React vuelve a pintar la página en el navegador y el estudiante la ve bien, con un render de
  más. El peso sí afecta siempre: el catálogo es público y se abre desde el celular.
- **Sugerencia:** va con el pendiente «Imágenes y PDF fuera de la base» de [`tickets.md`](tickets.md), que ya proponía
  reducir las imágenes o pasarlas a un servicio de archivos. Además de reducirlas, conviene que las páginas las pidan por
  una dirección (una ruta que lea la imagen y la mande con caché) en lugar de llevarlas dentro del HTML; esa ruta sirve
  igual si después se mudan a disco o a un servicio. Se decide con P-GEN-06 porque toca el manejo de archivos.
- **Resuelto en las imágenes de la empresa (2026-11-30, sin ticket, lote 9; el PM pidió hacerlo antes de P-GEN-06):**
  - Las vistas piden el logo, el banner y las fotos de la empresa por `/api/imagenes/empresa/<id>/<imagen>?v=<huella>`
    (`src/lib/imagenes/imagenesEmpresa.ts` y su ruta). La ruta usa la regla del perfil público: cualquiera si la empresa
    se muestra, y si no, solo ella o un admin activo. Solo sirve JPEG, PNG o WebP y lee solo la columna pedida.
  - La dirección cambia cuando cambia la imagen (`?v=` es su huella). Con la huella vigente, el navegador la guarda un
    día y la CDN una hora; una dirección vieja recibe la imagen actual sin guardarla. Una empresa que deja de mostrarse
    sale de la CDN en una hora como mucho.
  - Vistas: `/vacantes`, `/inicio` y sus recomendaciones, el historial (Mis postulaciones y experiencias), el perfil
    público (también la imagen para compartir, que antes era un `data:` que las vistas previas no muestran), el panel y
    el perfil de la empresa, y la lista y la ficha del admin. Las recomendaciones de `/inicio` y la lista de empresas de
    `/perfil` ya no leen el logo, porque no lo muestran. El avatar de empresa de las publicaciones (comunidad, apagada)
    se muestra sin el optimizador de Next, que rechaza direcciones con `?v=`.
  - Medido con la compilación de producción: `/vacantes` bajó de 298 a 97 KB, el perfil público quedó en 31 KB y la
    ficha del admin en 71 KB, sin imágenes dentro. 50 cargas de `/vacantes` sin desfase de hidratación.
  - Sin cambios: dónde se guardan (siguen en la base), la copia de la postulación (`snapshot.ts`), lo que reciben la
    app (`/api/v1`, `/api/vacantes`) y la pantalla de TV, y el formulario de fotos del paso 3, que sigue trabajando con
    las guardadas. Las fotos de estudiantes siguen dentro del HTML: quién las ve depende de dónde se muestran, así que
    van con P-GEN-06.

### HZ-134 · Quien cierra el aviso de postular sin entrar vuelve a esa vacante al iniciar sesión después desde la portada
- **Severidad:** ⚪ Bajo · **Verificado** (reporte del PM, 2026-11-30, y en código)
- **Evidencia:** «Iniciar Sesión para Postularte» guarda la vacante en una cookie de 24 horas (RN-CTA-16). Si el
  visitante cierra la ventana sin entrar, vuelve a la portada e inicia sesión desde «Iniciar sesión», `loginAction`
  (`src/actions/auth.ts`) encontraba la cookie y lo mandaba a la vacante. El registro ya distinguía ese caso: solo usa la
  vacante si llega desde ella, con su `redirect` (`src/actions/registro.ts`).
- **Impacto:** el estudiante termina en una vacante que no pidió; en un equipo compartido, la de la visita anterior.
- **Resuelto (2026-11-30, DEC-093, lote 10):**
  - Con una cuenta activa, `loginAction` usa la vacante guardada solo si el formulario trae un `redirect` a una
    vacante, como el registro; si no, la descarta. Una empresa nunca la usa y también la descarta.
  - La cuenta sin verificar conserva la vacante de su registro aunque entre sin `redirect`: su acceso a la pantalla del
    código dura 15 minutos y el correo del código lleva al login sin él (lo encontró la revisión del lote).
  - «Iniciar sesión» del registro y «Regístrate» del login se pasan el `redirect` de la vacante
    (`rutaConRedirect`, `src/lib/rutaInterna.ts`), para quien cambia de uno a otro.
  - La ventana de login de la vacante tiene «Cerrar» como nombre accesible (antes el botón no tenía nombre).
  - Pruebas: `src/actions/auth.test.ts`, `src/lib/rutaInterna.test.ts`, `src/app/login/LoginClient.test.tsx`,
    `src/app/registro/registroEstudiante.test.tsx` y el e2e A8b de `e2e/a-registro-acceso.e2e.ts`, que repite el caso
    del PM.

### HZ-135 · La barra inferior de la app no quedaba fija: sus clases `m-*` no estaban definidas
- **Severidad:** 🟡 Medio · **Verificado** en código (2026-12-01, al traer la parte móvil de `feat/movil`)
- **Evidencia:**
  - `MobileBottomNav` usa `m-bottom-nav`, las páginas usan `m-page` y los botones, `m-press`.
  - El README de la app dice que esas clases están en `@layer mobile` de `globals.css`, pero ninguna hoja de estilos
    las definía. La rama de Leonel las agregó en su último commit (`9b71141`, «barra fija»).
- **Impacto:**
  - La barra de la app se dibujaba al final del contenido y no fija abajo.
  - El contenido no dejaba el espacio de la barra, y los botones no daban respuesta al tocarlos.
- **Resuelto (2026-12-01, DEC-095, lote 11):** `globals.css` define `m-shell`, `m-bottom-nav`, `m-page`, `m-press`,
  `m-no-tap-highlight` y `m-safe-*`, con el diseño de Leonel pero sin `!important`. `MobileShell` usa `m-shell`.

### HZ-136 · Borrar una respuesta en la comunidad borraba el hilo completo, con comentarios de otros
- **Severidad:** 🟠 Alto · **Verificado** en código y en el navegador (2026-12-02, revisión antes de encender la
  comunidad)
- **Evidencia:** `eliminarComentarioAction` (`src/actions/comunidad/comentarios.ts`) tomaba el comentario raíz de la
  respuesta (`parentId`) y desactivaba la raíz y todas sus respuestas. El botón de borrar aparecía en todos los
  comentarios, aunque el servidor solo deja borrar al autor del comentario o al de la publicación, y usaba
  `confirm()` y `alert()`.
- **Impacto:** quien borraba su propia respuesta borraba también el comentario de otra persona y el resto de la
  conversación. Cualquiera podía usarlo para borrar comentarios ajenos.
- **Resuelto (2026-12-02, DEC-096, lote 12):**
  - Una respuesta se borra sola y un comentario raíz se lleva sus respuestas.
  - La lista dice si cada comentario es propio y si se puede borrar: el ícono solo sale a quien puede usarlo, y
    «Reportar» no sale en lo propio.
  - La confirmación es en línea.
  - Pruebas en `comentarios.test.ts`, `SeccionComentarios.test.tsx` y el e2e `d-comunidad-beta`.

### HZ-137 · La respuesta recién enviada a un comentario se veía dos veces
- **Severidad:** ⚪ Bajo · **Verificado** en el navegador (2026-12-02, e2e `d-comunidad-beta`)
- **Evidencia:** al responder, `SeccionComentarios` agregaba la respuesta a los datos de la consulta y también a
  `respuestasExtra`, que es para «Ver más respuestas». La pantalla junta las dos listas.
- **Impacto:** la respuesta salía duplicada hasta recargar la página.
- **Resuelto (2026-12-02, DEC-096, lote 12):** la respuesta nueva va solo en los datos de la consulta. Prueba en
  `SeccionComentarios.test.tsx`.

### HZ-138 · La paginación de la comunidad se saltaba un elemento por página y «Ver más respuestas» repetía las visibles
- **Severidad:** 🟡 Medio · **Verificado** en código (2026-12-02, revisión del lote 12)
- **Evidencia:**
  - El muro (`obtenerMuroComunidadAction`), los comentarios, las respuestas y las solicitudes de seguimiento piden
    `limite + 1`, sacan el último con `pop()` y lo devuelven como cursor. La página siguiente usa `skip: 1`, así que
    ese elemento no se mostraba nunca.
  - «Ver N respuestas más» pedía la primera página sin cursor y volvía a traer las respuestas que ya se veían.
- **Impacto:**
  - en cada salto de página se perdía una publicación, un comentario, una respuesta o una solicitud;
  - las respuestas salían repetidas.
- **Resuelto (2026-12-02, DEC-096, lote 12):**
  - El cursor es el último elemento que sí se devuelve.
  - «Ver más respuestas» empieza después de la última visible y no agrega las que ya están.
  - Pruebas en `comentarios.test.ts`, `publicaciones.test.ts` y `SeccionComentarios.test.tsx`.

### HZ-139 · En la app, «Reportar» y «Eliminar» de los comentarios quedaban fuera de la pantalla
- **Severidad:** ⚪ Bajo · **Verificado** en Chrome a 430 px (2026-12-02)
- **Evidencia:** la cabecera del comentario (`renderCabeceraAutor` en `SeccionComentarios.tsx`) no se encogía, y el
  nombre largo de una carrera empujaba los botones fuera de la tarjeta.
- **Resuelto (2026-12-02, DEC-096, lote 12):**
  - La cabecera se recorta (`min-w-0`, `max-w-full`).
  - En las respuestas, el autor va arriba y el texto abajo.
  - «N respuestas» baja al borrar una respuesta, y el contador de la tarjeta resta lo que el servidor desactivó.

### HZ-140 · En la app, lo último de Comunidad, Perfil y Configuración quedaba debajo de la barra inferior
- **Severidad:** 🟡 Medio · **Verificado** en Chrome a 430 px (2026-12-02)
- **Evidencia:**
  - Desde el lote 11, `.m-page` está en `@layer components` y reserva el espacio de la barra fija con
    `padding-bottom`.
  - Las páginas de comunidad, red, carrera, perfil, configuración y chat le agregaban `pb-6`, `pb-4` o `py-12`. Las
    utilidades de Tailwind ganan a esa capa y quitaban el espacio.
- **Impacto:**
  - la última tarjeta (por ejemplo, el «Responder» de un comentario o «Abrir edición completa» del perfil) quedaba
    debajo de la barra;
  - la página no bajaba más, así que no se podía tocar.
- **Resuelto (2026-12-02, lote 12):** esas páginas ya no ponen relleno inferior, así que usan el de `.m-page`. El
  comentario en `globals.css` lo advierte.

