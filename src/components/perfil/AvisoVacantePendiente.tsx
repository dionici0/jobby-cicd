import { prisma } from "@/lib/prisma";
import { intencionEsDe, leerIntencionPostular } from "@/lib/intentPostulacion";
import { SELECT_REQUISITOS_PARA_POSTULAR, faltantesParaPostular } from "@/lib/perfilEstudiante";
import { esVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import AvisoVacantePendienteCliente from "./AvisoVacantePendienteCliente";

/**
 * RN-CTA-16 (DEC-008): en el perfil, el aviso con la vacante que el estudiante eligió antes de
 * registrarse o de completar su perfil, con lo que le falta para postular, y el regreso a ella en cuanto
 * lo tenga. No se muestra si la vacante ya no recibe postulaciones, si ya se postuló o si la vacante
 * guardada es de otra cuenta.
 *
 * `regresarAutomaticamente`: en `/perfil` lo lleva de regreso solo; en los pasos de "Completa tu Perfil"
 * solo ofrece "Ir a la vacante", para no sacarlo a mitad de un paso.
 */
export default async function AvisoVacantePendiente({ usuarioId, regresarAutomaticamente = true }: {
    usuarioId: number;
    regresarAutomaticamente?: boolean;
}) {
    const intencion = await leerIntencionPostular();
    if (!intencionEsDe(intencion, usuarioId)) return null;

    const [vacante, estudiante] = await Promise.all([
        prisma.vacante.findUnique({
            where: { id: intencion.vacanteId },
            select: {
                titulo: true, estatus: true, fecha_limite: true,
                empresa: { select: { nombre_comercial: true, estatus_verificacion: true, usuario: { select: { estadoCuenta: true } } } },
            },
        }),
        prisma.estudiante.findUnique({ where: { usuarioId }, select: { id: true, ...SELECT_REQUISITOS_PARA_POSTULAR } }),
    ]);
    if (!vacante || !estudiante || !esVisibleParaEstudiantes(vacante)) return null;

    const yaPostulado = await prisma.postulacion.findUnique({
        where: { estudianteId_vacanteId: { estudianteId: estudiante.id, vacanteId: intencion.vacanteId } },
        select: { id: true },
    });
    if (yaPostulado) return null;

    // RN-POS-02: lo que le falta, de la misma lista que revisa la acción de postular
    const faltantes = faltantesParaPostular(estudiante);
    const listo = faltantes.length === 0;
    return (
        <AvisoVacantePendienteCliente
            titulo={vacante.titulo}
            empresa={vacante.empresa.nombre_comercial}
            destino={intencion.redirect}
            listo={listo}
            faltantes={faltantes.map((f) => f.etiqueta)}
            regresoPendiente={Boolean(intencion.regresarAlCompletar)}
            regresarAutomaticamente={regresarAutomaticamente}
        />
    );
}
