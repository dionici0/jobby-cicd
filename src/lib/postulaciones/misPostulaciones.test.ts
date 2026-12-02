import { describe, expect, it, vi, afterEach } from "vitest";
import { AutorMensaje, EstadoCuenta, EstatusEmpresa, EstatusPostulacion, type Prisma } from "@prisma/client";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/utils/hash", () => ({ encodeId: (id: number) => `hash-${id}` }));

import { aTarjetaPostulacion, conteosDePestanas, filtroPestanaPostulaciones, type PostulacionLeidaTarjeta } from "./misPostulaciones";
import { AVISO_EMPRESA_EN_CORRECCIONES, AVISO_EMPRESA_SUSPENDIDA } from "@/lib/empresas/permisosEmpresa";
import { ETIQUETA_AVISO_JOBY, ETIQUETA_MENSAJE_EMPRESA, mensajeParaTarjeta } from "./mensajeTarjeta";

// Los interruptores que apaga una prueba no deben quedar apagados para las siguientes
afterEach(() => {
    vi.unstubAllEnvs();
});

const HOY = new Date("2026-11-12T12:00:00.000Z");
const hace = (dias: number) => new Date(HOY.getTime() - dias * 24 * 60 * 60 * 1000);

type Fila = { estudianteId: number; estatus: EstatusPostulacion; canceladaAt: Date | null; resueltaAt: Date | null; createdAt: Date };

/** Aplica en memoria lo que usa el filtro (igualdad, in, notIn, gte y null), para probar su sentido. */
function cumple(fila: Fila, where: Prisma.PostulacionWhereInput): boolean {
    return Object.entries(where).every(([campo, condicion]) => {
        if (campo === "OR") return (condicion as Prisma.PostulacionWhereInput[]).some((rama) => cumple(fila, rama));
        const valor = fila[campo as keyof Fila];
        if (condicion === null) return valor === null;
        if (typeof condicion !== "object" || condicion instanceof Date) return valor === condicion;
        const c = condicion as { in?: unknown[]; notIn?: unknown[]; gte?: Date };
        if (c.in) return c.in.includes(valor);
        if (c.notIn) return !c.notIn.includes(valor);
        if (c.gte) return valor instanceof Date && valor.getTime() >= c.gte.getTime();
        throw new Error(`Condición sin probar: ${campo}`);
    });
}

const fila = (estatus: EstatusPostulacion, fechas: Partial<Fila> = {}): Fila => ({
    estudianteId: 42, estatus, canceladaAt: null, resueltaAt: null, createdAt: hace(40), ...fechas,
});

describe("pestañas de «Mis postulaciones» (RN-POS-14, DEC-041)", () => {
    const todas = filtroPestanaPostulaciones(42, "TODAS", HOY);

    it("RN-POS-14 «Todas» muestra las que siguen en proceso o seleccionadas, sin importar su fecha", () => {
        for (const estatus of [EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION, EstatusPostulacion.ACEPTADA]) {
            expect(cumple(fila(estatus, { resueltaAt: hace(90) }), todas)).toBe(true);
        }
    });

    it("RN-POS-14 «Todas» deja fuera las No seleccionadas y Canceladas con más de 30 días de terminadas", () => {
        expect(cumple(fila(EstatusPostulacion.RECHAZADA, { resueltaAt: hace(31) }), todas)).toBe(false);
        expect(cumple(fila(EstatusPostulacion.CANCELADA, { canceladaAt: hace(31), resueltaAt: hace(2) }), todas)).toBe(false);
        // Sin fechas de término cuenta la de envío
        expect(cumple(fila(EstatusPostulacion.RECHAZADA), todas)).toBe(false);
    });

    it("RN-POS-14 las terminadas hace 30 días o menos siguen en «Todas»", () => {
        expect(cumple(fila(EstatusPostulacion.RECHAZADA, { resueltaAt: hace(30) }), todas)).toBe(true);
        expect(cumple(fila(EstatusPostulacion.CANCELADA, { canceladaAt: hace(10) }), todas)).toBe(true);
        expect(cumple(fila(EstatusPostulacion.RECHAZADA, { createdAt: hace(5) }), todas)).toBe(true);
    });

    it("RN-POS-14 cada pestaña muestra todas las suyas, también las de hace más de 30 días, y solo del estudiante", () => {
        expect(cumple(fila(EstatusPostulacion.RECHAZADA, { resueltaAt: hace(200) }), filtroPestanaPostulaciones(42, "RECHAZADA", HOY))).toBe(true);
        expect(cumple(fila(EstatusPostulacion.CANCELADA, { canceladaAt: hace(200) }), filtroPestanaPostulaciones(42, "CANCELADA", HOY))).toBe(true);
        expect(cumple(fila(EstatusPostulacion.ACEPTADA), filtroPestanaPostulaciones(42, "RECHAZADA", HOY))).toBe(false);
        expect(cumple({ ...fila(EstatusPostulacion.ENVIADA), estudianteId: 7 }, todas)).toBe(false);
        expect(filtroPestanaPostulaciones(42, "EN_PROCESO", HOY)).toEqual({
            estudianteId: 42, estatus: { in: [EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION] },
        });
    });
});

describe("mensaje de la tarjeta (HZ-67)", () => {
    it("HZ-67 lo que escribió la empresa es «Mensaje de la empresa»; lo de Joby, «Aviso de Joby»", () => {
        expect(mensajeParaTarjeta({ mensajePublico: "Hola", autorMensaje: AutorMensaje.EMPRESA }))
            .toEqual({ texto: "Hola", etiqueta: ETIQUETA_MENSAJE_EMPRESA, deJoby: false });
        expect(mensajeParaTarjeta({ mensajePublico: "La empresa está revisando tu postulación", autorMensaje: AutorMensaje.JOBY }))
            .toEqual({ texto: "La empresa está revisando tu postulación", etiqueta: ETIQUETA_AVISO_JOBY, deJoby: true });
        expect(ETIQUETA_AVISO_JOBY).toBe("Aviso de Joby");
    });

    it("HZ-67 lo que hizo el propio estudiante, un evento sin autor o sin texto no se muestran", () => {
        expect(mensajeParaTarjeta({ mensajePublico: "Postulación actualizada por el estudiante durante el período de gracia.", autorMensaje: AutorMensaje.ESTUDIANTE })).toBeNull();
        expect(mensajeParaTarjeta({ mensajePublico: "Texto viejo", autorMensaje: null })).toBeNull();
        expect(mensajeParaTarjeta({ mensajePublico: null, autorMensaje: AutorMensaje.EMPRESA })).toBeNull();
        expect(mensajeParaTarjeta(undefined)).toBeNull();
    });
});

describe("lo que recibe cada tarjeta (RN-POS-12, RN-POS-05)", () => {
    function leida(extra: Partial<PostulacionLeidaTarjeta> = {}): PostulacionLeidaTarjeta {
        return {
            id: 10, estatus: EstatusPostulacion.EN_REVISION, createdAt: HOY, editableHasta: HOY, motivoResolucion: null, vacanteId: 3,
            cvArchivoId: 55, perfil_snapshot: { bio: "Mi bio", habilidades: ["React"], idiomas: ["Inglés"] },
            vacante: {
                id: 3, empresaId: 4, titulo: "Practicas", estatus: "ABIERTA", descripcion: "d", tipo_contrato: "ESTADIA",
                modalidad: "PRESENCIAL", horario: null, estado: null, municipio: null, sueldo_min: null, sueldo_max: null,
                habilidades_req: [], idiomas_req: [], createdAt: HOY,
                empresa: { id: 4, nombre_comercial: "Acme", logo_url: "/logo.png", estatus_verificacion: EstatusEmpresa.APROBADA, usuario: { estadoCuenta: EstadoCuenta.ACTIVA } },
            },
            solicitudesContacto: [], eventos: [{ mensajePublico: "Te contactamos", autorMensaje: AutorMensaje.EMPRESA }],
            ...extra,
        } as PostulacionLeidaTarjeta;
    }

    it("RN-GEN-01 la invitación de chat se anuncia solo con el chat encendido", () => {
        const conInvitacion = leida({ solicitudesContacto: [{ id: 1 }] } as Partial<PostulacionLeidaTarjeta>);
        vi.stubEnv("INTERRUPTOR_CHAT", "true");
        expect(aTarjetaPostulacion(conInvitacion).tieneInvitacionChat).toBe(true);
        vi.stubEnv("INTERRUPTOR_CHAT", "");
        expect(aTarjetaPostulacion(conInvitacion).tieneInvitacionChat).toBe(false);
        vi.unstubAllEnvs();
    });

    it("RN-POS-12 RN-POS-05 sin la copia completa, el id del archivo ni datos de verificación de la empresa", () => {
        const tarjeta = aTarjetaPostulacion(leida());
        expect(tarjeta).not.toHaveProperty("perfil_snapshot");
        expect(tarjeta).not.toHaveProperty("cvArchivoId");
        expect(tarjeta).not.toHaveProperty("eventos");
        // La causa del cierre no viaja; solo si se canceló con la cuenta (RN-POS-03)
        expect(tarjeta).not.toHaveProperty("motivoResolucion");
        expect(tarjeta.canceladaConLaCuenta).toBe(false);
        expect(aTarjetaPostulacion(leida({ estatus: EstatusPostulacion.CANCELADA, motivoResolucion: "BAJA_ESTUDIANTE" })).canceladaConLaCuenta).toBe(true);
        expect(tarjeta.vacante.empresa).toEqual({ id: 4, nombre_comercial: "Acme", logo_url: "/logo.png", disponible: true });
        expect(tarjeta.envio).toEqual({ bio: "Mi bio", habilidades: ["React"], idiomas: ["Inglés"], urlCV: "/api/cv/postulacion/hash-10" });
        expect(tarjeta.mensaje?.etiqueta).toBe(ETIQUETA_MENSAJE_EMPRESA);
    });

    it("RN-EMP-17 la tarjeta trae el aviso neutro según el estado de la empresa, nunca el motivo del admin (DEC-064)", () => {
        const conEmpresa = (estatus_verificacion: EstatusEmpresa, estatus: EstatusPostulacion = EstatusPostulacion.EN_REVISION, estadoCuenta: EstadoCuenta = EstadoCuenta.ACTIVA) => {
            const base = leida();
            return aTarjetaPostulacion(leida({ estatus, vacante: { ...base.vacante, empresa: { ...base.vacante.empresa, estatus_verificacion, usuario: { estadoCuenta } } } }));
        };
        expect(conEmpresa(EstatusEmpresa.APROBADA).avisoEmpresa).toBeNull();
        expect(conEmpresa(EstatusEmpresa.REQUIERE_CAMBIOS).avisoEmpresa).toBe(AVISO_EMPRESA_EN_CORRECCIONES);
        expect(conEmpresa(EstatusEmpresa.PENDIENTE).avisoEmpresa).toBe(AVISO_EMPRESA_EN_CORRECCIONES);
        expect(conEmpresa(EstatusEmpresa.SUSPENDIDA).avisoEmpresa).toBe(AVISO_EMPRESA_SUSPENDIDA);
        // Con respuesta, o con la empresa desactivada, no hay aviso
        expect(conEmpresa(EstatusEmpresa.SUSPENDIDA, EstatusPostulacion.RECHAZADA).avisoEmpresa).toBeNull();
        expect(conEmpresa(EstatusEmpresa.SUSPENDIDA, EstatusPostulacion.EN_REVISION, EstadoCuenta.DESACTIVADA).avisoEmpresa).toBeNull();
        // La tarjeta no recibe el estado de la empresa ni el motivo
        expect(conEmpresa(EstatusEmpresa.SUSPENDIDA).vacante.empresa).not.toHaveProperty("estatus_verificacion");
    });

    it("RN-POS-05 sin CV no hay dirección; sin copia válida, el envío queda vacío", () => {
        const tarjeta = aTarjetaPostulacion(leida({ cvArchivoId: null, perfil_snapshot: { bio: {} } }));
        expect(tarjeta.envio).toEqual({ bio: null, habilidades: [], idiomas: [], urlCV: null });
    });
});

describe("conteosDePestanas (RN-POS-14, DEC-095: la web y la app cuentan igual)", () => {
    it("RN-POS-14 «En proceso» suma Enviada, Vista y En revisión; «Todas» es lo que muestra y el total, todas", () => {
        const porEstatus = [
            { estatus: EstatusPostulacion.ENVIADA, _count: { _all: 2 } },
            { estatus: EstatusPostulacion.VISTA, _count: { _all: 1 } },
            { estatus: EstatusPostulacion.EN_REVISION, _count: { _all: 1 } },
            { estatus: EstatusPostulacion.ACEPTADA, _count: { _all: 1 } },
            { estatus: EstatusPostulacion.RECHAZADA, _count: { _all: 3 } },
        ];
        expect(conteosDePestanas(porEstatus, 6)).toEqual({
            conteos: { TODAS: 6, EN_PROCESO: 4, ACEPTADA: 1, RECHAZADA: 3, CANCELADA: 0 },
            total: 8,
        });
    });

    it("sin postulaciones, todo en cero", () => {
        expect(conteosDePestanas([], 0)).toEqual({ conteos: { TODAS: 0, EN_PROCESO: 0, ACEPTADA: 0, RECHAZADA: 0, CANCELADA: 0 }, total: 0 });
    });
});
