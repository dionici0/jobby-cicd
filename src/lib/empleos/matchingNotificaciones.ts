import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { urlDeLaApp } from "@/lib/urlApp";

interface DatosVacanteMatching {
    id: number;
    titulo: string;
    carreraId?: number | null;
    habilidades?: string[];
    modalidad?: string | null;
    municipio?: string | null;
    empresaNombre?: string;
}

/**
 * Calcula el porcentaje de afinidad (0 a 100) entre una vacante y el perfil de un estudiante.
 */
export function calcularAfinidadVacante(
    vacante: DatosVacanteMatching,
    estudiante: {
        carreraId?: number | null;
        habilidades?: string[];
        municipio?: string | null;
        reubicacion?: string | null;
    }
): number {
    let puntaje = 0;

    // 1. Compatibilidad de Carrera (Peso: 40%)
    if (!vacante.carreraId || vacante.carreraId === estudiante.carreraId) {
        puntaje += 40;
    }

    // 2. Coincidencia de Habilidades Técnicas (Peso: 35%)
    const habsVacante = (vacante.habilidades || []).map(h => h.trim().toLowerCase());
    const habsEstudiante = new Set((estudiante.habilidades || []).map(h => h.trim().toLowerCase()));

    if (habsVacante.length > 0) {
        const coincidentes = habsVacante.filter(h => habsEstudiante.has(h)).length;
        const ratioHabs = Math.min(1, coincidentes / Math.max(1, habsVacante.length));
        puntaje += Math.round(ratioHabs * 35);
    } else {
        // Si la vacante no especifica habilidades rígidas, otorga base proporcional
        puntaje += 20;
    }

    // 3. Modalidad y Ubicación (Peso: 15%)
    const esRemota = vacante.modalidad === "REMOTO";
    const mismaCiudad = vacante.municipio && estudiante.municipio &&
        vacante.municipio.trim().toLowerCase() === estudiante.municipio.trim().toLowerCase();
    const dispuestoReubicar = estudiante.reubicacion === "DISPONIBLE";

    if (esRemota || mismaCiudad || dispuestoReubicar) {
        puntaje += 15;
    } else {
        puntaje += 5;
    }

    // 4. Base de pertenencia a la comunidad universitaria (Peso: 10%)
    puntaje += 10;

    return Math.min(100, Math.max(0, puntaje));
}

/**
 * Despacha notificaciones inteligentes de nuevos empleos a los estudiantes compatibles (>= 50%)
 * que hayan otorgado su consentimiento expreso (aceptaNotificacionesEmpleo = true).
 */
export async function despacharNotificacionesNuevaVacante(vacanteId: number) {
    try {
        const vacante = await prisma.vacante.findUnique({
            where: { id: vacanteId },
            include: {
                empresa: {
                    select: { nombre_comercial: true }
                }
            }
        });

        if (!vacante || vacante.estatus !== "ABIERTA") return;

        // Buscar únicamente estudiantes activos con consentimiento explícito de alertas de empleo
        const estudiantesCandidatos = await prisma.estudiante.findMany({
            where: {
                usuario: {
                    estadoCuenta: "ACTIVA",
                    aceptaNotificacionesEmpleo: true // FILTRO ESTRICTO LFPDPPP: Solo si consintió
                }
            },
            include: {
                usuario: {
                    select: { id: true, correo: true }
                }
            }
        });

        const baseUrl = urlDeLaApp();
        const nombreEmpresa = vacante.empresa?.nombre_comercial || "Una empresa de la región";

        for (const est of estudiantesCandidatos) {
            const afinidad = calcularAfinidadVacante(
                {
                    id: vacante.id,
                    titulo: vacante.titulo,
                    habilidades: vacante.habilidades_req,
                    modalidad: vacante.modalidad,
                    municipio: vacante.municipio,
                    empresaNombre: nombreEmpresa
                },
                {
                    carreraId: est.carreraId,
                    habilidades: est.habilidades,
                    municipio: est.municipio,
                    reubicacion: est.reubicacion
                }
            );

            // Umbral del 50% de afinidad solicitado
            if (afinidad >= 50) {
                // 1. Notificación In-App en la plataforma
                await prisma.notificacion.create({
                    data: {
                        usuarioId: est.usuario.id,
                        titulo: `💼 Nueva vacante afín a tu perfil (${afinidad}% compatibilidad)`,
                        mensaje: `${nombreEmpresa} publicó el puesto de "${vacante.titulo}". Tu formación y habilidades coinciden con los requisitos.`,
                        enlace: `/vacantes/${vacante.id}`,
                        tipo: "GENERAL"
                    }
                });

                // 2. Correo de alerta de empleo
                if (est.usuario.correo) {
                    sendEmail({
                        to: est.usuario.correo,
                        subject: `💼 Nueva oportunidad afín a tu perfil (${afinidad}% match) - Joby`,
                        title: `¡Hola ${est.nombre}! Hay una vacante compatible contigo`,
                        message: `La empresa **${nombreEmpresa}** acaba de publicar la vacante **"${vacante.titulo}"** con un ${afinidad}% de afinidad con tu perfil universitario.\n\nRevisa los detalles y postula tus datos si te interesa participar en el proceso de selección.`,
                        buttonText: "Ver detalles de la vacante",
                        buttonUrl: `${baseUrl}/vacantes/${vacante.id}`,
                        type: "INFO"
                    }).catch(err => {
                        console.error("Error al enviar correo de alerta de vacante:", err);
                    });
                }
            }
        }
    } catch (error) {
        console.error("Error en despacharNotificacionesNuevaVacante:", error);
    }
}

