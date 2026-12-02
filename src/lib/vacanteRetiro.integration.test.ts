// @vitest-environment node
// Retirar una vacante contra PostgreSQL de verdad (RN-VAC-12, RN-ADM-06): una sola transacción, los
// candidatos en gracia, la bitácora y la carrera con «Cerrar vacante». Solo corre con JOBY_TEST_DATABASE_URL
// apuntando a una base de prueba local (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = await vi.hoisted(async () => {
    const { AsyncLocalStorage } = await import("node:async_hooks");
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    const actores = new AsyncLocalStorage<number>();
    if (!elegida) return { url: undefined as string | undefined, client: undefined as PrismaClient | undefined, actores };
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "10");
    return { url: url.toString(), client: undefined as PrismaClient | undefined, actores };
});

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => {
    const userId = runtime.actores.getStore();
    return userId ? { userId } : null;
}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined })), headers: vi.fn(async () => ({ get: () => null })) }));

import { cambiarEstatusVacanteAction, cerrarVacanteAction, editarVacanteAction, eliminarVacanteAction, extenderVacanteAction } from "@/actions/vacantes";
import { desactivarCuenta } from "@/lib/cuentas/desactivacion";
import { AVISO_VACANTE_YA_CONCLUIDA, motivosDeRetiro, retirarVacante } from "./vacanteRetiro";

const PREFIJO = "kan46-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;
const MENSAJE = "La vacante ya no está disponible. Te invitamos a seguir postulando.";

describe.skipIf(!runtime.url)("retirar una vacante en PostgreSQL (RN-VAC-12)", () => {
    const db = () => runtime.client!;
    let universidadId = 0;
    let carreraId = 0;
    let secuencia = 0;

    async function limpiar() {
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().bitacoraAdmin.deleteMany({ where: { motivo: { contains: PREFIJO } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEstudiante() {
        secuencia += 1;
        const nombre = `est${secuencia}`;
        return db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre, apellidoPaterno: "Prueba", matricula: String(9946000000 + secuencia),
                tipos_contrato: [], habilidades: [], idiomas: [],
            } },
        }, include: { estudiante: true } });
    }

    async function crearEmpresa() {
        secuencia += 1;
        return db().user.create({ data: {
            correo: correo(`empresa${secuencia}`), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            empresa: { create: {
                nombre_comercial: "Acme Prueba", nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                fotos_empresa: [], estatus_verificacion: "APROBADA",
            } },
        }, include: { empresa: true } });
    }

    async function crearVacante(empresaId: number, estatus: "ABIERTA" | "PAUSADA" | "VENCIDA" | "CERRADA" = "ABIERTA") {
        return db().vacante.create({ data: {
            empresaId, titulo: "Soporte técnico", descripcion: "Prueba", tipo_contrato: "ESTADIA",
            modalidad: "PRESENCIAL", habilidades_req: [], idiomas_req: [], estatus,
        } });
    }

    async function crearAdmin(nombre = "admin") {
        return db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA" as const,
            admin: { create: { nombre: "Admin", apellidoPaterno: "Prueba", esSuperAdmin: false } },
        }, include: { admin: true } });
    }

    async function postular(vacanteId: number, estatus: "ENVIADA" | "VISTA" | "EN_REVISION" | "ACEPTADA" | "RECHAZADA" | "CANCELADA", enGracia = false) {
        const estudiante = await crearEstudiante();
        const editableHasta = new Date(Date.now() + (enGracia ? 4 : -10) * 60_000);
        const postulacion = await db().postulacion.create({ data: { estudianteId: estudiante.estudiante!.id, vacanteId, estatus, editableHasta } });
        return { estudiante, postulacion };
    }

    beforeEach(async () => {
        await limpiar();
        const universidad = await db().universidad.findFirst({ where: { siglas: "UTCH-KAN46" } })
            ?? await db().universidad.create({ data: { nombre: "Universidad de prueba KAN-46", siglas: "UTCH-KAN46", tipo_periodo: "CUATRIMESTRAL" } });
        universidadId = universidad.id;
        const carrera = await db().carrera.findFirst({ where: { nombre: "Carrera de prueba KAN-46" } })
            ?? await db().carrera.create({ data: { nombre: "Carrera de prueba KAN-46" } });
        carreraId = carrera.id;
    });
    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-VAC-12 RN-ADM-06 retira en una operación: pendientes y en gracia responden, la seleccionada no cambia, bitácora y aviso a la empresa", async () => {
        const admin = await crearAdmin();
        const empresa = await crearEmpresa();
        const vacante = await crearVacante(empresa.empresa!.id);
        const enviada = await postular(vacante.id, "ENVIADA");
        const vista = await postular(vacante.id, "VISTA");
        const enRevision = await postular(vacante.id, "EN_REVISION");
        const enGracia = await postular(vacante.id, "ENVIADA", true);
        const seleccionada = await postular(vacante.id, "ACEPTADA");
        const yaRechazada = await postular(vacante.id, "RECHAZADA");
        const cancelada = await postular(vacante.id, "CANCELADA");
        const motivo = `Pedía un pago a los candidatos (${PREFIJO})`;

        expect(await retirarVacante(admin.id, vacante.id, motivo)).toEqual({ respondidas: 4 });

        const cerrada = await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } });
        expect(cerrada).toMatchObject({ estatus: "CERRADA", causaConclusion: "RETIRADA_ESCUELA" });
        expect(cerrada.procesoConcluidoAt).not.toBeNull();
        expect(cerrada.cerrada_en).toEqual(cerrada.procesoConcluidoAt);

        for (const { postulacion, estudiante } of [enviada, vista, enRevision, enGracia]) {
            expect(await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } }))
                .toMatchObject({ estatus: "RECHAZADA", motivoResolucion: "RETIRADA_ESCUELA" });
            const eventos = await db().postulacionEvento.findMany({ where: { postulacionId: postulacion.id, tipo: "RECHAZADA" } });
            expect(eventos).toHaveLength(1);
            expect(eventos[0]).toMatchObject({ actorRol: "ADMIN", actorId: null, autorMensaje: "JOBY", mensajePublico: MENSAJE });
            expect(await db().notificacion.count({ where: { usuarioId: estudiante.id } })).toBe(1);
            const correos = await db().outboxEvento.findMany({ where: { destinatarioEmail: estudiante.correo } });
            expect(correos).toHaveLength(1);
            // El estudiante no recibe el motivo
            expect(correos[0].mensaje).not.toContain("Pedía un pago");
        }
        // Las Seleccionadas, No seleccionadas y Canceladas no cambian ni reciben aviso
        for (const [{ postulacion, estudiante }, estatus] of [[seleccionada, "ACEPTADA"], [yaRechazada, "RECHAZADA"], [cancelada, "CANCELADA"]] as const) {
            const antes = postulacion;
            const despues = await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } });
            expect(despues).toMatchObject({ estatus, version: antes.version, motivoResolucion: antes.motivoResolucion });
            expect(await db().postulacionEvento.count({ where: { postulacionId: postulacion.id } })).toBe(0);
            expect(await db().outboxEvento.count({ where: { destinatarioEmail: estudiante.correo } })).toBe(0);
        }

        const bitacora = await db().bitacoraAdmin.findMany({ where: { objetivoTipo: "VACANTE", objetivoId: vacante.id } });
        expect(bitacora).toHaveLength(1);
        expect(bitacora[0]).toMatchObject({ actorTipo: "ADMIN", adminId: admin.admin!.id, accion: "VACANTE_RETIRADA", motivo });
        expect((await motivosDeRetiro(db(), [vacante.id])).get(vacante.id)).toBe(motivo);

        const avisoEmpresa = await db().notificacion.findMany({ where: { usuarioId: empresa.id } });
        expect(avisoEmpresa).toHaveLength(1);
        expect(avisoEmpresa[0].mensaje).toContain(motivo);
        const correoEmpresa = await db().outboxEvento.findMany({ where: { destinatarioEmail: empresa.correo } });
        expect(correoEmpresa).toHaveLength(1);
        expect(correoEmpresa[0]).toMatchObject({ tipo: "VACANTE_RETIRADA", estado: "PENDIENTE" });
        expect(correoEmpresa[0].mensaje).toContain(motivo);

        // Retirarla otra vez no cambia nada
        await expect(retirarVacante(admin.id, vacante.id, `Otra vez (${PREFIJO})`)).rejects.toThrow(AVISO_VACANTE_YA_CONCLUIDA);
        expect(await db().bitacoraAdmin.count({ where: { objetivoTipo: "VACANTE", objetivoId: vacante.id } })).toBe(1);
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: empresa.correo } })).toBe(1);
    });

    it("RN-VAC-12 se retiran Pausada, Vencida y la cerrada con el antiguo «Cerrar recepción» (PM, 2026-11-17)", async () => {
        const admin = await crearAdmin();
        const empresa = await crearEmpresa();
        for (const estatus of ["PAUSADA", "VENCIDA", "CERRADA"] as const) {
            const vacante = await crearVacante(empresa.empresa!.id, estatus);
            const { postulacion } = await postular(vacante.id, "EN_REVISION");
            expect(await retirarVacante(admin.id, vacante.id, `Retiro ${estatus} (${PREFIJO})`)).toEqual({ respondidas: 1 });
            expect((await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } })).estatus).toBe("RECHAZADA");
            expect(await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } })).toMatchObject({ estatus: "CERRADA", causaConclusion: "RETIRADA_ESCUELA" });
        }
    });

    it("RN-VAC-12 retirar y «Cerrar vacante» a la vez: una sola conclusión y cada candidato recibe una sola respuesta", async () => {
        const admin = await crearAdmin();
        const empresa = await crearEmpresa();
        for (let ronda = 0; ronda < 4; ronda++) {
            const vacante = await crearVacante(empresa.empresa!.id);
            const candidatos = [await postular(vacante.id, "ENVIADA"), await postular(vacante.id, "EN_REVISION", ronda % 2 === 0)];

            const [retiro, cierre] = await Promise.allSettled([
                retirarVacante(admin.id, vacante.id, `Carrera ${ronda} (${PREFIJO})`),
                runtime.actores.run(empresa.id, () => cerrarVacanteAction(vacante.id)),
            ]);

            const final = await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } });
            expect(final.estatus).toBe("CERRADA");
            expect(["RETIRADA_ESCUELA", "CANCELADA_EMPRESA"]).toContain(final.causaConclusion);
            const ganoRetiro = final.causaConclusion === "RETIRADA_ESCUELA";
            // El que perdió la carrera no escribió nada
            if (ganoRetiro) {
                expect(cierre).toMatchObject({ status: "fulfilled", value: { success: true, message: "La vacante ya estaba cerrada." } });
            } else {
                expect(retiro).toMatchObject({ status: "rejected", reason: expect.objectContaining({ message: AVISO_VACANTE_YA_CONCLUIDA }) });
            }
            expect(await db().bitacoraAdmin.count({ where: { objetivoTipo: "VACANTE", objetivoId: vacante.id } })).toBe(ganoRetiro ? 1 : 0);
            for (const { postulacion, estudiante } of candidatos) {
                expect(await db().postulacionEvento.count({ where: { postulacionId: postulacion.id, tipo: "RECHAZADA" } })).toBe(1);
                expect(await db().outboxEvento.count({ where: { destinatarioEmail: estudiante.correo } })).toBe(1);
                expect((await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } })).motivoResolucion).toBe(final.causaConclusion);
            }
        }
    });
    it("RN-VAC-12 la empresa no puede reabrir, extender, editar ni eliminar una vacante retirada, aunque fuerce la petición", async () => {
        const admin = await crearAdmin();
        const empresa = await crearEmpresa();
        const vacante = await crearVacante(empresa.empresa!.id);
        await retirarVacante(admin.id, vacante.id, `Oferta engañosa (${PREFIJO})`);
        const antes = await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } });
        const manana = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

        const resultados = await runtime.actores.run(empresa.id, () => Promise.all([
            cambiarEstatusVacanteAction(vacante.id, "ABIERTA"),
            extenderVacanteAction(vacante.id, manana),
            editarVacanteAction(vacante.id, { titulo: "Otro título" }),
            eliminarVacanteAction(vacante.id),
        ]));
        for (const resultado of resultados) expect(resultado).toMatchObject({ success: false });
        expect(await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } })).toEqual(antes);
    });

    it("RN-VAC-12 no se cruza con quien bloquea la cuenta de la empresa y luego su Empresa, como la desactivación y la baja (revisión de KAN-46)", async () => {
        const admin = await crearAdmin();
        const empresa = await crearEmpresa();
        const vacante = await crearVacante(empresa.empresa!.id);
        await postular(vacante.id, "EN_REVISION");
        const espera = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

        // El orden de `bloquearCuentaCascada` + `bloquearCascadasCuenta`: User FOR UPDATE y, después, Empresa.
        // Con la cuenta de la empresa tomada al final, el retiro tenía la Empresa y esperaba la cuenta: interbloqueo.
        const otra = db().$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${empresa.id} FOR UPDATE`;
            await espera(400);
            await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${empresa.empresa!.id} FOR UPDATE`;
        }, { timeout: 15000 });
        await espera(50);
        const retiro = retirarVacante(admin.id, vacante.id, `Cruce de bloqueos (${PREFIJO})`);

        const [resultadoOtra, resultadoRetiro] = await Promise.allSettled([otra, retiro]);
        expect(resultadoOtra.status).toBe("fulfilled");
        expect(resultadoRetiro).toMatchObject({ status: "fulfilled", value: { respondidas: 1 } });
        expect(await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } })).toMatchObject({ causaConclusion: "RETIRADA_ESCUELA" });
    });

    it("RN-VAC-12 retirar y desactivar la empresa a la vez: una gana y la otra respeta el resultado", async () => {
        const quienRetira = await crearAdmin("admin-retira");
        const quienDesactiva = await crearAdmin("admin-desactiva");
        for (let ronda = 0; ronda < 3; ronda++) {
            const empresa = await crearEmpresa();
            const vacante = await crearVacante(empresa.empresa!.id);
            await postular(vacante.id, "EN_REVISION");

            const [retiro, desactivacion] = await Promise.allSettled([
                retirarVacante(quienRetira.id, vacante.id, `Carrera ${ronda} (${PREFIJO})`),
                desactivarCuenta(quienDesactiva.id, empresa.id, `Desactivación ${ronda} (${PREFIJO})`),
            ]);

            expect(desactivacion.status).toBe("fulfilled");
            const final = await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } });
            if (final.causaConclusion === "RETIRADA_ESCUELA") {
                expect(retiro).toMatchObject({ status: "fulfilled", value: { respondidas: 1 } });
            } else {
                expect(final.causaConclusion).toBe("EMPRESA_DESACTIVADA");
                expect(retiro).toMatchObject({ status: "rejected", reason: expect.objectContaining({ message: AVISO_VACANTE_YA_CONCLUIDA }) });
            }
        }
    });
});
