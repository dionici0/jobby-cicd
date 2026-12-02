import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusEmpresa, EstatusVacante, RolUsuario } from "@prisma/client";
import type { ComponentProps } from "react";
import type { Empresa, EstadoCuenta, User, Vacante } from "@prisma/client";

const mocks = vi.hoisted(() => ({ session: vi.fn(), usuario: vi.fn(), vacante: vi.fn(), decode: vi.fn(), tabla: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.usuario }, vacante: { findUnique: mocks.vacante } } }));
vi.mock("@/lib/utils/hash", () => ({ decodeId: mocks.decode }));
vi.mock("next/navigation", () => ({
    redirect: (ruta: string): never => { throw new Error(`REDIRECT:${ruta}`); },
    notFound: (): never => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/components/empresa/TablaCandidatosClient", () => ({ default: mocks.tabla }));

import CandidatosVacantePage from "./page";
import { resumenCandidato } from "@/lib/postulaciones/snapshot";

type PropsTabla = ComponentProps<typeof import("@/components/empresa/TablaCandidatosClient").default>;
type Cuenta = Pick<User, "id" | "correo" | "rol" | "estadoCuenta" | "deletedAt" | "verifiedAt"> & {
    empresa: Pick<Empresa, "id" | "usuarioId" | "estatus_verificacion" | "primeraAprobacionAt"> | null;
    estudiante: null;
    admin: null;
};
type Candidato = PropsTabla["candidatos"][number];
type PostulacionLeida = Omit<Candidato, "disponible" | "dadoDeBaja" | "canceladaPorBaja" | "estudiante" | "resumen"> & {
    perfil_snapshot: unknown;
    editableHasta: Date;
    canceladaAt?: Date | null;
    motivoResolucion?: string | null;
    estudiante: (NonNullable<Candidato["estudiante"]> & { usuario: { estadoCuenta: EstadoCuenta } }) | null;
};
let cuenta: Cuenta;
let vacante: Pick<Vacante, "id" | "empresaId" | "titulo" | "estatus" | "procesoConcluidoAt" | "createdAt"> & {
    empresa: { usuarioId: number };
    postulaciones: PostulacionLeida[];
};

/** Lo que la tabla recibe de una postulación de un estudiante que se muestra. */
function comoCandidato(leida: PostulacionLeida, canceladaPorBaja = false) {
    const { estudiante, perfil_snapshot, ...resto } = leida;
    if (!estudiante) throw new Error("Fixture sin estudiante");
    const postulacion = { ...resto };
    delete postulacion.motivoResolucion;
    const { id, nombre, apellidoPaterno, matricula } = estudiante;
    return {
        ...postulacion, disponible: true, dadoDeBaja: false, canceladaPorBaja, resumen: resumenCandidato(perfil_snapshot),
        estudiante: { id, nombre, apellidoPaterno, matricula },
    };
}

async function htmlPagina() {
    return renderToStaticMarkup(await CandidatosVacantePage({ params: Promise.resolve({ vacanteHashId: "hash-5" }) }));
}

beforeEach(() => {
    vi.resetAllMocks();
    cuenta = {
        id: 7, correo: "empresa@example.test", rol: RolUsuario.EMPRESA, estadoCuenta: "ACTIVA" as const, deletedAt: null, verifiedAt: new Date(),
        empresa: { id: 4, usuarioId: 7, estatus_verificacion: EstatusEmpresa.APROBADA, primeraAprobacionAt: new Date("2026-01-01T12:00:00Z") }, estudiante: null, admin: null,
    };
    vacante = {
        id: 5, empresaId: 4, titulo: "Desarrollo", estatus: EstatusVacante.ABIERTA, procesoConcluidoAt: null,
        createdAt: new Date("2026-01-01T12:00:00Z"), empresa: { usuarioId: 7 },
        postulaciones: [{
            id: 10, estatus: "ENVIADA", version: 7, createdAt: new Date("2026-01-01T12:00:00Z"),
            editableHasta: new Date("2026-01-01T12:05:00Z"), primeraVistaAt: null,
            perfil_snapshot: null,
            estudiante: { id: 3, nombre: "Ana", apellidoPaterno: "Perez", matricula: "123", usuario: { estadoCuenta: "ACTIVA" } },
        }],
    };
    mocks.session.mockResolvedValue({ userId: 7 });
    mocks.usuario.mockImplementation(async () => cuenta);
    mocks.vacante.mockImplementation(async () => vacante);
    mocks.decode.mockReturnValue(5);
    mocks.tabla.mockReturnValue(null);
});

describe("CandidatosVacantePage", () => {
    it("rechaza hash invalido antes de autenticar", async () => {
        mocks.decode.mockReturnValue(null);
        await expect(htmlPagina()).rejects.toThrow("NOT_FOUND");
        expect(mocks.session).not.toHaveBeenCalled();
        expect(mocks.vacante).not.toHaveBeenCalled();
    });

    it.each(["sin sesion", "inactiva", "eliminada", "sin verificar", "otro rol"])("rechaza cuenta %s antes de leer candidatos", async (caso) => {
        if (caso === "sin sesion") mocks.session.mockResolvedValue(null);
        if (caso === "inactiva") cuenta.estadoCuenta = "DESACTIVADA";
        if (caso === "eliminada") { cuenta.deletedAt = new Date(); cuenta.estadoCuenta = "BAJA_SOLICITADA"; }
        if (caso === "sin verificar") { cuenta.verifiedAt = null; cuenta.estadoCuenta = "PENDIENTE"; }
        if (caso === "otro rol") cuenta.rol = RolUsuario.ESTUDIANTE;
        await expect(htmlPagina()).rejects.toThrow("REDIRECT:/login");
        expect(mocks.vacante).not.toHaveBeenCalled();
    });

    it("exige entidad empresarial propia antes de leer", async () => {
        if (!cuenta.empresa) throw new Error("Fixture sin empresa");
        cuenta.empresa.usuarioId = 99;
        await expect(htmlPagina()).rejects.toThrow("NOT_FOUND");
        expect(mocks.vacante).not.toHaveBeenCalled();
    });

    it.each(["empresa", "usuario"])("comprueba propiedad independiente de %s", async (campo) => {
        if (campo === "empresa") vacante.empresaId = 99;
        else vacante.empresa.usuarioId = 99;
        await expect(htmlPagina()).rejects.toThrow("NOT_FOUND");
        expect(mocks.tabla).not.toHaveBeenCalled();
    });

    it.each([EstatusVacante.ABIERTA, EstatusVacante.PAUSADA, EstatusVacante.VENCIDA, EstatusVacante.CERRADA])("permite decidir con recepcion %s sin conclusion", async (estatus) => {
        vacante.estatus = estatus;
        expect(await htmlPagina()).toContain("Desarrollo");
        expect(mocks.tabla.mock.calls[0][0]).toMatchObject({ puedeDecidir: true, candidatos: vacante.postulaciones.map((p) => comoCandidato(p)) });
        expect(mocks.usuario.mock.calls[0][0].select).not.toHaveProperty("password_hash");
    });

    it("RN-POS-06 en revisión tras reenviar sus correcciones ve a sus candidatos sin decidir (DEC-029)", async () => {
        if (!cuenta.empresa) throw new Error("Fixture sin empresa");
        cuenta.empresa.estatus_verificacion = EstatusEmpresa.PENDIENTE;
        const html = await htmlPagina();
        expect(html).toContain("Desarrollo");
        expect(html).toContain("Mientras la escuela revisa tu solicitud solo puedes consultar a tus candidatos.");
        expect(mocks.tabla.mock.calls[0][0]).toMatchObject({ puedeDecidir: false, puedeSeleccionar: false });
    });

    it("RN-POS-06 en correcciones decide sin seleccionar (DEC-019)", async () => {
        if (!cuenta.empresa) throw new Error("Fixture sin empresa");
        cuenta.empresa.estatus_verificacion = EstatusEmpresa.REQUIERE_CAMBIOS;
        await htmlPagina();
        expect(mocks.tabla.mock.calls[0][0]).toMatchObject({ puedeDecidir: true, puedeSeleccionar: false });
    });

    it.each([
        { estatus: EstatusEmpresa.SUSPENDIDA, texto: "Tu cuenta está suspendida" },
        { estatus: EstatusEmpresa.RECHAZADA, texto: "Solo las empresas verificadas" },
    ])("RN-EMP-07 una empresa $estatus no lee ni ve a sus candidatos (DEC-026)", async ({ estatus, texto }) => {
        if (!cuenta.empresa) throw new Error("Fixture sin empresa");
        cuenta.empresa.estatus_verificacion = estatus;
        if (estatus === EstatusEmpresa.RECHAZADA) cuenta.empresa.primeraAprobacionAt = null;
        const html = await htmlPagina();
        expect(html).toContain("No puedes ver a tus candidatos");
        expect(html).toContain(texto);
        expect(html).not.toContain("Desarrollo");
        expect(mocks.vacante).not.toHaveBeenCalled();
        expect(mocks.tabla).not.toHaveBeenCalled();
    });

    it("deriva permiso de conclusion y aprobacion frescas en cada lectura", async () => {
        await htmlPagina();
        expect(mocks.tabla.mock.calls[0][0]).toMatchObject({ puedeDecidir: true, puedeSeleccionar: true });
        vacante.procesoConcluidoAt = new Date();
        await htmlPagina();
        expect(mocks.tabla.mock.calls[1][0].puedeDecidir).toBe(false);
    });

    it("preserva filtro de gracia y canceladas", async () => {
        const candidato = vacante.postulaciones[0];
        vacante.postulaciones.push({ ...candidato, id: 11, estatus: "CANCELADA" });
        vacante.postulaciones.push({ ...candidato, id: 12, editableHasta: new Date(Date.now() + 60000) });
        await htmlPagina();
        expect(mocks.tabla.mock.calls[0][0].candidatos).toEqual([comoCandidato(candidato)]);
    });

    it("RN-POS-05 (HZ-58) la tabla no recibe el CV ni la copia completa: solo el nombre, la biografía y las habilidades", async () => {
        vacante.postulaciones[0].perfil_snapshot = { bio: "Bio historica", habilidades: ["React"], idiomas: ["Inglés"] };
        await htmlPagina();
        const select = mocks.vacante.mock.calls[0][0].select.postulaciones.select;
        expect(Object.keys(select)).not.toContain("cvArchivoId");
        expect(Object.keys(select)).not.toContain("cvArchivo");
        const [enviado] = mocks.tabla.mock.calls[0][0].candidatos;
        expect(enviado).not.toHaveProperty("perfil_snapshot");
        expect(enviado.resumen).toEqual({ nombre: null, bio: "Bio historica", habilidades: ["React"] });
        expect(JSON.stringify(enviado)).not.toContain("Inglés");
    });

    it("RN-GEN-05 lee el estado de la cuenta de cada candidato", async () => {
        await htmlPagina();
        const select = mocks.vacante.mock.calls[0][0].select.postulaciones.select;
        expect(select.estudiante.select).toMatchObject({ usuario: { select: { estadoCuenta: true } } });
    });

    it.each(["DESACTIVADA", "BAJA_SOLICITADA"] as const)("RN-GEN-05 entrega sin nombre, matrícula, expediente ni CV al estudiante %s", async (estadoCuenta) => {
        const candidato = vacante.postulaciones[0];
        if (!candidato.estudiante) throw new Error("Fixture sin estudiante");
        vacante.postulaciones = [
            { ...candidato, estatus: "ACEPTADA", perfil_snapshot: { bio: "Bio" }, estudiante: { ...candidato.estudiante, usuario: { estadoCuenta } } },
            { ...candidato, id: 11 },
        ];
        await htmlPagina();
        const [oculto, visible] = mocks.tabla.mock.calls[0][0].candidatos;
        expect(oculto).toEqual({
            id: 10, estatus: "ACEPTADA", version: 7, createdAt: candidato.createdAt, editableHasta: candidato.editableHasta,
            primeraVistaAt: null, disponible: false, dadoDeBaja: false, canceladaPorBaja: false,
            resumen: null, estudiante: null,
        });
        expect(visible).toEqual(comoCandidato({ ...candidato, id: 11 }));
    });

    it("RN-CTA-12 la empresa sigue viendo, como cancelada por la baja, la postulación que ya había recibido", async () => {
        const candidato = vacante.postulaciones[0];
        if (!candidato.estudiante) throw new Error("Fixture sin estudiante");
        const despuesDeLaGracia = new Date("2026-01-02T12:00:00Z");
        const dentroDeLaGracia = new Date("2026-01-01T12:03:00Z");
        const enBaja = { ...candidato.estudiante, usuario: { estadoCuenta: "BAJA_SOLICITADA" as const } };
        vacante.postulaciones = [
            { ...candidato, id: 20, estatus: "CANCELADA", motivoResolucion: "BAJA_ESTUDIANTE", canceladaAt: despuesDeLaGracia, estudiante: enBaja },
            // Dentro de sus 5 minutos de gracia la empresa nunca la vio (RN-POS-04)
            { ...candidato, id: 21, estatus: "CANCELADA", motivoResolucion: "BAJA_ESTUDIANTE", canceladaAt: dentroDeLaGracia, estudiante: enBaja },
            // La que el propio estudiante canceló sigue oculta
            { ...candidato, id: 22, estatus: "CANCELADA", motivoResolucion: null, canceladaAt: despuesDeLaGracia },
        ];
        await htmlPagina();
        const candidatos = mocks.tabla.mock.calls[0][0].candidatos;
        expect(candidatos.map((c: Candidato) => c.id)).toEqual([20]);
        expect(candidatos[0]).toMatchObject({ estatus: "CANCELADA", canceladaPorBaja: true, disponible: false, estudiante: null, resumen: null });
    });

    it("RN-CTA-12 si la cuenta del estudiante ya se borró, la postulación llega como \"Estudiante dado de baja\", sin datos", async () => {
        const candidato = vacante.postulaciones[0];
        vacante.postulaciones = [{ ...candidato, estatus: "ACEPTADA", perfil_snapshot: null, estudiante: null }];
        await htmlPagina();
        expect(mocks.tabla.mock.calls[0][0].candidatos[0]).toMatchObject({
            id: 10, estatus: "ACEPTADA", disponible: false, dadoDeBaja: true, estudiante: null, resumen: null,
        });
    });
});
