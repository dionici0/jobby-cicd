import { describe, expect, it } from "vitest";
import type { Prisma } from "@prisma/client";
import {
    construirSnapshotPerfil,
    construirSnapshotVacante,
    leerSnapshotPerfil,
    leerSnapshotVacante,
    resumenCandidato,
    type EstudianteParaSnapshot,
    type VacanteParaSnapshot,
} from "./snapshot";

const FECHA = new Date("2026-09-01T12:00:00.000Z");

function estudianteFixture(): EstudianteParaSnapshot {
    return {
        id: 3, usuarioId: 7, universidadId: 1, carreraId: 2,
        nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null,
        matricula: "20260003", foto_perfil_url: null, estado: null, municipio: "", telefono: "983 123 4567",
        tipos_contrato: [], reubicacion: "NO_DISPONIBLE", bio: "",
        estatus_academico: "ACTIVO", periodo_academico: null,
        habilidades: [], idiomas: [], enlaces: null, cvArchivoId: null,
        perfil_completado_at: null, perfil_publico: false,
        compartir_experiencia: false, compartir_proyectos: false,
        compartir_habilidades: false, compartir_idiomas: false, compartir_educacion: false, compartir_cv: false,
        cambio_carrera_usado: false, nombre_modificado_at: null,
        createdAt: FECHA, updatedAt: FECHA,
        universidad: { id: 1, nombre: "Universidad historica", siglas: "UH", tipo_periodo: "CUATRIMESTRE" },
        carrera: { id: 2, nombre: "Software" },
        experiencias: [], experienciasAcreditadas: [], proyectos: [], educacion_extra: [],
    };
}

function vacanteFixture(): VacanteParaSnapshot {
    return {
        id: 5, empresaId: 4, titulo: "", descripcion: "",
        tipo_contrato: "ESTADIA", modalidad: "REMOTO",
        estado: null, municipio: "", horario: null,
        habilidades_req: [], idiomas_req: [], sueldo_min: 0, sueldo_max: null,
        estatus: "ABIERTA", fecha_limite: null, cerrada_en: null,
        numPosiciones: 1, procesoConcluidoAt: null, causaConclusion: null,
        createdAt: FECHA, updatedAt: FECHA,
        empresa: {
            id: 4, usuarioId: 9, nombre_comercial: "", descripcion: null,
            logo_url: "", banner_url: null, sitio_web: null, enlaces: null,
            razon_social: null, rfc: null, estado: null, municipio: null,
            nombre: "Reclutadora", apellidoPaterno: "Perez", apellidoMaterno: null,
            cargo_contacto: "RRHH", telefono_contacto: null,
            contactoAutorizado: true, contactoAutorizadoAt: FECHA,
            fotos_empresa: [], estatus_verificacion: "APROBADA", motivo_rechazo: null, primeraAprobacionAt: null, estatusAntesDeSuspension: null, suspendidaAt: null, solicitudEnviadaAt: null, resumenPostulacionesHasta: null,
            createdAt: FECHA, updatedAt: FECHA,
        },
    };
}

describe("snapshots persistidos", () => {
    it("RN-POS-15 la copia del perfil no guarda el teléfono (la empresa lo lee de la cuenta solo al seleccionar)", () => {
        expect(JSON.stringify(construirSnapshotPerfil(estudianteFixture()))).not.toContain("983 123 4567");
    });

    it("mantiene null, cadenas y listas vacias sin inventar datos", () => {
        const snapshot = construirSnapshotPerfil(estudianteFixture());
        const persistible: Prisma.InputJsonValue = snapshot;
        const persistido: unknown = JSON.parse(JSON.stringify(persistible));

        expect(leerSnapshotPerfil(persistido)).toEqual(snapshot);
        expect(snapshot).toMatchObject({
            bio: "", habilidades: [], idiomas: [], experiencias: [], proyectos: [], educacion_extra: [], enlaces: null,
            identidad: { apellidoMaterno: null, foto_perfil_url: null, estado: null, municipio: "", tipos_contrato: [] },
            seccionesCompartidas: {
                compartir_experiencia: false, compartir_proyectos: false,
                compartir_habilidades: false, compartir_idiomas: false, compartir_educacion: false,
            },
        });
    });

    it.each([null, "", [], { linkedin: "", otros: [null, ""] }])("conserva enlaces JSON: %j", (enlaces) => {
        const estudiante = estudianteFixture();
        estudiante.enlaces = enlaces;
        const snapshot = construirSnapshotPerfil(estudiante);
        expect(snapshot.enlaces).toEqual(enlaces);
        expect(leerSnapshotPerfil(snapshot)).toEqual(snapshot);
    });

    it("convierte las fechas Prisma a ISO antes de persistir", () => {
        const estudiante = estudianteFixture();
        estudiante.experiencias = [{
            id: 1, estudianteId: 3, puesto: "Desarrolladora", empresa: "Empresa historica",
            logros: [], fechaInicio: FECHA, fechaFin: null,
        }];
        estudiante.proyectos = [{
            id: 2, estudianteId: 3, nombre: "Proyecto historico", puntos_clave: [],
            url_enlace: "", fechaInicio: FECHA, fechaFin: FECHA,
        }];
        estudiante.educacion_extra = [{ id: 3, estudianteId: 3, titulo: "Curso", institucion: "UT", año: null }];

        const snapshot = construirSnapshotPerfil(estudiante);
        expect(snapshot.experiencias[0].fechaInicio).toBe(FECHA.toISOString());
        expect(snapshot.experiencias[0].fechaFin).toBeNull();
        expect(snapshot.proyectos[0].fechaInicio).toBe(FECHA.toISOString());
        expect(snapshot.proyectos[0].fechaFin).toBe(FECHA.toISOString());
        expect(snapshot.fechaCaptura).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        expect(leerSnapshotPerfil(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot);
        expect(snapshot.proyectos[0]).not.toHaveProperty("descripcion");
    });

    it("normaliza el modelo activo sin copiar evidencia privada y persiste sus fechas como strings", () => {
        const estudiante = estudianteFixture();
        estudiante.experienciasAcreditadas = [{
            id: 1, estudianteId: 3, perfilId: 2, empresaId: null, empresaNombreExterno: "Empresa historica",
            tipo: "ESTADIA_PRACTICAS", puestoFuncion: "Desarrolladora", fechaInicio: FECHA, fechaFin: FECHA,
            esActual: false, actividades: "Primera actividad\n\nSegunda actividad", habilidades: [],
            aportacionLogro: "Logro historico", version: 1, estatusConfirmacion: "DECLARADA",
            compartidaEnMuro: false, archivoEvidenciaUrl: "/evidencia-privada.pdf", evidenciaPrivada: true,
            postulacionId: null, competenciasAcreditadas: [], ratingEmpresa: null, comentarioEmpresa: null,
            recordatorioEnviadoAt: null, contadorRecordatorios: 0, acreditadaAt: null,
            createdAt: FECHA, updatedAt: FECHA,
        }];
        estudiante.experiencias = [{
            id: 9, estudianteId: 3, puesto: "Legacy", empresa: "Legacy", logros: [], fechaInicio: FECHA, fechaFin: null,
        }];

        const snapshot = construirSnapshotPerfil(estudiante);
        expect(snapshot.experiencias).toEqual([{
            id: 1, puesto: "Desarrolladora", empresa: "Empresa historica",
            logros: ["Logro historico", "Primera actividad", "Segunda actividad"],
            fechaInicio: FECHA.toISOString(), fechaFin: FECHA.toISOString(),
        }]);
        expect(JSON.stringify(snapshot)).not.toContain("evidencia-privada");
        expect(leerSnapshotPerfil(snapshot)).toEqual(snapshot);
    });

    it("no cambia un snapshot vacio cuando el perfil vivo recibe informacion", () => {
        const estudiante = estudianteFixture();
        const persistido: unknown = JSON.parse(JSON.stringify(construirSnapshotPerfil(estudiante)));
        estudiante.bio = "Bio actual";
        estudiante.habilidades.push("Habilidad actual");
        estudiante.idiomas.push("Idioma actual");
        estudiante.proyectos.push({
            id: 1, estudianteId: 3, nombre: "Proyecto actual", puntos_clave: [],
            url_enlace: null, fechaInicio: FECHA, fechaFin: null,
        });

        expect(leerSnapshotPerfil(persistido)).toMatchObject({ bio: "", habilidades: [], idiomas: [], proyectos: [] });
    });

    it("desvincula los arrays y enlaces del objeto de origen", () => {
        const estudiante = estudianteFixture();
        estudiante.enlaces = { linkedin: "historico" };
        estudiante.experiencias = [{
            id: 1, estudianteId: 3, puesto: "Puesto", empresa: "Empresa", logros: ["Historico"],
            fechaInicio: FECHA, fechaFin: null,
        }];
        const snapshot = construirSnapshotPerfil(estudiante);
        estudiante.habilidades.push("Nueva");
        estudiante.experiencias[0].logros.push("Nuevo");
        estudiante.enlaces.linkedin = "actual";

        expect(snapshot.habilidades).toEqual([]);
        expect(snapshot.experiencias[0].logros).toEqual(["Historico"]);
        expect(snapshot.enlaces).toEqual({ linkedin: "historico" });
    });

    it.each([null, "", "Bio historica"])("lee el V1 real sin version ni campos inventados con bio=%j", (bio) => {
        const historico = { bio, habilidades: [], idiomas: [] };
        expect(leerSnapshotPerfil(historico)).toEqual(historico);
        expect(leerSnapshotPerfil(historico)).not.toHaveProperty("identidad");
        expect(leerSnapshotPerfil(historico)).not.toHaveProperty("experiencias");
    });

    it.each([
        null, {}, [], "perfil", { bio: null, habilidades: [] },
        { bio: null, habilidades: [2], idiomas: [] },
        { version: 1, bio: null, habilidades: [], idiomas: [] },
        { version: 3, bio: null, habilidades: [], idiomas: [] },
        { version: 2, bio: null, habilidades: [], idiomas: [] },
    ])("declara indisponible un contrato invalido o desconocido: %j", (valor) => {
        expect(leerSnapshotPerfil(valor)).toBeNull();
    });

    it("no acepta Date ni campos faltantes en un V2 persistido", () => {
        const snapshot = construirSnapshotPerfil(estudianteFixture());
        expect(leerSnapshotPerfil({ ...snapshot, fechaCaptura: FECHA })).toBeNull();
        expect(leerSnapshotPerfil({ ...snapshot, fechaCaptura: "no-es-fecha" })).toBeNull();
        expect(leerSnapshotPerfil({ ...snapshot, idiomas: undefined })).toBeNull();
        expect(leerSnapshotPerfil({ ...snapshot, enlaces: { fecha: FECHA } })).toBeNull();
        expect(leerSnapshotPerfil({
            ...snapshot,
            experiencias: [{ id: 1, puesto: "Puesto", empresa: "Empresa", logros: [], fechaInicio: FECHA, fechaFin: null }],
        })).toBeNull();
    });

    it("lee condiciones de vacante sin reemplazar vacios, null o sueldo cero", () => {
        const snapshot = construirSnapshotVacante(vacanteFixture());
        const persistible: Prisma.InputJsonValue = snapshot;
        expect(leerSnapshotVacante(JSON.parse(JSON.stringify(persistible)))).toEqual(snapshot);
        expect(snapshot).toMatchObject({ titulo: "", empresaNombre: "", empresaLogo: "", municipio: "", estado: null, sueldo_min: 0, sueldo_max: null });
        expect(leerSnapshotVacante({ ...snapshot, sueldo_min: "0" })).toBeNull();
        expect(leerSnapshotVacante(null)).toBeNull();
    });
});

describe("resumen de la copia para la lista de candidatos (RN-POS-05)", () => {
    it("RN-POS-05 de una copia V2 solo toma el nombre, la biografía y las habilidades", () => {
        const snapshot = construirSnapshotPerfil({ ...estudianteFixture(), bio: "Bio", habilidades: ["React"], idiomas: ["Inglés"] });
        expect(resumenCandidato(snapshot)).toEqual({ nombre: "Ana Perez", bio: "Bio", habilidades: ["React"] });
    });

    it("RN-POS-05 una copia V1 no trae nombre; una inválida o vacía queda sin datos", () => {
        expect(resumenCandidato({ bio: "Bio V1", habilidades: ["SQL"], idiomas: [] })).toEqual({ nombre: null, bio: "Bio V1", habilidades: ["SQL"] });
        expect(resumenCandidato({ bio: {}, habilidades: [42] })).toEqual({ nombre: null, bio: null, habilidades: [] });
        expect(resumenCandidato(null)).toEqual({ nombre: null, bio: null, habilidades: [] });
    });
});
