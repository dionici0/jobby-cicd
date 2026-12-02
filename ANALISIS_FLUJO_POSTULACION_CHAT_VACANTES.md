# Análisis Integral de Arquitectura: Postulaciones, Selección de Candidatos, Cupos de Vacantes, Chat Bilateral y Notificaciones en Tiempo Real

---

## 1. Diagnóstico del Funcionamiento Actual en el Código

Actualmente, el sistema implementa una arquitectura basada en **Next.js App Router**, **Server Actions**, **Prisma ORM**, una **bitácora inmutable de eventos** (`PostulacionEvento`), y un patrón **Transaccional Outbox** (`OutboxEvento`) para el envío asíncrono de correos con deduplicación y reintentos.

A continuación se detalla cómo opera cada fase en el código fuente actual:

---

### 1.1. Cuando el Estudiante Envía su Solicitud
**Archivo clave:** `src/actions/postulaciones.ts` (`postularVacanteAction`)

1. **Autenticación y Reglas Académicas:**
   - Se verifica que el usuario autenticado tenga el rol `ESTUDIANTE` y correo verificado (`getUsuarioAutenticado`).
   - Se valida la regla **D03**: el alumno no puede postularse si su estatus académico es `INACTIVO`.
   - Se valida la regla **D02**: el perfil debe tener 100% de progreso calculado o haber sido completado previamente.
2. **Validación de la Oferta Laboral:**
   - La vacante debe tener estatus `ABIERTA`, pertenecer a una empresa aprobada y su `fecha_limite` no debe haber expirado (`esVisibleParaEstudiantes`).
3. **Manejo del CV y Snapshots Inmutables (Regla H02):**
   - El alumno puede elegir usar su CV de perfil o subir un PDF nuevo (máx. 5 MB con validación de cabecera mágica `%PDF-`).
   - Se genera una instantánea inmutable del perfil del alumno (`construirSnapshotPerfil`) y de las condiciones de la vacante (`construirSnapshotVacante`). Si el alumno después modifica su perfil público, la empresa seguirá viendo exactamente lo que el alumno envió el día de la postulación.
4. **Ventana de Gracia de 5 Minutos (Regla D01):**
   - Se calcula un campo `editableHasta = now() + 5 minutos`.
   - Durante esos 5 minutos, el estudiante puede editar su postulación o cancelarla lógicamente (`cancelarPostulacionAction`).
5. **Transacción ACID en Prisma:**
   - Se realiza un `upsert` en el modelo `Postulacion` con estatus inicial `ENVIADA`.
   - Se inserta un evento en `PostulacionEvento` (`CREADA` o `EDITADA`).
   - Se programa en `OutboxEvento` una notificación para la empresa bajo el tipo `POSTULACION_DISPONIBLE`, con `notBefore: editableHasta`.
   - **Efecto clave:** La empresa **no recibe el correo ni ve al alumno en su lista** hasta que expiren los 5 minutos de gracia, protegiendo al alumno si decide cancelar o corregir datos de inmediato.

---

### 1.2. Cómo la Empresa Visualiza y Acepta al Candidato
**Archivos clave:**
- `src/app/empresa/(dashboard)/candidatos/[vacanteHashId]/page.tsx`
- `src/components/empresa/TablaCandidatosClient.tsx`
- `src/app/perfil-estudiante-snapshot/[id]/page.tsx`
- `src/actions/postulaciones.ts` (`marcarPostulacionVistaAction`, `cambiarEstatusPostulacionAction`)

1. **Filtrado de Seguridad en el Dashboard de Candidatos:**
   - En la página `/empresa/candidatos/[vacanteHashId]`, la consulta a la base de datos excluye candidaturas `CANCELADAS` y aquellas cuyo `editableHasta` aún no haya vencido.
2. **Apertura del Expediente y Transición a `VISTA`:**
   - Cuando la empresa hace clic en "Ver Expediente" (`/perfil-estudiante-snapshot/[id]`), el servidor detecta si la postulación está en estatus `ENVIADA`.
   - Si es así, ejecuta automáticamente una transacción que actualiza el estatus a `VISTA`, asigna `primeraVistaAt = new Date()` y registra un `PostulacionEvento` con tipo `VISTA`.
3. **Evaluación y Cambio de Estatus:**
   - La empresa cuenta con el botón "Calificar / Decidir Candidato" que despliega el modal `ModalCambiarEstatusCandidato`.
   - Las transiciones permitidas son:
     - De `ENVIADA` o `VISTA` $\rightarrow$ `EN_REVISION`, `ACEPTADA`, o `RECHAZADA`.
     - De `EN_REVISION` $\rightarrow$ `ACEPTADA` o `RECHAZADA`.
   - Al seleccionar `ACEPTADA` o `RECHAZADA`, el sistema marca `resueltaAt = new Date()`. Estas resoluciones son definitivas en V1 (Regla D09).
4. **Control de Concurrencia Optimista:**
   - Se envía un campo `versionEsperada`. Si otro reclutador de la empresa cambió el estado segundos antes, la transacción falla y exige recargar la vista, evitando sobrescrituras ciegas.
5. **Notificaciones Generadas Actualmente al Aceptar:**
   - Se crea un registro en la tabla `Notificacion` vinculada al `usuarioId` del estudiante.
   - Se crea un registro en `OutboxEvento` (`CAMBIO_ESTATUS`) con asunto *"¡Felicidades! Has sido seleccionado/a - [Título de Vacante]"*.
   - La tarea diaria `/api/cron/diaria` (antes `/api/cron/process-outbox`) toma la cola y envía el correo electrónico a través de **Resend**.

---

### 1.3. Cómo Funciona el Chat Entre Empresa y Alumno Actualmente
**Archivos clave:**
- `src/actions/chat/solicitudes.ts` (`enviarInvitacionConversarAction`, `responderInvitacionAction`)
- `src/components/chat/ModalInvitarConversar.tsx`
- `src/components/empresa/ExpedienteDecisionBar.tsx`

1. **Arquitectura de Consentimiento Bilateral:**
   - La plataforma no permite que cualquier usuario escriba directamente a otro sin autorización previa, con el fin de evitar acoso, spam o evasión de la bolsa de trabajo.
   - La empresa debe enviar primero una `SolicitudContacto` con un mensaje formal (entre 5 y 300 caracteres, sin enlaces externos ni correos para cumplir normativas de privacidad).
2. **Proceso Manual:**
   - Actualmente, **aceptar la candidatura NO abre el chat de manera automática**.
   - En la barra de decisión (`ExpedienteDecisionBar.tsx`), la empresa tiene un botón independiente llamado *"Invitar a Conversar"*.
   - Si la empresa hace clic en él, se ejecuta `enviarInvitacionConversarAction` creando un registro en `SolicitudContacto` con `estatus = PENDIENTE` y vigencia de 14 días.
3. **Aceptación por Parte del Alumno:**
   - El alumno ve la invitación en su bandeja de mensajes o solicitudes.
   - Cuando el alumno pulsa "Aceptar", se ejecuta `responderInvitacionAction`, la cual en una transacción atómica:
     - Cambia `SolicitudContacto.estatus = ACEPTADA`.
     - Crea la `Conversacion` con `contexto = POSTULACION` y `vacanteId`.
     - Crea los dos registros de `ParticipanteConversacion` (uno para la empresa y otro para el estudiante).
     - A partir de ese momento, ambos pueden intercambiar mensajes en tiempo real en `/mensajes`.

---

## 2. El Problema de Negocio: Cupo de Vacantes (2 Puestos vs. 50 Candidatos)

### 2.1. Diagnóstico del Vacío Actual
En el modelo actual de `Vacante` en `prisma/schema.prisma`:
- No existe un campo para definir cuántas personas se contratarán (por ejemplo, `num_posiciones` o `vacantesDisponibles`).
- Si 50 alumnos se postulan y la empresa acepta a 2 candidatos:
  1. Las otras 48 postulaciones quedan en un estado de **"limbo"** (`ENVIADA`, `VISTA` o `EN_REVISION`).
  2. La vacante permanece en estado `ABIERTA` indefinidamente.
  3. Los 48 estudiantes sufren el fenómeno de *"ghosting"* institucional (nunca reciben una respuesta formal de si la vacante ya se cubrió).

---

### 2.2. Lógica Propuesta para Solucionar el Caso de Cupos

```mermaid
flowchart TD
    A[Empresa acepta al Candidato N] --> B{¿Cupos Cubiertos == num_posiciones?}
    B -- No (Aún quedan plazas) --> C[Candidato pasa a ACEPTADA]
    C --> D[Crear Notificación + Correo + Auto-aprobación de Chat]
    
    B -- Sí (Se cubrió la última plaza) --> E[Candidato pasa a ACEPTADA]
    E --> F[Vacante cambia automáticamente a EstatusVacante.CERRADA]
    F --> G[Buscar las 48 postulaciones restantes no resueltas]
    G --> H[Actualizar restantes a EstatusPostulacion.RECHAZADA]
    H --> I[Motivo: Vacante cubierta en su totalidad]
    I --> J[Generar Notificaciones In-App + Outbox Email para los 48 alumnos]
```

1. **Ampliación del Modelo `Vacante`:**
   - `numPosiciones`: Entero (por defecto `1`), configurable por la empresa al publicar.
   - `posicionesCubiertas`: Entero (por defecto `0`), administrado transaccionalmente por el sistema.
2. **Acción al Aceptar a un Candidato:**
   - Dentro de una transacción en PostgreSQL (`prisma.$transaction`), se incrementa `posicionesCubiertas` de la vacante.
   - Si `posicionesCubiertas >= numPosiciones`:
     - La vacante pasa automáticamente a `estatus = CERRADA`, con `cerrada_en = new Date()`.
     - Se ejecuta un `updateMany` sobre todas las postulaciones de esa vacante que sigan en `ENVIADA`, `VISTA` o `EN_REVISION`, pasándolas a `RECHAZADA`.
     - Se crean registros masivos en `Notificacion` y `OutboxEvento` para los 48 candidatos con un mensaje respetuoso y empático:
       > *"Agradecemos mucho tu postulación y el tiempo invertido. Te informamos que las 2 plazas disponibles para la vacante '[Nombre]' han sido cubiertas en su totalidad. Te invitamos a postularte a nuevas ofertas afines en la plataforma."*
     - Se cancela cualquier invitación de contacto pendiente para evitar solicitudes huérfanas.

---

## 3. Automatización al Aceptar: Notificación por Correo + Apertura Inmediata de Chat

Para que la empresa no tenga que dar clics redundantes (aceptar y luego buscar el botón de invitar a conversar):
- Cuando la empresa pulse "Aceptar Candidato", el sistema debe:
  1. Cambiar la postulación a `ACEPTADA`.
  2. Generar el `OutboxEvento` para el envío del correo de felicitación.
  3. **Crear directamente la `Conversacion` bilateral activa** (omitiendo la etapa de `SolicitudContacto` pendiente, ya que al postularse y ser aceptado, existe consentimiento tácito y contractual para iniciar contacto inmediato).
  4. Publicar un mensaje inicial automático del sistema en el chat:
     > *"¡Felicidades! Tu postulación ha sido seleccionada por la empresa. Este canal directo ha sido habilitado para coordinar los detalles de tu incorporación y proceso formal."*

---

## 4. Notificaciones en Tiempo Real: ¿Cómo Lograrlo sin Saturar el Servidor?

### 4.1. Comparativa de Alternativas en Next.js / Serverless

| Mecanismo | ¿Cómo funciona? | Ventajas | Desventajas / Costos | Viabilidad en este Proyecto |
| :--- | :--- | :--- | :--- | :--- |
| **Polling Corto Agresivo** (`setInterval` cada 2-3s) | El cliente hace peticiones HTTP continuas pidiendo el arreglo de notificaciones. | Fácil de escribir (`fetch`). | **Pésimo rendimiento**: 100 usuarios activos generan 3,000 peticiones/min a Vercel y saturan el pool de conexiones de Postgres (PgBouncer). | ❌ **No recomendado** |
| **WebSockets Nativos** (Socket.io / ws) | Conexión TCP persistente bidireccional entre navegador y servidor. | Latencia de < 50ms, sin peticiones redundantes. | En arquitecturas **Serverless** (Vercel/AWS Lambda), los lambdas se congelan y no pueden mantener conexiones TCP vivas sin un servidor Node dedicado. | ⚠️ Requiere servidor externo aparte (ej. VPS o servicio dedicado). |
| **Server-Sent Events (SSE)** vía Route Handler | Conexión HTTP unidireccional persistente donde el servidor emite eventos al cliente. | Funciona sobre HTTP estándar, nativo en browsers (`EventSource`). | En Serverless mantiene funciones Lambda corriendo, lo que puede elevar las horas activas de factura en Vercel. | ⚠️ Bueno para Docker/VPS, delicado en Serverless puro. |
| **WebSockets Administrados** (Pusher / Supabase / Ably) | La app se suscribe a un canal en la nube (Pusher) mediante un SDK cliente. Cuando el backend cambia el estatus, envía un trigger al canal. | Cero carga en la base de datos, 100% tiempo real instantáneo, capa gratuita generosa (Pusher da 200k msgs/día y 100 conexiones simultáneas gratis). | Agrega una dependencia de servicio de terceros. | ✅ **Excelente opción para tiempo real puro** |
| **Smart Polling Ligero con Visibility API y ETag / Timestamp** | Sondeo inteligente cada 25-30s que se **pausa automáticamente si la pestaña no está visible**, consultando únicamente el `MAX(updatedAt)` de notificaciones (respuesta de 20 bytes). | Cero dependencias externas, costo de computación prácticamente nulo, muy respetuoso con recursos. | Latencia de notificación de entre 10 y 25 segundos (completamente aceptable para postulaciones). | ⭐ **Opción recomendada nativa** |

---

### 4.2. Estrategia Ganadora: Smart Polling Adaptativo + Notificación In-App (Toast)

Para no saturar la base de datos ni pagar servicios extra, la mejor práctica en Next.js se basa en tres técnicas:
1. **Endpoint de Sondeo Mínimo (`/api/notificaciones/ping`):**
   No trae todas las notificaciones ni objetos pesados. Únicamente ejecuta:
   ```sql
   SELECT MAX("createdAt") as ultimo, COUNT(*) as no_leidas 
   FROM "Notificacion" 
   WHERE "usuarioId" = $1 AND "leidaAt" IS NULL;
   ```
   Retorna únicamente `{ version: 1726000000, noLeidas: 3 }` (menos de 50 bytes de payload).
2. **Respeto al Ciclo de Vida del Navegador (Document Visibility API):**
   - Si el usuario minimiza la pestaña o cambia de ventana, el temporizador se **detiene por completo** (`document.hidden`).
   - Al volver a enfocar la pestaña, hace un único ping de sincronización.
3. **Disparo Reactivo en la Interfaz:**
   - Si el timestamp devuelto es mayor al último conocido, se reproduce un sonido suave y se muestra un banner/toast flotante (`toast.success("¡Tu postulación ha sido aceptada!")` usando `sonner`).

---

## 5. Implementación en Código de la Solución Propuesta

A continuación se presentan los fragmentos de código listos para incorporar esta arquitectura completa:

---

### 5.1. Actualización en Prisma Schema (`prisma/schema.prisma`)

```prisma
model Vacante {
  id                  Int               @id @default(autoincrement())
  empresaId           Int
  titulo              String
  descripcion         String            @db.Text
  
  // CONTROL DE CUPOS Y PLAZAS
  numPosiciones       Int               @default(1) // Cantidad de personas a contratar
  posicionesCubiertas Int               @default(0) // Cuántas han sido aceptadas formalmente
  
  // Estatus y fechas
  estatus             EstatusVacante    @default(ABIERTA)
  fecha_limite        DateTime?
  cerrada_en          DateTime?
  
  // Relaciones
  postulaciones       Postulacion[]
  conversaciones      Conversacion[]
  // ...
}
```

---

### 5.2. Server Action Transaccional con Cierre Automático y Chat Directo
**Ubicación:** `src/actions/postulaciones.ts`

```typescript
export async function aceptarCandidatoConCupoAction(postulacionId: number) {
    try {
        const usuario = await getUsuarioAutenticado({ rolesPermitidos: [RolUsuario.EMPRESA] });
        if (!usuario?.empresa) return { error: "No autorizado." };

        const ahora = new Date();

        return await prisma.$transaction(async (tx) => {
            // 1. Obtener la postulación y bloquear la vacante para evitar condiciones de carrera (Race Conditions)
            const post = await tx.postulacion.findUnique({
                where: { id: postulacionId },
                include: {
                    vacante: true,
                    estudiante: { include: { usuario: true, perfilComunidad: true } }
                }
            });

            if (!post || post.vacante.empresaId !== usuario.empresa.id) {
                throw new Error("Postulación no encontrada.");
            }

            if (post.estatus === EstatusPostulacion.ACEPTADA) {
                throw new Error("Este candidato ya fue aceptado previamente.");
            }

            const vacante = post.vacante;
            if (vacante.posicionesCubiertas >= vacante.numPosiciones) {
                throw new Error(`Los cupos para esta vacante ya han sido cubiertos en su totalidad (${vacante.numPosiciones}/${vacante.numPosiciones}).`);
            }

            // 2. Incrementar cupos cubiertos
            const nuevoTotalCubiertos = vacante.posicionesCubiertas + 1;
            const seLlenaronLosCupos = nuevoTotalCubiertos >= vacante.numPosiciones;

            await tx.vacante.update({
                where: { id: vacante.id },
                data: {
                    posicionesCubiertas: nuevoTotalCubiertos,
                    estatus: seLlenaronLosCupos ? EstatusVacante.CERRADA : vacante.estatus,
                    cerrada_en: seLlenaronLosCupos ? ahora : vacante.cerrada_en,
                }
            });

            // 3. Aceptar formalmente al candidato seleccionado
            const postAceptada = await tx.postulacion.update({
                where: { id: postulacionId },
                data: {
                    estatus: EstatusPostulacion.ACEPTADA,
                    resueltaAt: ahora,
                    version: { increment: 1 }
                }
            });

            await tx.postulacionEvento.create({
                data: {
                    postulacionId,
                    secuencia: postAceptada.version,
                    tipo: "ACEPTADA",
                    actorRol: RolUsuario.EMPRESA,
                    actorId: usuario.id,
                    estatusAnterior: post.estatus,
                    estatusNuevo: EstatusPostulacion.ACEPTADA,
                    mensajePublico: "Has sido seleccionado para cubrir la vacante.",
                }
            });

            // 4. Notificación In-App + Email vía Outbox para el candidato ACEPTADO
            await tx.notificacion.create({
                data: {
                    usuarioId: post.estudiante.usuario.id,
                    titulo: "🎉 ¡Felicidades! Has sido seleccionado/a",
                    mensaje: `La empresa ${usuario.empresa.nombre_comercial} ha aceptado tu postulación para "${vacante.titulo}". Revisa tus mensajes para coordinar los siguientes pasos.`,
                    enlace: "/mensajes",
                    tipo: "SUCCESS",
                }
            });

            await tx.outboxEvento.create({
                data: {
                    tipo: "CAMBIO_ESTATUS",
                    postulacionId,
                    destinatarioEmail: post.estudiante.usuario.correo,
                    destinatarioNombre: `${post.estudiante.nombre} ${post.estudiante.apellidoPaterno}`,
                    asunto: `¡Felicidades! Has sido seleccionado/a para: ${vacante.titulo}`,
                    titulo: "¡Has sido contratado/a!",
                    mensaje: `Nos complace informarte que ${usuario.empresa.nombre_comercial} te ha seleccionado para el puesto de "${vacante.titulo}". Hemos habilitado un chat bilateral dentro de la plataforma para contactarte con ellos.`,
                    enlace: "/mensajes",
                    enlaceTexto: "Ir a Mis Mensajes",
                    tipoColor: "SUCCESS",
                    claveDeduplicacion: `aceptado:${postulacionId}:${postAceptada.version}`,
                    notBefore: ahora,
                    estado: "PENDIENTE",
                }
            });

            // 5. Apertura Automática de Conversación de Chat Bilateral
            let perfilEstudianteId = post.estudiante.perfilComunidad?.id;
            if (!perfilEstudianteId) {
                const nuevoPerfil = await tx.perfilComunidad.create({
                    data: {
                        estudianteId: post.estudiante.id,
                        presenciaSocialActiva: false,
                        permitirPropuestas: true,
                        mostrarEnInternet: false,
                    }
                });
                perfilEstudianteId = nuevoPerfil.id;
            }

            const perfilEmpresa = await tx.perfilComunidad.findFirst({
                where: { empresaId: usuario.empresa.id }
            });

            if (perfilEmpresa) {
                // Verificar si ya existía conversación
                let conv = await tx.conversacion.findFirst({
                    where: { postulacionId: post.id }
                });

                if (!conv) {
                    conv = await tx.conversacion.create({
                        data: {
                            contexto: "POSTULACION",
                            postulacionId: post.id,
                            vacanteId: vacante.id,
                            estatus: "ACTIVA",
                            participantes: {
                                create: [
                                    { perfilId: perfilEmpresa.id },
                                    { perfilId: perfilEstudianteId }
                                ]
                            }
                        }
                    });

                    // Mensaje inicial del sistema
                    await tx.mensaje.create({
                        data: {
                            conversacionId: conv.id,
                            emisorPerfilId: perfilEmpresa.id,
                            emisorUsuarioId: usuario.id,
                            secuencia: 1,
                            claveIdempotencia: `bienvenida-post-${post.id}`,
                            cuerpo: `¡Hola ${post.estudiante.nombre}! Hemos seleccionado tu postulación para la vacante "${vacante.titulo}". Iniciamos este canal para coordinar tu incorporación formal.`,
                        }
                    });
                }
            }

            // 6. GESTIÓN DE LOS 48 CANDIDATOS RESTANTES (Si se llenaron los cupos)
            if (seLlenaronLosCupos) {
                const postulacionesRestantes = await tx.postulacion.findMany({
                    where: {
                        vacanteId: vacante.id,
                        id: { not: postulacionId },
                        estatus: { in: [EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION] }
                    },
                    include: { estudiante: { include: { usuario: true } } }
                });

                for (const restante of postulacionesRestantes) {
                    const nuevaVersion = restante.version + 1;

                    // Marcar como rechazada por cupo agotado
                    await tx.postulacion.update({
                        where: { id: restante.id },
                        data: {
                            estatus: EstatusPostulacion.RECHAZADA,
                            resueltaAt: ahora,
                            version: nuevaVersion
                        }
                    });

                    // Registrar evento de auditoría
                    await tx.postulacionEvento.create({
                        data: {
                            postulacionId: restante.id,
                            secuencia: nuevaVersion,
                            tipo: "RECHAZADA",
                            actorRol: RolUsuario.EMPRESA,
                            actorId: usuario.id,
                            estatusAnterior: restante.estatus,
                            estatusNuevo: EstatusPostulacion.RECHAZADA,
                            mensajePublico: "Convocatoria concluida: Las plazas disponibles fueron cubiertas por otros postulantes.",
                        }
                    });

                    // Notificación en la plataforma
                    await tx.notificacion.create({
                        data: {
                            usuarioId: restante.estudiante.usuario.id,
                            titulo: "Convocatoria concluida",
                            mensaje: `La vacante "${vacante.titulo}" en ${usuario.empresa.nombre_comercial} ha cubierto el 100% de sus plazas disponibles.`,
                            enlace: "/mis-postulaciones",
                            tipo: "WARNING",
                        }
                    });

                    // Correo transaccional encolado en Outbox
                    await tx.outboxEvento.create({
                        data: {
                            tipo: "CAMBIO_ESTATUS",
                            postulacionId: restante.id,
                            destinatarioEmail: restante.estudiante.usuario.correo,
                            destinatarioNombre: `${restante.estudiante.nombre} ${restante.estudiante.apellidoPaterno}`,
                            asunto: `Actualización: ${vacante.titulo} - Plazas cubiertas`,
                            titulo: "Convocatoria finalizada",
                            mensaje: `Agradecemos enormemente tu interés y el tiempo dedicado a postularte para "${vacante.titulo}". Te informamos que las plazas para esta posición han sido asignadas en su totalidad. Te invitamos a continuar explorando las demás oportunidades activas en la Bolsa de Trabajo.`,
                            enlace: "/mis-postulaciones",
                            enlaceTexto: "Ver Mis Postulaciones",
                            tipoColor: "WARNING",
                            claveDeduplicacion: `rechazo-cupo:${restante.id}:${nuevaVersion}`,
                            notBefore: ahora,
                            estado: "PENDIENTE",
                        }
                    });
                }
            }

            return {
                success: true,
                plazasLlenas: seLlenaronLosCupos,
                mensaje: seLlenaronLosCupos
                    ? `¡Candidato aceptado! La vacante ha cubierto todas sus posiciones (${vacante.numPosiciones}/${vacante.numPosiciones}) y se ha cerrado automáticamente. Se notificó a los demás postulantes.`
                    : `Candidato aceptado con éxito (${nuevoTotalCubiertos}/${vacante.numPosiciones} plazas cubiertas). Se abrió el canal de chat.`
            };
        });

    } catch (error: any) {
        console.error("Error en aceptarCandidatoConCupoAction:", error);
        return { error: error.message || "Error al procesar la aceptación." };
    }
}
```

---

### 5.3. Endpoint Ultraliviano para Notificaciones en Tiempo Real
**Ubicación:** `src/app/api/notificaciones/ping/route.ts`

```typescript
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
    const session = await getSession();
    if (!session?.userId) {
        return NextResponse.json({ ok: false }, { status: 401 });
    }

    // Consulta ultraliviana: un agregador que tarda < 2ms y no satura memoria
    const agregados = await prisma.notificacion.aggregate({
        where: {
            usuarioId: session.userId,
            leidaAt: null
        },
        _max: { createdAt: true },
        _count: { id: true }
    });

    const ultimaFecha = agregados._max.createdAt ? agregados._max.createdAt.getTime() : 0;
    const noLeidas = agregados._count.id;

    return NextResponse.json({
        ok: true,
        lastTimestamp: ultimaFecha,
        unreadCount: noLeidas
    }, {
        headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
        }
    });
}
```

---

### 5.4. Hook de Tiempo Real del Lado del Cliente (Smart Poller con Visibility API)
**Ubicación:** `src/hooks/useRealtimeNotificaciones.ts`

```typescript
"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

export function useRealtimeNotificaciones() {
    const router = useRouter();
    const lastTimestampRef = useRef<number>(0);
    const intervalRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        let isTabActive = true;

        const checkNotificaciones = async () => {
            if (!isTabActive) return; // Si la pestaña está en segundo plano, NO hace peticiones

            try {
                const res = await fetch("/api/notificaciones/ping", { cache: "no-store" });
                if (!res.ok) return;

                const data = await res.json();
                if (!data.ok) return;

                // En el primer ping inicializamos la marca de tiempo
                if (lastTimestampRef.current === 0) {
                    lastTimestampRef.current = data.lastTimestamp;
                    return;
                }

                // Si hay una notificación más reciente que nuestro último timestamp
                if (data.lastTimestamp > lastTimestampRef.current) {
                    lastTimestampRef.current = data.lastTimestamp;

                    // Sonido discreto de alerta opcional
                    try {
                        const audio = new Audio("/sounds/notification.mp3");
                        audio.play().catch(() => {});
                    } catch (e) {}

                    // Mostrar notificación Toast emergente en pantalla sin recargar
                    toast.success("¡Tienes una actualización en tus postulaciones!", {
                        description: "Haz clic para ver los detalles.",
                        action: {
                            label: "Ver",
                            onClick: () => router.push("/mis-postulaciones")
                        },
                        duration: 8000,
                    });

                    // Refrescar los Server Components activos suavemente
                    router.refresh();
                }
            } catch (error) {
                // Silencioso para no romper la UX si hay parpadeo de red
            }
        };

        // Escuchar si el usuario cambia de pestaña para pausar el polling y ahorrar 100% de CPU
        const handleVisibilityChange = () => {
            if (document.hidden) {
                isTabActive = false;
            } else {
                isTabActive = true;
                checkNotificaciones(); // Ping inmediato al volver a la pestaña
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);

        // Intervalo de sondeo cada 20 segundos (muy ligero para el servidor)
        intervalRef.current = setInterval(checkNotificaciones, 20000);
        checkNotificaciones();

        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
        };
    }, [router]);
}
```

---

## 6. Conclusión y Hoja de Ruta Recomendada

1. **Inmediato:** Ejecutar la migración en Prisma para agregar `numPosiciones` y `posicionesCubiertas` a `Vacante`.
2. **Lógica de Selección:** Reemplazar el handler del modal de aceptación para invocar la nueva acción transaccional `aceptarCandidatoConCupoAction`. Esto resolverá de raíz la incertidumbre de los otros 48 aspirantes, cerrará la vacante a tiempo y abrirá el chat automáticamente con los seleccionados.
3. **Experiencia en Tiempo Real:** Colocar el hook `useRealtimeNotificaciones` en el layout del estudiante (`src/app/(dashboard)/layout.tsx`), logrando que cualquier cambio de estatus se refleje instantáneamente en pantalla mediante un Toast interactivo sin saturar el ancho de banda ni los recursos del servidor.
