import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { RolUsuario } from "@prisma/client";
import { leerSnapshotPerfil, leerSnapshotVacante } from "@/lib/postulaciones/snapshot";
import { notFound, redirect } from "next/navigation";
import { 
    FileText, 
    ShieldCheck, 
    Clock, 
    Download,
    Cpu,
    Globe,
    ArrowLeft,
    Briefcase,
    Calendar,
    Mail,
    UserCircle,
    MapPin,
    GraduationCap,
    ExternalLink,
    UserX,
    Phone
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { encodeId, decodeId } from "@/lib/utils/hash";
import ExpedienteDecisionBar from "@/components/empresa/ExpedienteDecisionBar";
import { formatearFechaGuardada, formatearInstante } from "@/lib/fechasChetumal";
import { urlCVPostulacion } from "@/lib/cv/archivoCV";
import {
    estudianteOcultoAlLector, filtroLectorPostulacion, lectorDePostulacion, lectorPuedeVer,
} from "@/lib/postulaciones/accesoPostulacion";
import { puedeVerContacto, SIN_TELEFONO } from "@/lib/postulaciones/contactoSeleccionado";
import { motivoSinPermiso, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { ETIQUETA_ESTATUS_POSTULACION } from "@/lib/vacanteEstatus";
import { estaEncendido } from "@/lib/interruptores";
import {
    AVISO_CUENTA_NO_DISPONIBLE, ESTUDIANTE_DADO_DE_BAJA, SELECT_VISIBILIDAD_EMPRESA, SELECT_VISIBILIDAD_ESTUDIANTE, USUARIO_NO_DISPONIBLE,
    empresaVisible,
} from "@/lib/cuentas/visibilidad";
import { etiquetaContrato } from "@/lib/etiquetasVacante";

export default async function PerfilSnapshotPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const postulacionId = decodeId(id);

    if (!postulacionId) notFound();

    const usuarioInfo = await getUsuarioAutenticado({
        incluirDetalles: false,
        exigirVerificado: false,
    });
    if (!usuarioInfo) redirect("/login");

    if ((usuarioInfo.rol === RolUsuario.EMPRESA || usuarioInfo.rol === RolUsuario.ESTUDIANTE) && usuarioInfo.estadoCuenta === "PENDIENTE") {
        redirect("/verificar-correo");
    }

    // RN-POS-05: la misma regla que la dirección del CV (`accesoPostulacion`)
    const lector = lectorDePostulacion(usuarioInfo);
    if (!lector) notFound();
    const empresa = lector.rol === "EMPRESA" ? usuarioInfo.empresa : null;
    const estudiante = lector.rol === "ESTUDIANTE" ? usuarioInfo.estudiante : null;

    // La consulta filtra propiedad y gracia antes de leer los snapshots sensibles.
    const ahora = new Date();
    const postulacion = await prisma.postulacion.findFirst({
        where: { id: postulacionId, ...filtroLectorPostulacion(lector, ahora) },
        select: {
            id: true,
            vacanteId: true,
            estudianteId: true,
            estatus: true,
            version: true,
            createdAt: true,
            perfil_snapshot: true,
            vacante_snapshot: true,
            cvArchivoId: true,
            editableHasta: true,
            canceladaAt: true,
            motivoResolucion: true,
            // RN-GEN-05: solo el estado de las cuentas, para saber si se muestran; nunca el perfil vivo.
            estudiante: { select: SELECT_VISIBILIDAD_ESTUDIANTE },
            vacante: { select: { procesoConcluidoAt: true, empresa: { select: SELECT_VISIBILIDAD_EMPRESA } } },
        },
    });

    if (!postulacion) notFound();
    // La empresa ve lo mismo que en "Candidatos": sin canceladas, salvo las que se cancelaron por la baja
    // del estudiante después de que la empresa ya las tenía (RN-CTA-12)
    if (!lectorPuedeVer(lector, postulacion, ahora)) notFound();

    const backUrl = empresa
        ? `/empresa/candidatos/${encodeId(postulacion.vacanteId)}`
        : "/mis-postulaciones";

    // RN-GEN-05: la empresa no ve el expediente de un estudiante que ya no se muestra (queda la postulación
    // con su estatus) y el estudiante no ve el nombre de una empresa que ya no se muestra.
    const estudianteOculto = estudianteOcultoAlLector(lector, postulacion.estudiante);
    const empresaOculta = estudiante !== null && !empresaVisible(postulacion.vacante.empresa);
    const snap = leerSnapshotPerfil(estudianteOculto ? null : postulacion.perfil_snapshot);
    const snapV2 = snap && "version" in snap ? snap : null;
    const esV2 = snapV2 !== null;
    const identidad = snapV2?.identidad;
    const vacanteSnapshot = leerSnapshotVacante(postulacion.vacante_snapshot);
    const bioAMostrar = snap?.bio;
    const habilidadesAMostrar = snap?.habilidades ?? [];
    const idiomasAMostrar = snap?.idiomas ?? [];
    const experienciasAMostrar = snapV2?.experiencias ?? [];
    const proyectosAMostrar = snapV2?.proyectos ?? [];
    const educacionAMostrar = snapV2?.educacion_extra ?? [];

    // RN-POS-15 (DEC-037): del seleccionado, la empresa ve el correo de la cuenta y el teléfono, leídos de la cuenta
    // viva (no van en la copia). Antes de seleccionar, o con la cuenta dada de baja o desactivada, no.
    // RN-EMP-07 (KAN-37): `lectorDePostulacion` ya dejó fuera a la empresa que no ve a sus candidatos
    const permisos = empresa ? permisosEmpresa(empresa) : null;
    const contacto = postulacion.estudianteId !== null && puedeVerContacto({
        esEmpresaDuena: empresa !== null,
        empresaVeCandidatos: permisos?.verCandidatos === true,
        estatus: postulacion.estatus,
        estadoCuenta: postulacion.estudiante?.usuario?.estadoCuenta,
    })
        ? await prisma.estudiante.findUnique({
            where: { id: postulacion.estudianteId },
            select: { telefono: true, usuario: { select: { correo: true } } },
        })
        : null;

    // RN-POS-05 (DEC-042): el PDF se abre por su dirección, que revisa los mismos permisos; no va en la página
    const urlCV = postulacion.cvArchivoId ? urlCVPostulacion(postulacion.id) : null;

    const showExperiencias = experienciasAMostrar && experienciasAMostrar.length > 0;
    const showProyectos = proyectosAMostrar && proyectosAMostrar.length > 0;
    const showHabilidades = habilidadesAMostrar && habilidadesAMostrar.length > 0;
    const showIdiomas = idiomasAMostrar && idiomasAMostrar.length > 0;
    const showEducacion = educacionAMostrar && educacionAMostrar.length > 0;

    return (
        <div className="min-h-screen bg-slate-50/50 flex flex-col font-sans text-slate-900 pb-20">
            {/* Header */}
            <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm shadow-slate-100">
                <div className="max-w-4xl mx-auto px-4 md:px-6 py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <Link 
                            href={backUrl} 
                            className="p-2.5 hover:bg-slate-100 rounded-xl transition-all text-slate-400 hover:text-slate-600 border border-slate-100 hover:border-slate-200 flex items-center justify-center shadow-sm"
                            title="Volver"
                        >
                            <ArrowLeft className="w-4 h-4" />
                        </Link>
                        <div>
                            <h1 className="text-sm md:text-base font-black tracking-tight leading-none text-slate-800">Expediente de Postulación</h1>
                            <p className="text-[9px] md:text-[10px] text-slate-450 font-black uppercase tracking-widest mt-1.5 flex items-center gap-1.5">
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                {esV2 ? "Snapshot Inmutable V2" : snap ? "Snapshot Histórico V1" : "Snapshot no disponible"}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                        <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center text-white font-black italic text-xs shadow-sm">UT</div>
                        <span className="font-black text-sm tracking-tight text-slate-800 hidden sm:inline">Joby</span>
                    </div>
                </div>
            </header>

            <main className="max-w-4xl mx-auto px-4 md:px-6 pt-8 w-full space-y-6">
                {/* RN-POS-06 (PM, 2026-11-19): la aprobada y la que está en correcciones tras haber sido aprobada
                    marcan «Vista» y deciden; en revisión, la empresa solo consulta */}
                {permisos?.avanzarCandidatos && !estudianteOculto && (
                    <ExpedienteDecisionBar
                        postulacionId={postulacion.id}
                        nombreCandidato={identidad ? `${identidad.nombre} ${identidad.apellidoPaterno}` : "Candidato"}
                        estatusActual={postulacion.estatus}
                        versionActual={postulacion.version}
                        registrarPrimeraVista={postulacion.estatus !== "CANCELADA"}
                        puedeDecidir={!postulacion.vacante.procesoConcluidoAt}
                        puedeSeleccionar={permisos.seleccionar}
                        // El chat sigue como estaba, solo para la empresa aprobada y con su interruptor encendido (P-GEN-05)
                        puedeInvitarAConversar={estaEncendido("chat") && empresa?.estatus_verificacion === "APROBADA"}
                    />
                )}
                {empresa && permisos && !permisos.avanzarCandidatos && (
                    <p role="status" className="bg-white rounded-[24px] p-5 border border-slate-200 shadow-sm text-sm font-semibold text-slate-600">
                        {motivoSinPermiso(empresa, "avanzar")}
                    </p>
                )}

                {estudianteOculto ? (
                    <div className="bg-slate-100/70 rounded-[24px] p-6 border border-slate-200/80 flex items-start gap-4 shadow-sm">
                        <div className="p-2.5 bg-slate-200/70 rounded-xl shrink-0">
                            <UserX className="w-5 h-5 text-slate-600" />
                        </div>
                        <div>
                            <h5 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-1">{postulacion.estudiante ? USUARIO_NO_DISPONIBLE : ESTUDIANTE_DADO_DE_BAJA}</h5>
                            <p className="text-[11px] font-semibold text-slate-500 leading-relaxed">
                                {AVISO_CUENTA_NO_DISPONIBLE} Se conserva el estatus de la postulación, sin los datos del candidato.
                            </p>
                        </div>
                    </div>
                ) : (
                <div className="bg-slate-100/70 rounded-[24px] p-6 border border-slate-200/80 flex items-start gap-4 shadow-sm">
                    <div className="p-2.5 bg-slate-200/70 rounded-xl shrink-0">
                        <Clock className="w-5 h-5 text-slate-600" />
                    </div>
                    <div>
                        <h5 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-1">
                            {snap ? "Expediente Histórico Inmutable" : "Perfil histórico no disponible"}
                        </h5>
                        <p className="text-[11px] font-semibold text-slate-500 leading-relaxed">
                            {snap
                                ? "Los datos presentados corresponden al momento exacto en el que el candidato formalizó su postulación. Los cambios posteriores en el perfil general del estudiante no alteran este expediente para asegurar la transparencia del proceso de selección."
                                : "El perfil de esta postulación no fue registrado o no tiene un formato válido. No se muestran datos del perfil actual del estudiante como sustituto."}
                        </p>
                    </div>
                </div>
                )}

                {contacto && (
                    <section aria-label="Contacto del seleccionado" className="bg-emerald-50/60 rounded-[24px] p-6 border border-emerald-200/80 shadow-sm space-y-3">
                        <h3 className="text-xs font-black text-emerald-900 uppercase tracking-wider">Contacto</h3>
                        <p className="text-[11px] font-semibold text-emerald-800/80">
                            Seleccionaste a este candidato: contáctalo para seguir el proceso fuera de Joby.
                        </p>
                        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 text-sm font-semibold text-slate-700">
                            <a href={`mailto:${contacto.usuario.correo}`} className="flex items-center gap-1.5 hover:text-emerald-700 break-all">
                                <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
                                {contacto.usuario.correo}
                            </a>
                            {contacto.telefono ? (
                                <a href={`tel:${contacto.telefono.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1.5 hover:text-emerald-700">
                                    <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                                    {contacto.telefono}
                                </a>
                            ) : (
                                <span className="flex items-center gap-1.5 text-slate-400">
                                    <Phone className="w-4 h-4 shrink-0" />
                                    {SIN_TELEFONO}
                                </span>
                            )}
                        </div>
                    </section>
                )}

                {/* Detalles de la postulación (Vacante, estatus y fecha de envío) */}
                <div className="bg-white rounded-[24px] p-6 border border-slate-200/80 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="space-y-1">
                        <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Vacante Asociada</p>
                        <p className="text-sm font-black text-slate-800 leading-snug">{vacanteSnapshot?.titulo ?? "Vacante sin datos históricos"}</p>
                        <p className="text-[11px] font-bold text-teal-600 uppercase">{empresaOculta ? USUARIO_NO_DISPONIBLE : vacanteSnapshot?.empresaNombre ?? "Empresa sin datos históricos"}</p>
                    </div>
                    <div className="space-y-1">
                        <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Estatus de Postulación</p>
                        <div className="pt-0.5">
                            <span className={cn(
                                "px-3 py-1 rounded-full font-black uppercase tracking-widest border text-[10px]",
                                postulacion.estatus === "ENVIADA" ? "bg-blue-50 text-blue-600 border-blue-100" :
                                postulacion.estatus === "VISTA" ? "bg-amber-50 text-amber-600 border-amber-100" :
                                postulacion.estatus === "EN_REVISION" ? "bg-indigo-50 text-indigo-600 border-indigo-100" :
                                postulacion.estatus === "ACEPTADA" ? "bg-emerald-50 text-emerald-600 border-emerald-100" :
                                "bg-slate-50 text-slate-400 border-slate-200"
                            )}>
                                {ETIQUETA_ESTATUS_POSTULACION[postulacion.estatus]}
                            </span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Fecha de Envío</p>
                        <p className="text-sm font-black text-slate-800 pt-0.5 flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-slate-400" />
                            {formatearInstante(postulacion.createdAt, "larga")}
                        </p>
                    </div>
                </div>

                {/* Tarjeta Principal de Identidad */}
                {identidad ? (
                <div className="bg-white rounded-[24px] p-8 border border-slate-200/80 shadow-sm relative overflow-hidden flex flex-col md:flex-row gap-8 items-center md:items-start">
                    <div className="w-32 h-32 bg-gradient-to-br from-slate-100 to-slate-50 border border-slate-200/60 rounded-[36px] flex items-center justify-center relative shadow-md overflow-hidden shrink-0">
                        {identidad.foto_perfil_url ? (
                            <img 
                                src={identidad.foto_perfil_url} 
                                alt={`${identidad.nombre} ${identidad.apellidoPaterno}`} 
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <UserCircle className="w-20 h-20 text-slate-300" />
                        )}
                    </div>

                    <div className="flex-1 text-center md:text-left space-y-4">
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight leading-tight">
                                {identidad.nombre} {identidad.apellidoPaterno} {identidad.apellidoMaterno || ""}
                            </h1>
                            <p className="text-teal-600 font-black text-base mt-1 uppercase tracking-tight">
                                {identidad.carrera}
                            </p>
                            <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mt-1">
                                {identidad.universidad} ({identidad.universidadSiglas})
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-sm text-slate-500 font-semibold">
                            <span className="flex items-center gap-1.5">
                                <MapPin className="w-4 h-4 text-slate-400" />
                                {identidad.municipio ? `${identidad.municipio}, ${identidad.estado}` : "Ubicación"}
                            </span>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-2 justify-center md:justify-start">
                            {identidad.reubicacion && identidad.reubicacion !== "NO_DISPONIBLE" && (
                                <span className="px-3 py-1 bg-blue-50 text-blue-600 border border-blue-100 rounded-xl text-[10px] font-black uppercase tracking-widest">
                                    Movilidad: {identidad.reubicacion.replace(/_/g, ' ')}
                                </span>
                            )}
                            {Array.isArray(identidad.tipos_contrato) && identidad.tipos_contrato.map((tipo: string) => (
                                <span key={tipo} className="px-3 py-1 bg-teal-50 text-teal-600 border border-teal-100 rounded-xl text-[10px] font-black uppercase tracking-widest">
                                    {etiquetaContrato(tipo)}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
                ) : snap && (
                    <div className="bg-white rounded-[24px] p-6 border border-slate-200/80 shadow-sm space-y-2">
                        <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Identidad y trayectoria históricas no disponibles</h3>
                        <p className="text-xs font-semibold text-slate-500 leading-relaxed">
                            El expediente V1 solo conservó biografía, habilidades e idiomas. No se capturaron identidad, experiencia, proyectos ni educación adicional.
                        </p>
                    </div>
                )}

                {/* Biografía / Acerca de */}
                {bioAMostrar && (
                    <div className="bg-white rounded-[24px] p-8 border border-slate-200/80 shadow-sm space-y-4">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <UserCircle className="w-4 h-4 text-teal-600" />
                            Acerca de Mí (Carta de Presentación)
                        </h3>
                        <p className="text-slate-600 leading-relaxed text-sm whitespace-pre-wrap italic">&quot;{bioAMostrar}&quot;</p>
                    </div>
                )}

                {/* Grid de Habilidades e Idiomas */}
                {(showHabilidades || showIdiomas) && (
                    <div className={`grid grid-cols-1 ${showHabilidades && showIdiomas ? 'md:grid-cols-2' : ''} gap-6`}>
                        {showHabilidades && (
                            <div className="bg-white rounded-[24px] p-8 border border-slate-200/80 shadow-sm space-y-4">
                                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <Cpu className="w-4 h-4 text-teal-600" />
                                    Habilidades Técnicas
                                </h3>
                                <div className="flex flex-wrap gap-2">
                                    {habilidadesAMostrar.map((h: string, i: number) => (
                                        <span key={i} className="px-3 py-1.5 bg-slate-50 border border-slate-200/60 rounded-xl text-xs font-bold text-slate-600 shadow-sm uppercase tracking-tight">
                                            {h}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {showIdiomas && (
                            <div className="bg-white rounded-[24px] p-8 border border-slate-200/80 shadow-sm space-y-4">
                                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <Globe className="w-4 h-4 text-teal-600" />
                                    Idiomas
                                </h3>
                                <div className="space-y-2.5">
                                    {idiomasAMostrar.map((l: string, i: number) => (
                                        <div key={i} className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border border-slate-200/60 rounded-xl shadow-sm">
                                            <span className="text-xs font-bold text-slate-700 uppercase tracking-tight">{l}</span>
                                            <Globe className="w-3.5 h-3.5 text-slate-400" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Experiencia Laboral */}
                {showExperiencias && (
                    <div className="bg-white rounded-[24px] p-8 border border-slate-200/80 shadow-sm space-y-6">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <Briefcase className="w-4 h-4 text-teal-600" />
                            Trayectoria Laboral
                        </h3>
                        <div className="space-y-6 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-100">
                            {experienciasAMostrar.map((exp) => (
                                <div key={exp.id} className="relative pl-8 space-y-1.5">
                                    <div className="absolute left-[7px] top-1.5 w-3 h-3 rounded-full bg-teal-600 border-4 border-white shadow-sm ring-1 ring-teal-600/20"></div>
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                        <h4 className="font-bold text-slate-800 text-sm">{exp.puesto}</h4>
                                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wide flex items-center gap-1">
                                            <Calendar className="w-3 h-3 text-slate-300" />
                                            {formatearFechaGuardada(exp.fechaInicio, "mesAnio")} - {exp.fechaFin ? formatearFechaGuardada(exp.fechaFin, "mesAnio") : 'Actualidad'}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 font-bold uppercase">{exp.empresa}</p>
                                    {exp.logros && exp.logros.length > 0 && (
                                        <ul className="list-disc pl-4 space-y-1 mt-2">
                                            {exp.logros.map((logro: string, idx: number) => (
                                                <li key={idx} className="text-xs text-slate-600 leading-relaxed">{logro}</li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Proyectos */}
                {showProyectos && (
                    <div className="bg-white rounded-[24px] p-8 border border-slate-200/80 shadow-sm space-y-6">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <FileText className="w-4 h-4 text-teal-600" />
                            Proyectos Destacados
                        </h3>
                        <div className="space-y-6">
                            {proyectosAMostrar.map((proy) => (
                                <div key={proy.id} className="border-b border-slate-100 last:border-0 pb-6 last:pb-0 space-y-2">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <h4 className="font-bold text-slate-800 text-sm">{proy.nombre}</h4>
                                            {proy.url_enlace && (
                                                <a 
                                                    href={proy.url_enlace} 
                                                    target="_blank" 
                                                    rel="noopener noreferrer"
                                                    className="text-teal-600 hover:text-teal-700 transition-colors"
                                                    title="Ver proyecto en vivo"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </a>
                                            )}
                                        </div>
                                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wide flex items-center gap-1 shrink-0">
                                            <Calendar className="w-3 h-3 text-slate-300" />
                                            {formatearFechaGuardada(proy.fechaInicio, "mesAnio")} - {proy.fechaFin ? formatearFechaGuardada(proy.fechaFin, "mesAnio") : 'En Desarrollo'}
                                        </span>
                                    </div>
                                    {proy.puntos_clave && proy.puntos_clave.length > 0 && (
                                        <ul className="list-disc pl-4 space-y-1">
                                            {proy.puntos_clave.map((pt: string, idx: number) => (
                                                <li key={idx} className="text-xs text-slate-600 leading-relaxed">{pt}</li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Educación Adicional */}
                {showEducacion && (
                    <div className="bg-white rounded-[24px] p-8 border border-slate-200/80 shadow-sm space-y-6">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <GraduationCap className="w-4 h-4 text-teal-600" />
                            Educación Complementaria y Certificados
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {educacionAMostrar.map((edu) => (
                                <div key={edu.id} className="p-4 bg-slate-50 border border-slate-200/50 rounded-xl space-y-1">
                                    <h4 className="font-bold text-slate-800 text-xs leading-snug">{edu.titulo}</h4>
                                    <p className="text-[10px] text-slate-500 font-bold uppercase">{edu.institucion}</p>
                                    {edu.año && (
                                        <span className="inline-block text-[9px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded font-black mt-1">
                                            AÑO {edu.año}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Currículum Adjunto */}
                {!estudianteOculto && (
                <div className="space-y-4">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 ml-2">
                        <ShieldCheck className="w-4 h-4 text-teal-600" />
                        Currículum Adjunto (PDF Inmutable)
                    </h3>
                    {urlCV ? (
                        <div className="bg-white rounded-[24px] border border-slate-200 shadow-sm overflow-hidden">
                            <div className="p-4 bg-slate-50 border-b border-slate-200/60 flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 bg-slate-200/60 rounded-xl">
                                        <FileText className="w-5 h-5 text-slate-500" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-black text-slate-800 leading-none">{identidad ? `CV_${identidad.nombre}_${identidad.apellidoPaterno}.pdf` : "CV_Postulacion.pdf"}</p>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Archivo de Postulación (Inmutable)</p>
                                    </div>
                                </div>
                                <a 
                                    href={urlCV}
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 font-black text-xs"
                                >
                                    <Download className="w-4 h-4" />
                                    DESCARGAR PDF
                                </a>
                            </div>
                            <div className="w-full bg-slate-100 flex items-center justify-center">
                                <iframe 
                                    src={`${urlCV}#toolbar=0&navpanes=0`}
                                    className="w-full h-[800px] border-0"
                                    title="Vista previa del CV"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="bg-slate-100 rounded-[24px] p-12 text-slate-500 border border-dashed border-slate-200/80 flex flex-col items-center justify-center text-center shadow-inner">
                            <div className="w-16 h-16 bg-slate-200/50 rounded-2xl flex items-center justify-center mb-4">
                                <FileText className="w-8 h-8 text-slate-400" />
                            </div>
                            <h4 className="font-black text-slate-700 text-base mb-1">Sin Currículum en PDF</h4>
                            <p className="text-xs font-bold text-slate-400 max-w-xs leading-normal">
                                El estudiante no adjuntó un archivo PDF de currículum en el momento de realizar la postulación.
                            </p>
                        </div>
                    )}
                </div>
                )}
            </main>
        </div>
    );
}
