// @vitest-environment node
// La escuela corrige la matrícula contra PostgreSQL de verdad (RN-CTA-20, RN-ADM-07): bitácora, matrícula
// única con correcciones a la vez, y la bitácora sin datos personales cuando se borra la cuenta. Solo corre
// con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local (`joby_test_*`, puerto distinto de 5432)
// con las migraciones aplicadas.
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = vi.hoisted(() => {
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    const vacio = { url: undefined as string | undefined, client: undefined as PrismaClient | undefined };
    if (!elegida) return vacio;
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "5");
    return { ...vacio, url: url.toString() };
});

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn(async () => ({ success: true })) }));

import {
    ACCION_MATRICULA_CORREGIDA, AVISO_CUENTA_EN_BAJA, AVISO_MATRICULA_DE_REGISTRO_PENDIENTE, AVISO_MATRICULA_EN_USO,
    corregirMatricula, historialMatricula,
} from "./matricula";
import { eliminarCuentaNoVerificada } from "@/lib/postulaciones/cascadasCuenta";
import { purgarRegistrosSinVerificar } from "@/lib/tareaDiaria/registrosSinVerificar";
import { borrarCuentasProgramadas } from "@/lib/tareaDiaria/cuentasProgramadas";
import { hoyEnChetumal } from "@/lib/fechasChetumal";

const PREFIJO = "kan35-mat";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;

describe.skipIf(!runtime.url)("corregir la matrícula en PostgreSQL (RN-CTA-20)", () => {
    const db = () => runtime.client!;
    let universidadId = 0;
    let carreraId = 0;
    const ids = {} as Record<string, number>;

    async function limpiar() {
        const estudiantes = await db().estudiante.findMany({ where: { usuario: { correo: { contains: PREFIJO } } }, select: { id: true } });
        await db().bitacoraAdmin.deleteMany({ where: { OR: [
            { admin: { usuario: { correo: { contains: PREFIJO } } } },
            { objetivoTipo: "ESTUDIANTE", objetivoId: { in: [...estudiantes.map((e) => e.id), ids.ana ?? -1, ids.dani ?? -1, ids.eli ?? -1] } },
        ] } });
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEstudiante(nombre: string, matricula: string, pendiente?: { otpExpiresAt: Date; ultimo_reenvio_at?: Date }) {
        const u = await db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ESTUDIANTE",
            ...(pendiente ? { estadoCuenta: "PENDIENTE", verifiedAt: null, otpCode: "123456", ...pendiente } : { estadoCuenta: "ACTIVA", verifiedAt: new Date() }),
            estudiante: { create: {
                universidadId, carreraId, nombre, apellidoPaterno: "Prueba", matricula, tipos_contrato: [], habilidades: [], idiomas: [],
            } },
        }, include: { estudiante: true } });
        return { usuarioId: u.id, estudianteId: u.estudiante!.id };
    }

    beforeAll(async () => {
        await limpiar();
        universidadId = (await db().universidad.create({ data: { nombre: `U ${PREFIJO}`, siglas: PREFIJO, tipo_periodo: "C" } })).id;
        carreraId = (await db().carrera.create({ data: { nombre: `C ${PREFIJO}` } })).id;
        const ana = await crearEstudiante("ana", "3500000001");
        const beto = await crearEstudiante("beto", "3500000002");
        const caro = await crearEstudiante("caro", "3500000003");
        const vencido = new Date(Date.now() - 60 * 60 * 1000);
        const dani = await crearEstudiante("dani", "3500000004", { otpExpiresAt: vencido });
        const eli = await crearEstudiante("eli", "3500000005", {
            otpExpiresAt: new Date(Date.now() - 10 * 86400000), ultimo_reenvio_at: new Date(Date.now() - 10 * 86400000),
        });
        const fer = await crearEstudiante("fer", "3500000006");
        await db().user.update({ where: { id: fer.usuarioId }, data: { estadoCuenta: "BAJA_SOLICITADA", deletedAt: new Date(), scheduledDeletionAt: new Date(Date.now() + 86400000) } });
        const admin = await db().user.create({ data: {
            correo: correo("admin"), password_hash: "solo-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA",
            admin: { create: { nombre: "Rita", apellidoPaterno: "Escolar", esSuperAdmin: false } },
        }, include: { admin: true } });
        Object.assign(ids, {
            ana: ana.estudianteId, anaUsuario: ana.usuarioId, beto: beto.estudianteId, caro: caro.estudianteId,
            dani: dani.estudianteId, daniUsuario: dani.usuarioId, eli: eli.estudianteId, eliUsuario: eli.usuarioId, fer: fer.estudianteId,
            vencido: vencido.getTime(),
            adminUsuario: admin.id, admin: admin.admin!.id,
        });
    });

    afterAll(async () => {
        await limpiar();
        await db().carrera.deleteMany({ where: { nombre: `C ${PREFIJO}` } });
        await db().universidad.deleteMany({ where: { siglas: PREFIJO } });
        await db().$disconnect();
    });

    it("RN-CTA-20 RN-ADM-07 la escuela corrige la matrícula y queda quién, cuándo, por qué y el antes y después", async () => {
        const antes = Date.now();
        await corregirMatricula(ids.adminUsuario, ids.ana, " 3500000009 ", "Error de captura");
        expect((await db().estudiante.findUniqueOrThrow({ where: { id: ids.ana } })).matricula).toBe("3500000009");
        const [registro] = await db().bitacoraAdmin.findMany({ where: { objetivoTipo: "ESTUDIANTE", objetivoId: ids.ana } });
        expect(registro).toMatchObject({
            actorTipo: "ADMIN", adminId: ids.admin, accion: ACCION_MATRICULA_CORREGIDA, motivo: "Error de captura",
            antes: { matricula: "3500000001" }, despues: { matricula: "3500000009" },
        });
        expect(registro.createdAt.getTime()).toBeGreaterThanOrEqual(antes - 1000);
        expect(registro.createdAt.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
        expect(await historialMatricula(ids.ana)).toEqual([expect.objectContaining({
            admin: "Rita Escolar", anterior: "3500000001", nueva: "3500000009", motivo: "Error de captura",
        })]);
        // RN-NOT-03: el estudiante recibe un correo de su cuenta, desde la cola y sin el motivo
        const [aviso] = await db().outboxEvento.findMany({ where: { destinatarioEmail: correo("ana") } });
        expect(aviso).toMatchObject({ tipo: "ESTADO_CUENTA", estado: "PENDIENTE", claveDeduplicacion: `matricula-corregida:${registro.id}` });
        expect(aviso.mensaje).toContain("3500000009");
        expect(aviso.mensaje).not.toContain("Error de captura");
    });

    it.each([
        ["la matrícula de otra cuenta", "3500000002", "Error", AVISO_MATRICULA_EN_USO],
        ["la misma que ya tiene", "3500000009", "Error", "Es la misma matrícula que ya tiene."],
        ["una de menos de 10 números", "35000", "Error", "La matrícula debe tener exactamente 10 números"],
        ["sin motivo", "3500000010", "  ", "Escribe el motivo de la corrección."],
    ])("RN-CTA-20 no la cambia con %s", async (_caso, matricula, motivo, error) => {
        await expect(corregirMatricula(ids.adminUsuario, ids.ana, matricula, motivo)).rejects.toThrow(error);
        expect((await db().estudiante.findUniqueOrThrow({ where: { id: ids.ana } })).matricula).toBe("3500000009");
    });

    it("RN-CTA-20 la matrícula de un registro sin verificar tiene su propio aviso", async () => {
        await expect(corregirMatricula(ids.adminUsuario, ids.ana, "3500000004", "Error")).rejects.toThrow(AVISO_MATRICULA_DE_REGISTRO_PENDIENTE);
    });

    it("RN-CTA-20 no se corrige la matrícula de una cuenta dada de baja", async () => {
        await expect(corregirMatricula(ids.adminUsuario, ids.fer, "3500000040", "Error")).rejects.toThrow(AVISO_CUENTA_EN_BAJA);
        expect((await db().estudiante.findUniqueOrThrow({ where: { id: ids.fer } })).matricula).toBe("3500000006");
    });

    it("RN-CTA-20 una cuenta que no es de admin no puede corregirla", async () => {
        await expect(corregirMatricula(ids.anaUsuario, ids.beto, "3500000020", "Abuso"))
            .rejects.toThrow("Tu cuenta ya no tiene permiso para esta operación. Inicia sesión de nuevo.");
        expect((await db().estudiante.findUniqueOrThrow({ where: { id: ids.beto } })).matricula).toBe("3500000002");
    });

    it("RN-CTA-20 dos correcciones a la vez hacia la misma matrícula: solo una pasa", async () => {
        const resultados = await Promise.allSettled([
            corregirMatricula(ids.adminUsuario, ids.beto, "3500000030", "Usurpada"),
            corregirMatricula(ids.adminUsuario, ids.caro, "3500000030", "Usurpada"),
        ]);
        expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        const rechazo = resultados.find((r) => r.status === "rejected") as PromiseRejectedResult;
        expect(String(rechazo.reason?.message)).toContain(AVISO_MATRICULA_EN_USO);
        expect(await db().estudiante.count({ where: { matricula: "3500000030" } })).toBe(1);
    });

    it("RN-ADM-07 al borrarse un registro sin verificar (por su código vencido o a los 7 días), la bitácora se queda sin la matrícula", async () => {
        // La escuela corrige las matrículas de dos registros que nunca se verificaron
        await corregirMatricula(ids.adminUsuario, ids.dani, "3500000050", "Usurpada");
        await corregirMatricula(ids.adminUsuario, ids.eli, "3500000051", "Usurpada");
        // Uno se libera al registrarse otra persona con su código vencido; el otro, en la limpieza de los 7 días
        expect(await eliminarCuentaNoVerificada(ids.daniUsuario, new Date(ids.vencido))).toBe(true);
        expect((await purgarRegistrosSinVerificar({ hoy: hoyEnChetumal(), presupuesto: { agotado: () => false } })).fallidos).toBe(0);
        expect(await db().user.findUnique({ where: { id: ids.eliUsuario } })).toBeNull();
        for (const estudianteId of [ids.dani, ids.eli]) {
            const [registro] = await db().bitacoraAdmin.findMany({ where: { objetivoTipo: "ESTUDIANTE", objetivoId: estudianteId } });
            expect(registro).toMatchObject({ motivo: "Usurpada", antes: null, despues: null });
        }
    });

    it("RN-ADM-07 al borrarse la cuenta, la bitácora se conserva sin la matrícula", async () => {
        await db().user.update({ where: { id: ids.anaUsuario }, data: {
            estadoCuenta: "BAJA_SOLICITADA", deletedAt: new Date(), scheduledDeletionAt: new Date(Date.now() - 2 * 86400000),
        } });
        const resultado = await borrarCuentasProgramadas({ hoy: hoyEnChetumal(), presupuesto: { agotado: () => false } });
        expect(resultado.fallidos).toBe(0);
        expect(await db().user.findUnique({ where: { id: ids.anaUsuario } })).toBeNull();
        // El borrado también queda en la bitácora del estudiante (lo hace el sistema): se busca la corrección
        const registro = await db().bitacoraAdmin.findFirst({
            where: { objetivoTipo: "ESTUDIANTE", objetivoId: ids.ana, accion: ACCION_MATRICULA_CORREGIDA },
        });
        expect(registro).toMatchObject({ accion: ACCION_MATRICULA_CORREGIDA, motivo: "Error de captura", antes: null, despues: null });
    });
});
