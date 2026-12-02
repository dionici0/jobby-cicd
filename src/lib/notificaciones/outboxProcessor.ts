import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { claveAntiduplicados } from "@/lib/correo/zeptomail";
import { proveedorDeCorreo } from "@/lib/correo/proveedor";
import { bloquearPostulacion } from "@/lib/postulaciones/transaccion";
import { consultaDelCorreoAlAdmin } from "@/lib/soporte/perfilesConsulta";
import { Prisma, type OutboxEvento } from "@prisma/client";

const LEASE_MS = 2 * 60 * 1000;

/**
 * RN-NOT-03 (DEC-053, KAN-43): correos que ya no se mandan y que pudieron quedar en la cola antes del cambio: la
 * postulación nueva (ahora va a la campana y al resumen), «En revisión» y «Vista» (solo campana) y los de la
 * acreditación de experiencias (solo campana, PM 2026-11-22).
 */
export function correoRetirado(ev: Pick<OutboxEvento, "tipo" | "claveDeduplicacion">): boolean {
    if (ev.tipo === "POSTULACION_DISPONIBLE" || ev.tipo === "RECORDATORIO_ACREDITACION" || ev.tipo === "INSIGNIA_OTORGADA") return true;
    return ev.tipo === "CAMBIO_ESTATUS" && /^postulacion-estatus:\d+:(EN_REVISION|VISTA):/.test(ev.claveDeduplicacion);
}

let avisoSinClave = false;

/**
 * La deduplicacion del proveedor dura 24 horas; no garantiza entrega unica.
 *
 * - `soloNuevos` (envío al momento, KAN-29): solo los que nunca se intentaron. Los reintentos (3, 9 y 27 minutos de
 *   espera, cuatro intentos) quedan para la tarea diaria, así una falla de ZeptoMail de unos minutos no los agota.
 * - Sin clave de correo (ZEPTOMAIL_TOKEN, o RESEND_API_KEY de respaldo) no se toca la cola: los correos esperan en
 *   PENDIENTE, sin gastar intentos, hasta que haya clave. Así un `next dev` sin clave contra una base compartida tampoco
 *   marca como enviados correos que no salieron.
 */
export async function procesarOutboxEventos(limite = 25, opciones: { soloNuevos?: boolean } = {}) {
    if (!proveedorDeCorreo()) {
        if (!avisoSinClave) console.warn("[correo] Sin clave de correo: la cola de correos no se procesa; esperan en PENDIENTE.");
        avisoSinClave = true;
        return { procesados: 0, omitidos: 0, errores: 0 };
    }
    const cantidad = Number.isFinite(limite) ? Math.max(1, Math.min(100, Math.trunc(limite))) : 25;
    const soloNuevos = opciones.soloNuevos ? Prisma.sql`AND intentos = 0` : Prisma.empty;
    const eventos = await prisma.$transaction(async (tx) => {
        const ahora = new Date();
        // Prisma guarda estos instantes como timestamp UTC sin zona, no en la zona de la sesion SQL.
        const filas = await tx.$queryRaw<OutboxEvento[]>`
            SELECT * FROM "OutboxEvento"
            WHERE estado = 'PENDIENTE' AND "notBefore" <= (${ahora}::timestamptz AT TIME ZONE 'UTC')
              AND ("bloqueadoHasta" IS NULL OR "bloqueadoHasta" <= (${ahora}::timestamptz AT TIME ZONE 'UTC'))
              ${soloNuevos}
            ORDER BY "notBefore", id
            LIMIT ${cantidad} FOR UPDATE SKIP LOCKED
        `;
        if (!filas.length) return [];
        const lease = new Date(Date.now() + LEASE_MS);
        const reclamados = await tx.outboxEvento.updateMany({
            where: { id: { in: filas.map((ev) => ev.id) }, estado: "PENDIENTE" },
            data: { bloqueadoHasta: lease },
        });
        if (reclamados.count !== filas.length) throw new Error("Reclamacion incompleta del outbox.");
        return filas.map((ev) => ({ ...ev, bloqueadoHasta: lease }));
    });

    let procesados = 0;
    let omitidos = 0;
    let errores = 0;

    for (const ev of eventos) {
        let lease = ev.bloqueadoHasta;
        // Todo cambio exige el token vigente y no vencido, incluso despues del envio. Tambien el mismo
        // destinatario: si la empresa cambio su correo mientras tanto (RN-EMP-16), no se envia al anterior;
        // el evento queda para la siguiente corrida, ya con el correo nuevo.
        const propiedad = () => ({
            id: ev.id, estado: "PENDIENTE", destinatarioEmail: ev.destinatarioEmail,
            bloqueadoHasta: { equals: lease, gt: new Date() },
        });
        try {
            const preparado = await prisma.$transaction(async (tx) => {
                // Empresa -> Vacante -> Postulacion -> Outbox, igual que las cancelaciones/cascadas.
                const vacante = ev.postulacionId !== null
                    ? await bloquearPostulacion(tx, ev.postulacionId) : null;
                const post = ev.postulacionId !== null && vacante
                    ? await tx.postulacion.findUnique({
                        where: { id: ev.postulacionId },
                        select: { estatus: true },
                    }) : null;
                await tx.$queryRaw`SELECT id FROM "OutboxEvento" WHERE id = ${ev.id} FOR UPDATE`;

                // RN-NOT-03 (KAN-43, DEC-053): los correos que ya no se mandan y quedaron en la cola se descartan. La
                // campana de la empresa cuenta las postulaciones nuevas y la tarea diaria le manda el resumen.
                const retirado = correoRetirado(ev);
                // Propuesta (revisión de KAN-44): el correo de una consulta que un admin ya atendió desde la campana
                // o la bandeja ya no avisa nada nuevo; no se gasta la cuota en él
                const consultaId = ev.tipo === "CONSULTA_SOPORTE" ? consultaDelCorreoAlAdmin(ev.claveDeduplicacion) : null;
                const consulta = consultaId !== null
                    ? await tx.consultaSoporte.findUnique({ where: { id: consultaId }, select: { atendidaAt: true } }) : null;
                const consultaAtendida = consultaId !== null && (!consulta || consulta.atendidaAt !== null);
                const omitir = retirado || consultaAtendida || (ev.tipo === "CAMBIO_ESTATUS" && ev.postulacionId !== null && !post);
                if (omitir) {
                    const cambio = await tx.outboxEvento.updateMany({
                        where: propiedad(),
                        data: {
                            estado: "OMITIDO", procesadoAt: new Date(), bloqueadoHasta: null,
                            ultimoError: ev.tipo === "POSTULACION_DISPONIBLE"
                                ? "Las postulaciones nuevas se avisan en la campana y en el resumen diario."
                                : retirado ? "Este aviso ya no se manda por correo (KAN-43)."
                                : consultaAtendida ? "La consulta ya se atendió antes de que saliera el correo (KAN-44)."
                                : "La postulación ya no existe.",
                        },
                    });
                    return { resultado: cambio.count === 1 ? "omitido" : "perdido" };
                }

                const renovado = new Date(Math.max(Date.now() + LEASE_MS, lease.getTime() + 1));
                const cambio = await tx.outboxEvento.updateMany({
                    where: propiedad(), data: { bloqueadoHasta: renovado },
                });
                if (cambio.count !== 1) return { resultado: "perdido" };
                return { resultado: "listo", lease: renovado };
            });
            if (preparado.resultado !== "listo" || !preparado.lease) {
                omitidos++;
                continue;
            }
            lease = preparado.lease;

            const type = ev.tipoColor === "SUCCESS" || ev.tipoColor === "WARNING" ||
                ev.tipoColor === "DANGER" || ev.tipoColor === "INFO" ? ev.tipoColor : "INFO";
            const renovado = new Date(Math.max(Date.now() + LEASE_MS, lease.getTime() + 1));
            const renovacion = await prisma.outboxEvento.updateMany({
                where: propiedad(), data: { bloqueadoHasta: renovado },
            });
            if (renovacion.count !== 1) {
                omitidos++;
                continue;
            }
            lease = renovado;
            // Ninguna llamada de red se ejecuta en una transaccion o callback reintentable.
            const resEmail = await sendEmail({
                to: ev.destinatarioEmail, subject: ev.asunto, title: ev.titulo, message: ev.mensaje,
                // `sendEmail` arma las rutas relativas con `urlDeLaApp()` y quita un botón que no lleve a Joby (HZ-71)
                buttonText: ev.enlaceTexto || "Ver en Joby", buttonUrl: ev.enlace ?? undefined, type,
                // ZeptoMail no repite un correo con la misma clave en 24 horas, por si salió y no alcanzó a marcarse. Lleva
                // el destinatario: si la empresa cambió su correo (RN-EMP-16), el aviso al correo nuevo no es un duplicado
                idempotencyKey: claveAntiduplicados(`joby-outbox:${ev.claveDeduplicacion}:${ev.destinatarioEmail}`),
            });
            if (!resEmail.success) throw new Error(resEmail.error || "Fallo desconocido al despachar correo.");
            const ack = await prisma.outboxEvento.updateMany({
                where: propiedad(),
                data: {
                    estado: "ENVIADO", proveedorId: resEmail.id || null, procesadoAt: new Date(),
                    bloqueadoHasta: null, ultimoError: null,
                },
            });
            if (ack.count === 1) procesados++;
            else omitidos++;
        } catch (err: unknown) {
            const intentos = ev.intentos + 1;
            // 3, 9, 27 minutos; el cuarto fallo es terminal (calculo limitado a 60 minutos).
            const minutos = Math.min(60, Math.pow(3, intentos));
            const fallo = await prisma.outboxEvento.updateMany({
                where: propiedad(),
                data: {
                    intentos, estado: intentos >= 4 ? "ERROR" : "PENDIENTE",
                    ultimoError: err instanceof Error ? err.message : String(err),
                    notBefore: new Date(Date.now() + minutos * 60 * 1000), bloqueadoHasta: null,
                },
            });
            if (fallo.count === 1) errores++;
            else omitidos++;
        }
    }

    return { procesados, omitidos, errores };
}
