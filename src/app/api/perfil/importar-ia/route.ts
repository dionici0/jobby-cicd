import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { estaEncendido, responderFuncionApagada } from '@/lib/interruptores';
import { estudianteParaIa } from '@/lib/ia/estudianteIa';
import { z } from 'zod';
import { LIMITES_IMPORTAR, normalizarFecha } from '@/lib/ia/datosCv';
import { normalizarListaHabilidades } from '@/lib/habilidades';

// Guarda en el perfil lo que el estudiante confirmó de su CV analizado (RN-GEN-02, KAN-48). No llama a la IA, así que
// no gasta un uso. Reemplaza por sección (PM 2026-11-23) y una sección vacía conserva lo que había: nunca deja sin
// biografía ni habilidades, que hacen falta para postularse (DEC-039, HZ-77). Los datos llegan del navegador, así que
// se validan con límites de tamaño.

const L = LIMITES_IMPORTAR;
const texto = (max: number) => z.string().trim().max(max, `máximo ${max} caracteres`);
const lista = (maxElementos: number, maxCaracteres: number) =>
  z.array(z.string().trim().max(maxCaracteres, `máximo ${maxCaracteres} caracteres`)).max(maxElementos, `máximo ${maxElementos}`).default([])
    .transform((elementos) => elementos.filter((e) => e.length > 0));
// Una fecha que no se entiende ya no se guarda como «hoy»: el importador la pide antes de guardar
const fecha = z.string().trim().refine((valor) => normalizarFecha(valor) === valor, "fecha en formato AAAA-MM-DD");

const ExperienciaSchema = z.object({
  empresa: texto(L.empresa).min(1, "falta la empresa"),
  puesto: texto(L.puesto).min(1, "falta el puesto"),
  logros: z.array(texto(L.logro)).max(L.logros, `máximo ${L.logros} logros`).default([]),
  fechaInicio: fecha,
  fechaFin: z.union([fecha, z.literal("")]).nullable().optional(),
});

const ImportarPerfilSchema = z.object({
  resumen: texto(L.resumen).default(""),
  habilidades: lista(L.habilidades, L.etiqueta),
  idiomas: lista(L.idiomas, L.etiqueta),
  experiencias: z.array(ExperienciaSchema).max(L.experiencias, `máximo ${L.experiencias} experiencias`).default([]),
  educacion: z.array(z.object({
    titulo: texto(L.titulo).min(1, "falta el título"),
    institucion: texto(L.institucion).min(1, "falta la institución"),
    año: z.number().int().min(L.anioMinimo).max(L.anioMaximo).nullable().optional(),
  })).max(L.estudios, `máximo ${L.estudios} estudios`).default([]),
});

const NOMBRES_CAMPO: Record<string, string> = {
  resumen: "el resumen", habilidades: "las habilidades", idiomas: "los idiomas", experiencias: "las experiencias",
  educacion: "la educación",
};

/** El primer problema, dicho para el estudiante: «Revisa las experiencias (2): falta el puesto». */
function primerProblema(error: z.ZodError): string {
  const problema = error.issues[0];
  if (!problema) return "Los datos proporcionados no son válidos.";
  const [seccion, indice] = problema.path;
  const donde = NOMBRES_CAMPO[String(seccion)] ?? "los datos";
  const numero = typeof indice === "number" ? ` (${indice + 1})` : "";
  return `Revisa ${donde}${numero}: ${problema.message}.`;
}

/** Secciones que llegaron vacías y por eso se conservaron como estaban. */
export type SeccionConservada = 'biografia' | 'habilidades' | 'idiomas' | 'experiencias' | 'educacion';

/** Las fechas ya vienen validadas como AAAA-MM-DD; se guardan como las demás fechas de calendario (00:00Z). */
function fechaGuardada(valor: string): Date {
  return new Date(`${valor}T00:00:00Z`);
}

export async function POST(request: Request) {
  if (!estaEncendido('cvIa')) return responderFuncionApagada();

  try {
    // 1. Solo estudiantes con su cuenta activa (HZ-77)
    const estudiante = await estudianteParaIa();
    if ('respuesta' in estudiante) return estudiante.respuesta;

    // 2. Obtener y validar el cuerpo de la petición
    const body = await request.json().catch(() => null);
    const result = ImportarPerfilSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({
        error: 'INVALID_DATA',
        message: body && typeof body === 'object' ? primerProblema(result.error) : 'Los datos proporcionados no son válidos.',
      }, { status: 400 });
    }

    const { resumen, idiomas, experiencias, educacion } = result.data;
    // DEC-089: la IA trae las habilidades como las leyó del CV; se guardan normalizadas, sin repetidas y hasta 15
    const habilidades = normalizarListaHabilidades(result.data.habilidades);
    const conservadas: SeccionConservada[] = [];
    if (!resumen) conservadas.push('biografia');
    if (habilidades.length === 0) conservadas.push('habilidades');
    if (idiomas.length === 0) conservadas.push('idiomas');
    if (experiencias.length === 0) conservadas.push('experiencias');
    if (educacion.length === 0) conservadas.push('educacion');

    // 3. Una sola transacción: o se guarda todo o nada
    await prisma.$transaction(async (tx) => {
      // A. Biografía, habilidades e idiomas: solo las secciones que trajeron algo
      await tx.estudiante.update({
        where: { id: estudiante.estudianteId },
        data: {
          ...(resumen ? { bio: resumen } : {}),
          ...(habilidades.length > 0 ? { habilidades } : {}),
          ...(idiomas.length > 0 ? { idiomas } : {}),
        }
      });

      if (experiencias.length > 0) {
        // B. Asegurar PerfilComunidad (requerido por el FK perfilId de ExperienciaEstudiante)
        const perfilComunidad = await tx.perfilComunidad.upsert({
          where: { estudianteId: estudiante.estudianteId },
          create: {
            estudianteId: estudiante.estudianteId,
            presenciaSocialActiva: false,
            permitirPropuestas: false,
            mostrarEnInternet: false,
          },
          update: {},
        });

        // C. Reemplazar SOLO las experiencias declaradas (sin postulacionId). Nunca se borran las acreditadas, las que
        // están en revisión con una empresa ni las ligadas a una vacante. Sus publicaciones del muro se borran con
        // ellas, como al eliminar una experiencia a mano (`eliminarExperienciaAction`).
        const declaradas = { estudianteId: estudiante.estudianteId, postulacionId: null, estatusConfirmacion: "DECLARADA" as const };
        await tx.publicacion.deleteMany({ where: { experiencia: declaradas } });
        await tx.experienciaEstudiante.deleteMany({ where: declaradas });

        await tx.experienciaEstudiante.createMany({
          data: experiencias.map((exp) => {
            const logrosLimpios = exp.logros.filter(l => l.length > 0);
            const aportacionLogro = logrosLimpios[0] ?? null;
            const actividadesRestantes = logrosLimpios.slice(1)
              .map(l => `• ${l}`)
              .join("\n");
            const fechaFinParsed = exp.fechaFin ? fechaGuardada(exp.fechaFin) : null;
            return {
              estudianteId: estudiante.estudianteId,
              perfilId: perfilComunidad.id,
              empresaId: null,
              empresaNombreExterno: exp.empresa || null,
              tipo: "EMPLEO_FORMAL" as const,
              puestoFuncion: exp.puesto,
              fechaInicio: fechaGuardada(exp.fechaInicio),
              fechaFin: fechaFinParsed,
              esActual: !fechaFinParsed,
              aportacionLogro,
              actividades: actividadesRestantes.length > 0 ? actividadesRestantes : null,
              habilidades: [],
              version: 1,
              estatusConfirmacion: "DECLARADA" as const,
              compartidaEnMuro: false,
            };
          })
        });
      }

      // D. Reemplazar la educación, solo si trajo al menos un estudio
      if (educacion.length > 0) {
        await tx.educacionExtra.deleteMany({
          where: { estudianteId: estudiante.estudianteId }
        });
        await tx.educacionExtra.createMany({
          data: educacion.map((edu) => ({
            estudianteId: estudiante.estudianteId,
            titulo: edu.titulo,
            institucion: edu.institucion,
            año: edu.año ?? null
          }))
        });
      }
    });

    revalidatePath('/perfil');
    revalidatePath('/p/[id]', 'page');
    return NextResponse.json({
      success: true,
      message: 'Perfil actualizado con éxito con los datos del CV.',
      conservadas,
    });

  } catch (error: unknown) {
    console.error("Error al guardar perfil con IA:", error instanceof Error ? error.message : error);
    return NextResponse.json({
      error: 'DATABASE_ERROR',
      message: 'Ocurrió un error al guardar los datos en tu perfil profesional.'
    }, { status: 500 });
  }
}
