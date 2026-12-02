// @vitest-environment node
// Centro de ayuda contra PostgreSQL de verdad (RN-NOT-10, DEC-056, DEC-066): la consulta llega a la bandeja con aviso y
// correo a los admins activos, los límites aguantan envíos en paralelo, el tope diario de correos y marcar como atendida
// cuando dos admins lo hacen a la vez. Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local
// (`joby_test_*`, puerto distinto de 5432).
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = await vi.hoisted(async () => {
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    if (!elegida) return { url: undefined as string | undefined, client: undefined as PrismaClient | undefined };
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "10");
    return { url: url.toString(), client: undefined as PrismaClient | undefined };
});

const peticion = vi.hoisted(() => ({ ip: "203.0.113.7" }));

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/conexion", () => ({ ipDeLaPeticion: async () => peticion.ip }));

import { registrarConsulta } from "./consultas";
import { CORREOS_DE_CONSULTAS_AL_DIA } from "./limiteConsultas";
import { ErrorConsulta, marcarConsultaAtendida, regresarConsultaAPendientes } from "./atenderConsulta";
import { enviarConsultaSoporteAction } from "@/actions/soporte";

const PREFIJO = "kan44-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@gmail.com`;
type Guardada = Extract<Awaited<ReturnType<typeof registrarConsulta>>, { guardada: true }>;
// Un día lejano para que el tope diario no se cruce con las consultas de hoy
const ahora = new Date("2031-01-15T18:00:00Z");

describe.skipIf(!runtime.url)("Centro de ayuda en PostgreSQL (RN-NOT-10)", () => {
    const db = () => runtime.client!;
    let secuencia = 0;

    async function limpiar() {
        const consultas = await db().consultaSoporte.findMany({ where: { correo: { contains: PREFIJO } }, select: { id: true } });
        await db().bitacoraAdmin.deleteMany({ where: { objetivoTipo: "CONSULTA", objetivoId: { in: consultas.map((c) => c.id) } } });
        await db().consultaSoporte.deleteMany({ where: { correo: { contains: PREFIJO } } });
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().contadorIntentos.deleteMany({ where: { clave: { startsWith: "soporte:" } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearAdmin(nombre: string, estadoCuenta: "ACTIVA" | "DESACTIVADA" | "PENDIENTE" = "ACTIVA") {
        secuencia += 1;
        const usuario = await db().user.create({
            data: {
                correo: `${nombre.toLowerCase()}${secuencia}.${PREFIJO}@utchetumal.edu.mx`, password_hash: "solo-prueba", rol: "ADMIN",
                estadoCuenta, verifiedAt: new Date(), admin: { create: { nombre, apellidoPaterno: "Díaz" } },
            },
            include: { admin: true },
        });
        return { usuario, admin: usuario.admin! };
    }

    const consulta = (nombre: string, extra: Partial<{ correo: string; mensaje: string }> = {}) => ({
        nombre, correo: extra.correo ?? correo(nombre.toLowerCase()), perfil: "ESTUDIANTE" as const,
        mensaje: extra.mensaje ?? "¿Cómo subo mi CV a Joby?",
    });

    beforeEach(async () => {
        peticion.ip = "203.0.113.7";
        await limpiar();
    });
    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-NOT-10 la consulta queda en la bandeja con aviso y correo para cada admin activo, ninguno a los demás", async () => {
        const laura = await crearAdmin("Laura");
        const beto = await crearAdmin("Beto");
        const caro = await crearAdmin("Caro", "DESACTIVADA");
        const dani = await crearAdmin("Dani", "PENDIENTE");

        const { consultaId, conCorreo } = await registrarConsulta(consulta("Ana", { correo: ` Ana.${PREFIJO}@Gmail.com ` }), "203.0.113.1", ahora) as Guardada;
        expect(conCorreo).toBe(true);

        const guardada = await db().consultaSoporte.findUniqueOrThrow({ where: { id: consultaId } });
        expect(guardada).toMatchObject({ nombre: "Ana", correo: `ana.${PREFIJO}@gmail.com`, perfil: "ESTUDIANTE", atendidaAt: null });

        const avisos = await db().notificacion.findMany({ where: { enlace: `/admin/consultas/${consultaId}` } });
        expect(avisos.map((a) => a.usuarioId).sort()).toEqual([laura.usuario.id, beto.usuario.id].sort());
        const bandejas = await db().bandejaEstado.findMany({ where: { usuarioId: { in: [laura.usuario.id, beto.usuario.id] } } });
        expect(bandejas).toHaveLength(2);

        const correos = await db().outboxEvento.findMany({ where: { tipo: "CONSULTA_SOPORTE", enlace: `/admin/consultas/${consultaId}` } });
        expect(correos.map((c) => c.destinatarioEmail).sort()).toEqual([laura.usuario.correo, beto.usuario.correo].sort());
        for (const otro of [caro, dani]) {
            expect(await db().notificacion.count({ where: { usuarioId: otro.usuario.id } })).toBe(0);
        }
        // Sin el texto de quien escribió (HZ-71)
        for (const c of correos) expect(`${c.asunto} ${c.mensaje}`).not.toContain("Ana");
    });

    it("RN-NOT-10 sin admins activos la consulta se guarda igual", async () => {
        const { consultaId, admins } = await registrarConsulta(consulta("Sola"), "203.0.113.1", ahora) as Guardada;
        expect(admins).toBe(0);
        expect(await db().consultaSoporte.count({ where: { id: consultaId } })).toBe(1);
    });

    it("DEC-066 con 22 consultas en paralelo, solo 20 encolan correo; todas quedan en la bandeja y en la campana", async () => {
        const laura = await crearAdmin("Laura");
        // Cada una desde su red, para no tocar el límite por conexión
        const resultados = await Promise.all(Array.from({ length: CORREOS_DE_CONSULTAS_AL_DIA + 2 }, (_, i) =>
            registrarConsulta(consulta(`Persona${i}`), `198.51.100.${i}`, ahora) as Promise<Guardada>));
        expect(resultados.filter((r) => r.conCorreo)).toHaveLength(20);
        expect(await db().consultaSoporte.count({ where: { correo: { contains: PREFIJO } } })).toBe(22);
        expect(await db().notificacion.count({ where: { usuarioId: laura.usuario.id } })).toBe(22);
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: laura.usuario.correo } })).toBe(20);

        // Al día siguiente de Chetumal vuelve a mandar correo
        const manana = await registrarConsulta(consulta("Manana"), "198.51.100.99", new Date(ahora.getTime() + 24 * 60 * 60_000)) as Guardada;
        expect(manana.conCorreo).toBe(true);
    });

    it("DEC-066 seis envíos a la vez del mismo correo desde redes distintas: se guardan tres", async () => {
        const resultados = await Promise.all(Array.from({ length: 6 }, (_, i) =>
            registrarConsulta(consulta("Ana"), `198.51.100.${i}`, ahora)));
        expect(resultados.filter((r) => r.guardada)).toHaveLength(3);
        expect(resultados.filter((r) => !r.guardada && r.limite.limite === "correo")).toHaveLength(3);
        expect(await db().consultaSoporte.count({ where: { correo: correo("ana") } })).toBe(3);
        // A las 24 horas de la primera, vuelve a poder
        const despues = await registrarConsulta(consulta("Ana"), "198.51.100.9", new Date(ahora.getTime() + 24 * 60 * 60_000 + 1000));
        expect(despues.guardada).toBe(true);
    });

    it("DEC-066 desde la misma conexión se guardan 10 por hora, aunque cambie el correo", async () => {
        const resultados = await Promise.all(Array.from({ length: 12 }, (_, i) =>
            registrarConsulta(consulta(`P${i}`), "203.0.113.50", ahora)));
        expect(resultados.filter((r) => r.guardada)).toHaveLength(10);
        expect(resultados.filter((r) => !r.guardada && r.limite.limite === "conexion")).toHaveLength(2);
    });

    it("DEC-066 un envío rechazado por la conexión no gasta el límite del correo (revisión)", async () => {
        // La red del campus ya llenó su hora
        for (let i = 0; i < 10; i += 1) expect((await registrarConsulta(consulta(`Campus${i}`), "203.0.113.60", ahora)).guardada).toBe(true);
        for (let i = 0; i < 3; i += 1) {
            const rechazo = await registrarConsulta(consulta("Ana"), "203.0.113.60", ahora);
            expect(rechazo.guardada ? null : rechazo.limite.limite).toBe("conexion");
        }
        // Desde otra red, Ana todavía tiene sus 3
        for (let i = 0; i < 3; i += 1) expect((await registrarConsulta(consulta("Ana"), `198.51.100.${i}`, ahora)).guardada).toBe(true);
        expect(await db().consultaSoporte.count({ where: { correo: correo("ana") } })).toBe(3);
    });

    it("RN-NOT-10 desde el formulario: la cuarta consulta del mismo correo no se guarda y dice cuánto falta", async () => {
        await crearAdmin("Laura");
        const datos = { nombre: "Ana", correo: correo("ana"), tipoPersona: "EMPRESA" as const, mensaje: "Mi empresa fue rechazada." };
        for (let i = 0; i < 3; i += 1) {
            peticion.ip = `198.51.100.${i}`;
            expect(await enviarConsultaSoporteAction(datos)).toEqual({ ok: true });
        }
        peticion.ip = "198.51.100.200";
        const cuarta = await enviarConsultaSoporteAction(datos);
        expect(cuarta.ok).toBe(false);
        // La ventana empezó hace unos segundos: faltan 23 horas y algo, que se redondean a 24
        expect(cuarta.error).toBe("Ya recibimos 3 consultas de este correo. Podrás enviar otra en 24 horas.");
        expect(await db().consultaSoporte.count({ where: { correo: correo("ana") } })).toBe(3);
        // El campo trampa no guarda ni gasta el límite de nadie
        const contadores = await db().contadorIntentos.findMany({ where: { clave: { startsWith: "soporte:" } }, orderBy: { clave: "asc" } });
        expect(await enviarConsultaSoporteAction({ ...datos, correo: correo("bot"), sitioWeb: "spam" })).toEqual({ ok: true });
        expect(await db().consultaSoporte.count({ where: { correo: correo("bot") } })).toBe(0);
        expect(await db().contadorIntentos.findMany({ where: { clave: { startsWith: "soporte:" } }, orderBy: { clave: "asc" } }))
            .toEqual(contadores);
    });

    it("RN-NOT-10 dos admins marcan la misma consulta a la vez: un solo cambio y un solo registro en la bitácora", async () => {
        const laura = await crearAdmin("Laura");
        const beto = await crearAdmin("Beto");
        const { consultaId } = await registrarConsulta(consulta("Ana"), "203.0.113.1", ahora) as Guardada;

        const resultados = await Promise.allSettled([
            marcarConsultaAtendida(laura.admin, consultaId, ahora),
            marcarConsultaAtendida(beto.admin, consultaId, ahora),
        ]);
        expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        const rechazo = resultados.find((r) => r.status === "rejected") as PromiseRejectedResult;
        expect(rechazo.reason).toBeInstanceOf(ErrorConsulta);
        expect(rechazo.reason.message).toBe("Esta consulta ya estaba marcada como atendida.");

        const atendida = await db().consultaSoporte.findUniqueOrThrow({ where: { id: consultaId } });
        expect(["Laura Díaz", "Beto Díaz"]).toContain(atendida.atendidaPorNombre);
        expect(atendida.atendidaAt).toEqual(ahora);
        const registros = await db().bitacoraAdmin.findMany({ where: { objetivoTipo: "CONSULTA", objetivoId: consultaId } });
        expect(registros).toHaveLength(1);
        expect(registros[0]).toMatchObject({ accion: "CONSULTA_ATENDIDA", actorTipo: "ADMIN", actorNombre: atendida.atendidaPorNombre });
        // Sin datos de quien escribió
        expect(JSON.stringify(registros[0])).not.toContain("Ana");
    });

    it("RN-NOT-10 regresarla a pendientes la deja como nueva y se puede volver a atender (PM, 2026-11-23)", async () => {
        const laura = await crearAdmin("Laura");
        const { consultaId } = await registrarConsulta(consulta("Ana"), "203.0.113.1", ahora) as Guardada;
        await marcarConsultaAtendida(laura.admin, consultaId, ahora);
        await regresarConsultaAPendientes(laura.admin, consultaId);

        expect(await db().consultaSoporte.findUniqueOrThrow({ where: { id: consultaId } }))
            .toMatchObject({ atendidaAt: null, atendidaPorAdminId: null, atendidaPorNombre: null });
        await expect(regresarConsultaAPendientes(laura.admin, consultaId)).rejects.toThrow("Esta consulta ya está en pendientes.");
        await marcarConsultaAtendida(laura.admin, consultaId, ahora);

        const acciones = await db().bitacoraAdmin.findMany({
            where: { objetivoTipo: "CONSULTA", objetivoId: consultaId }, orderBy: { id: "asc" }, select: { accion: true },
        });
        expect(acciones.map((a) => a.accion)).toEqual(["CONSULTA_ATENDIDA", "CONSULTA_REGRESADA_A_PENDIENTES", "CONSULTA_ATENDIDA"]);
    });

    it("RN-NOT-10 si se borra el admin que la atendió, la consulta conserva su nombre", async () => {
        const laura = await crearAdmin("Laura");
        const { consultaId } = await registrarConsulta(consulta("Ana"), "203.0.113.1", ahora) as Guardada;
        await marcarConsultaAtendida(laura.admin, consultaId, ahora);
        await db().user.delete({ where: { id: laura.usuario.id } });
        expect(await db().consultaSoporte.findUniqueOrThrow({ where: { id: consultaId } }))
            .toMatchObject({ atendidaPorAdminId: null, atendidaPorNombre: "Laura Díaz" });
    });
});
