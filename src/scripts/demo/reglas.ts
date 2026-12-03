/*
 * Las reglas que deben cumplir los datos de la siembra antes de tocar la base: las mismas que la app exige en sus
 * formularios y en sus cambios de estado (RN-EMP, RN-VAC, RN-POS, RN-CTA), más las fechas que evitan que la tarea
 * diaria actúe sobre los datos recién sembrados. `revisarDatos` devuelve la lista de problemas; vacía si todo cumple.
 * También aquí la línea de tiempo de cada empresa, que usan la siembra y la verificación.
 */

import { CATALOGO_HABILIDADES } from "@/lib/data/habilidades";
import { MAX_HABILIDADES } from "@/lib/habilidades";
import { CUATRIMESTRE_MAXIMO, MATRICULA_REGEX, RFC_REGEX } from "@/lib/registro/esquemas";
import { esTelefonoValido } from "@/lib/telefonoContacto";
import { getMunicipios } from "@/lib/ubicacionesMexico";
import { DIAS_MAXIMOS_FECHA_LIMITE } from "@/lib/vacanteFechaLimite";
import { mensajeObligatorio } from "@/lib/postulaciones/textosDecision";
import { EMPRESAS_DEMO, type EmpresaDemo } from "./datos/empresas";
import { ESTUDIANTES_DEMO, type EstudianteDemo } from "./datos/estudiantes";
import { VACANTES_DEMO, type VacanteDemo } from "./datos/vacantes";
import { POSTULACIONES_DEMO, type PostulacionDemo } from "./datos/postulaciones";
import { PUBLICACIONES_DEMO, REPORTE_DEMO, type AutorDemo, type ComentarioDemo, type PublicacionDemo, type ReporteDemo } from "./datos/comunidad";
import FOTOS from "./datos/fotos.json";

export const ESTADO = "Quintana Roo";
/** Hace cuántos días la escuela suspendió a la suspendida: lejos de los 30 de RN-EMP-09, que cierran sus vacantes. */
export const SUSPENSION_HACE_DIAS = 10;
/** Hace cuántos días la escuela desactivó la cuenta de la empresa desactivada. */
export const DESACTIVACION_HACE_DIAS = 5;
/** Las abiertas y pausadas cierran después de esto, para que no venzan alrededor de la presentación. */
export const DIAS_MINIMOS_ABIERTA = 20;

export type FotoDemo = { url: string; openverse: string; titulo: string };
export type FotosEmpresa = { fotos: FotoDemo[]; banner: FotoDemo | null };
export const FOTOS_DEMO = FOTOS as Record<string, FotosEmpresa>;

export type DatosDemo = {
    empresas: EmpresaDemo[];
    vacantes: VacanteDemo[];
    estudiantes: EstudianteDemo[];
    postulaciones: PostulacionDemo[];
    publicaciones: PublicacionDemo[];
    reporte: ReporteDemo;
    fotos: Record<string, FotosEmpresa>;
};

export const DATOS_DEMO: DatosDemo = {
    empresas: EMPRESAS_DEMO,
    vacantes: VACANTES_DEMO,
    estudiantes: ESTUDIANTES_DEMO,
    postulaciones: POSTULACIONES_DEMO,
    publicaciones: PUBLICACIONES_DEMO,
    reporte: REPORTE_DEMO,
    fotos: FOTOS_DEMO,
};

/** Un instante `dias` días (y `horas` horas) antes de `ahora`. */
export function hace(ahora: Date, dias: number, horas = 0): Date {
    return new Date(ahora.getTime() - (dias * 24 + horas) * 3_600_000);
}

/** La línea de tiempo de una empresa, en días antes de la siembra (null: no le pasó). */
export type LineaEmpresa = {
    registro: number;
    solicitud: number | null;
    /** La revisión de la escuela: aprobación, rechazo o constancia que no coincide. */
    revision: number | null;
    aprobacion: number | null;
    suspension: number | null;
    desactivacion: number | null;
};

/** Se registra, envía su solicitud al día siguiente y la escuela la revisa dos días después. */
export function lineaEmpresa(empresa: EmpresaDemo): LineaEmpresa {
    const r = empresa.registradaHaceDias;
    const enviada = empresa.estadoDemo !== "SIN_ENVIAR";
    const revisada = !["SIN_ENVIAR", "PENDIENTE"].includes(empresa.estadoDemo);
    const aprobada = ["APROBADA", "SUSPENDIDA", "DESACTIVADA"].includes(empresa.estadoDemo);
    return {
        registro: r,
        solicitud: enviada ? r - 1 : null,
        revision: revisada ? r - 3 : null,
        aprobacion: aprobada ? r - 3 : null,
        suspension: empresa.estadoDemo === "SUSPENDIDA" ? SUSPENSION_HACE_DIAS : null,
        desactivacion: empresa.estadoDemo === "DESACTIVADA" ? DESACTIVACION_HACE_DIAS : null,
    };
}

/** Puede publicar, comentar y reaccionar en la comunidad: empresa aprobada con la cuenta activa. */
export function empresaActivaEnComunidad(empresa: EmpresaDemo): boolean {
    return empresa.estadoDemo === "APROBADA";
}

/** El estudiante cumple RN-POS-02 y llega al 100% del perfil. */
export function perfilCompleto(estudiante: EstudianteDemo): boolean {
    return estudiante.conFotoYCv && Boolean(estudiante.bio?.trim()) && estudiante.habilidades.length > 0 &&
        estudiante.experiencias.length + estudiante.proyectos.length > 0;
}

/** Las que siguen esperando respuesta de la empresa. */
export const ESTADOS_PENDIENTES = ["ENVIADA", "VISTA", "EN_REVISION"] as const;

/** Hace cuántos días se cerró una vacante cerrada (por la empresa o al desactivar su cuenta). */
export function cierreVacante(vacante: VacanteDemo, empresa: EmpresaDemo, postulaciones: PostulacionDemo[]): number | null {
    if (vacante.estadoDemo === "CERRADA_DESACTIVADA") return lineaEmpresa(empresa).desactivacion;
    if (vacante.estadoDemo !== "CERRADA_EMPRESA") return null;
    // Unos días después de la última decisión de la empresa, y antes de su fecha límite
    const ultima = Math.min(...postulaciones.filter((p) => p.vacante === vacante.clave).map((p) => p.haceDias), vacante.publicadaHaceDias);
    return Math.max(1, -vacante.cierraEnDias + 1, ultima - 5);
}

const IDIOMA = /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+ - (A1|A2|B1|B2|C1|C2|Nativo)$/;
const HORARIO = /^([01][0-9]|2[0-3]):[0-5][0-9] - ([01][0-9]|2[0-3]):[0-5][0-9]$/;
const HABILIDADES = new Set(CATALOGO_HABILIDADES.map((h) => h.nombre));

export function revisarDatos(datos: DatosDemo = DATOS_DEMO): string[] {
    const problemas: string[] = [];
    const falla = (condicion: unknown, texto: string) => { if (!condicion) problemas.push(texto); };
    const municipios = getMunicipios(ESTADO);
    const empresas = new Map(datos.empresas.map((e) => [e.clave, e]));
    const vacantes = new Map(datos.vacantes.map((v) => [v.clave, v]));
    const estudiantes = new Map(datos.estudiantes.map((e) => [e.clave, e]));

    const unicos = (nombre: string, valores: string[]) => {
        const vistos = new Set<string>();
        for (const v of valores) {
            falla(!vistos.has(v), `${nombre} repetido: ${v}`);
            vistos.add(v);
        }
    };
    unicos("Clave de empresa", datos.empresas.map((e) => e.clave));
    unicos("Clave de vacante", datos.vacantes.map((v) => v.clave));
    unicos("Clave de estudiante", datos.estudiantes.map((e) => e.clave));
    unicos("Correo", [...datos.empresas, ...datos.estudiantes].map((c) => c.correo));
    unicos("RFC", datos.empresas.map((e) => e.rfc));
    unicos("Matrícula", datos.estudiantes.map((e) => e.matricula));
    unicos("Postulación", datos.postulaciones.map((p) => `${p.estudiante}→${p.vacante}`));
    unicos("Publicación", datos.publicaciones.map((p) => p.clave));

    for (const [demo, quien] of [["empresa1", "empresa"], ["empresa2", "empresa"], ["estudiante1", "estudiante"], ["estudiante2", "estudiante"]] as const) {
        const cuentas = quien === "empresa" ? datos.empresas.filter((e) => e.demo === demo) : datos.estudiantes.filter((e) => e.demo === demo);
        falla(cuentas.length === 1, `Debe haber una sola cuenta de demostración «${demo}»`);
    }

    // Empresas (RN-EMP-03, RN-EMP-04)
    for (const e of datos.empresas) {
        const linea = lineaEmpresa(e);
        const yo = `Empresa ${e.clave}`;
        falla(e.correo.endsWith(".invalid"), `${yo}: el correo debe ser de un dominio .invalid`);
        falla(RFC_REGEX.test(e.rfc), `${yo}: RFC inválido`);
        falla(e.razon_social.length >= 3 && e.razon_social.length <= 200, `${yo}: razón social fuera de rango`);
        falla(e.estado === ESTADO && municipios.includes(e.municipio), `${yo}: municipio fuera del catálogo`);
        falla(/^\d{10}$/.test(e.contacto.telefono), `${yo}: el teléfono debe tener 10 dígitos`);
        falla(e.contacto.cargo.length >= 2 && e.contacto.cargo.length <= 150, `${yo}: cargo fuera de rango`);
        falla(e.estadoDemo === "SIN_ENVIAR" || (e.descripcion?.trim() && e.descripcion.length <= 1000), `${yo}: le falta la descripción o pasa de 1000 caracteres`);
        falla(e.estadoDemo === "SIN_ENVIAR" || (datos.fotos[e.clave]?.fotos.length ?? 0) > 0, `${yo}: envió su solicitud sin fotos`);
        falla(!["REQUIERE_CAMBIOS", "RECHAZADA", "SUSPENDIDA", "DESACTIVADA"].includes(e.estadoDemo) || e.motivo?.trim(), `${yo}: falta el motivo de la escuela`);
        falla(!e.demo || e.estadoDemo === "APROBADA", `${yo}: una cuenta de demostración debe estar aprobada`);
        for (const dia of [linea.solicitud, linea.revision]) falla(dia === null || dia >= 1, `${yo}: se registró muy tarde para su estado`);
        falla(linea.suspension === null || linea.aprobacion! > linea.suspension, `${yo}: la suspendieron antes de aprobarla`);
        falla(linea.desactivacion === null || linea.aprobacion! > linea.desactivacion, `${yo}: la desactivaron antes de aprobarla`);
    }
    for (const clave of Object.keys(datos.fotos)) falla(empresas.has(clave), `Fotos de una empresa que no existe: ${clave}`);

    // Vacantes (RN-VAC-04, RN-VAC-11, RN-EMP-08, RN-CTA-11)
    for (const v of datos.vacantes) {
        const yo = `Vacante ${v.clave}`;
        const e = empresas.get(v.empresa);
        if (!e) { problemas.push(`${yo}: la empresa ${v.empresa} no existe`); continue; }
        const linea = lineaEmpresa(e);
        falla(linea.aprobacion !== null && v.publicadaHaceDias < linea.aprobacion, `${yo}: se publicó antes de aprobar a la empresa`);
        falla(e.estadoDemo !== "SUSPENDIDA" || (v.estadoDemo === "PAUSADA" && v.publicadaHaceDias > linea.suspension!), `${yo}: la suspensión pausa las abiertas que ya existían`);
        falla((e.estadoDemo === "DESACTIVADA") === (v.estadoDemo === "CERRADA_DESACTIVADA"), `${yo}: solo la desactivación cierra con EMPRESA_DESACTIVADA, y cierra todas`);
        falla(v.titulo.trim().length >= 5 && v.titulo.trim().length <= 100, `${yo}: título fuera de 5 a 100 caracteres`);
        falla(v.descripcion.trim().length >= 20, `${yo}: descripción de menos de 20 caracteres`);
        falla(HORARIO.test(v.horario), `${yo}: el horario debe ser «HH:mm - HH:mm»`);
        falla(municipios.includes(v.municipio ?? e.municipio), `${yo}: municipio fuera del catálogo`);
        falla(v.habilidades_req.length > 0 && v.habilidades_req.length <= MAX_HABILIDADES, `${yo}: de 1 a ${MAX_HABILIDADES} habilidades`);
        for (const h of v.habilidades_req) falla(HABILIDADES.has(h), `${yo}: «${h}» no está en el catálogo`);
        for (const i of v.idiomas_req) falla(IDIOMA.test(i), `${yo}: idioma «${i}» sin el formato «Inglés - B2»`);
        falla(v.sueldo_min === null || v.sueldo_max === null || v.sueldo_min <= v.sueldo_max, `${yo}: sueldo mínimo mayor que el máximo`);
        const plazo = v.publicadaHaceDias + v.cierraEnDias;
        falla(plazo >= 1 && plazo <= DIAS_MAXIMOS_FECHA_LIMITE, `${yo}: la fecha límite debe quedar de 1 a ${DIAS_MAXIMOS_FECHA_LIMITE} días después de publicarla`);
        if (v.estadoDemo === "ABIERTA" || v.estadoDemo === "PAUSADA") {
            falla(v.cierraEnDias >= DIAS_MINIMOS_ABIERTA, `${yo}: una abierta o pausada debe cerrar en ${DIAS_MINIMOS_ABIERTA} días o más`);
        }
        if (v.estadoDemo === "VENCIDA") falla(v.cierraEnDias <= -1, `${yo}: una vencida tiene la fecha límite en el pasado`);
        const cierre = cierreVacante(v, e, datos.postulaciones);
        falla(cierre === null || (cierre < v.publicadaHaceDias && cierre >= 1), `${yo}: se cerró fuera de su vigencia`);
    }

    // Estudiantes (RN-CTA, RN-POS-02)
    for (const s of datos.estudiantes) {
        const yo = `Estudiante ${s.clave}`;
        falla(s.correo.endsWith(".invalid"), `${yo}: el correo debe ser de un dominio .invalid`);
        falla(MATRICULA_REGEX.test(s.matricula), `${yo}: matrícula de 10 dígitos`);
        falla(s.periodo === null || (s.periodo >= 1 && s.periodo <= CUATRIMESTRE_MAXIMO), `${yo}: cuatrimestre fuera de rango`);
        falla(municipios.includes(s.municipio), `${yo}: municipio fuera del catálogo`);
        falla(!s.telefono || esTelefonoValido(s.telefono), `${yo}: teléfono inválido`);
        falla(!s.bio || s.bio.length <= 500, `${yo}: biografía de más de 500 caracteres`);
        falla(s.habilidades.length <= MAX_HABILIDADES, `${yo}: más de ${MAX_HABILIDADES} habilidades`);
        for (const h of s.habilidades) falla(HABILIDADES.has(h), `${yo}: «${h}» no está en el catálogo`);
        for (const i of s.idiomas) falla(IDIOMA.test(i), `${yo}: idioma «${i}» sin el formato «Inglés - B2»`);
        for (const x of [...s.experiencias, ...s.proyectos]) {
            falla(x.finHaceMeses === null || x.finHaceMeses < x.inicioHaceMeses, `${yo}: una experiencia o proyecto termina antes de empezar`);
        }
        falla(!s.conFotoYCv || perfilCompleto(s), `${yo}: tiene foto y CV pero el perfil no llega al 100%`);
        falla(!s.demo || perfilCompleto(s), `${yo}: una cuenta de demostración debe tener el perfil completo`);
        falla(!s.desactivado || !s.enComunidad, `${yo}: una cuenta desactivada no participa en la comunidad`);
    }

    // Postulaciones (RN-POS-01, RN-POS-02, RN-POS-07, RN-POS-11, RN-VAC-06)
    for (const p of datos.postulaciones) {
        const yo = `Postulación ${p.estudiante}→${p.vacante}`;
        const s = estudiantes.get(p.estudiante);
        const v = vacantes.get(p.vacante);
        if (!s || !v) { problemas.push(`${yo}: el estudiante o la vacante no existe`); continue; }
        const e = empresas.get(v.empresa)!;
        falla(perfilCompleto(s) && !s.desactivado, `${yo}: solo se postula quien tiene el perfil completo y la cuenta activa`);
        falla(s.registradoHaceDias > p.haceDias, `${yo}: se postuló antes de registrarse`);
        falla(v.publicadaHaceDias > p.haceDias, `${yo}: se postuló antes de que se publicara la vacante`);
        falla(-p.haceDias <= v.cierraEnDias, `${yo}: se postuló después de la fecha límite`);
        falla(p.haceDias >= 1, `${yo}: debe haberse postulado al menos un día antes`);
        falla(e.estadoDemo === "APROBADA", `${yo}: la empresa debe estar aprobada para decidir y avisar`);
        const cierre = cierreVacante(v, e, datos.postulaciones);
        falla(cierre === null || p.haceDias > cierre, `${yo}: se postuló después del cierre de la vacante`);
        const pendiente = (ESTADOS_PENDIENTES as readonly string[]).includes(p.estadoDemo);
        falla(!pendiente || ["ABIERTA", "PAUSADA"].includes(v.estadoDemo), `${yo}: una pendiente solo en una vacante abierta o pausada`);
        falla(p.estadoDemo !== "RECHAZADA_CIERRE" || v.estadoDemo === "CERRADA_EMPRESA", `${yo}: «No seleccionada» por cierre solo en una vacante que la empresa cerró`);
        falla(!mensajeObligatorio("ACEPTADA") || p.estadoDemo !== "ACEPTADA" || p.mensajeEmpresa?.trim(), `${yo}: seleccionar exige el mensaje de la empresa`);
        falla(!p.mensajeEmpresa || ["ACEPTADA", "RECHAZADA", "EN_REVISION"].includes(p.estadoDemo), `${yo}: solo lleva mensaje una decisión de la empresa`);
    }
    const demo2 = datos.estudiantes.find((s) => s.demo === "estudiante2");
    falla(!demo2 || !datos.postulaciones.some((p) => p.estudiante === demo2.clave), "El estudiante 2 de la demostración se postula en vivo: no lleva postulaciones");

    // Comunidad (DEC-096, DEC-097)
    const autor = (a: AutorDemo): { valido: boolean; registro: number } => {
        const [tipo, clave] = a.split(":");
        if (tipo === "empresa") {
            const e = empresas.get(clave);
            return { valido: !!e && empresaActivaEnComunidad(e), registro: e ? lineaEmpresa(e).aprobacion ?? 0 : 0 };
        }
        const s = estudiantes.get(clave);
        return { valido: !!s && s.enComunidad && !s.desactivado, registro: s?.registradoHaceDias ?? 0 };
    };
    const comentarios = new Map<string, ComentarioDemo & { publicacion: string }>();
    for (const pub of datos.publicaciones) {
        const yo = `Publicación ${pub.clave}`;
        const a = autor(pub.autor);
        falla(a.valido, `${yo}: el autor no puede publicar en la comunidad`);
        falla(a.registro * 24 > pub.haceHoras, `${yo}: se publicó antes de que el autor pudiera hacerlo`);
        const largo = pub.contenido.trim().length;
        falla(largo >= (pub.autor.startsWith("estudiante:") ? 10 : 5) && largo <= 2000, `${yo}: largo fuera de rango`);
        if (pub.vacante) {
            const v = vacantes.get(pub.vacante);
            falla(v && `empresa:${v.empresa}` === pub.autor && v.estadoDemo === "ABIERTA", `${yo}: solo enlaza una vacante abierta de la empresa que publica`);
        }
        unicos(`Reacción en ${pub.clave}`, pub.reacciones);
        for (const r of pub.reacciones) {
            const quien = autor(r);
            falla(quien.valido && quien.registro * 24 > pub.haceHoras, `${yo}: ${r} no puede reaccionar`);
        }
        const revisar = (c: ComentarioDemo, antesDe: number) => {
            const quien = autor(c.autor);
            falla(quien.valido, `${yo}: ${c.autor} no puede comentar`);
            falla(c.haceHoras < antesDe && c.haceHoras > 0, `${yo}: un comentario va antes de lo que comenta`);
            falla(c.contenido.trim().length > 0 && c.contenido.length <= 500, `${yo}: comentario vacío o de más de 500 caracteres`);
            if (c.clave) comentarios.set(c.clave, { ...c, publicacion: pub.clave });
            for (const r of c.respuestas ?? []) revisar(r, c.haceHoras);
        };
        for (const c of pub.comentarios) revisar(c, pub.haceHoras);
    }
    const reportado = comentarios.get(datos.reporte.comentario);
    falla(reportado, "El reporte apunta a un comentario que no existe");
    if (reportado) {
        falla(autor(datos.reporte.denunciante).valido && datos.reporte.denunciante !== reportado.autor, "Quien reporta debe poder participar y no ser el autor");
        falla(datos.reporte.haceHoras < reportado.haceHoras, "El reporte va después del comentario");
    }
    return problemas;
}
