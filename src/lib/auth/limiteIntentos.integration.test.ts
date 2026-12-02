// @vitest-environment node
// Prueba contra PostgreSQL de verdad: los contadores y los intentos del código deben ser atómicos con
// peticiones en paralelo (RN-CTA-18, RN-CTA-04). Solo corre con JOBY_TEST_DATABASE_URL apuntando a una
// base de prueba local (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = vi.hoisted(() => {
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    if (!elegida) return { url: undefined as string | undefined, client: undefined as PrismaClient | undefined };
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "20");
    return { url: url.toString(), client: undefined as PrismaClient | undefined };
});

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
const avisos = vi.hoisted(() => ({ enviados: [] as string[] }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn(async ({ to }: { to: string }) => { avisos.enviados.push(to); return { success: true }; }) }));
vi.mock("next/server", () => ({ after: (tarea: () => unknown) => { void tarea(); } }));

import bcrypt from "bcryptjs";
import {
    NIVEL_CONEXION, NIVEL_CUENTA, borrarContadoresVencidos, claveConexion, claveCuenta, consultarBloqueoLogin, ponerBloqueo,
    quitarBloqueosLogin, reservarIntento,
} from "./limiteIntentos";
import { comprobarCredenciales } from "./credenciales";
import { comprobarCodigo } from "@/lib/registro/codigoVerificacion";

const CORREO = "integracion-kan52@utchetumal.edu.mx";
const IP = "198.51.100.23";

describe.skipIf(!runtime.url)("límite de intentos en PostgreSQL (RN-CTA-18, RN-CTA-04)", () => {
    const db = () => runtime.client!;

    beforeEach(async () => {
        await db().contadorIntentos.deleteMany({ where: { correo: CORREO } });
        await db().user.deleteMany({ where: { correo: CORREO } });
        avisos.enviados.length = 0;
    });

    async function crearCuenta() {
        return db().user.create({ data: {
            correo: CORREO, password_hash: await bcrypt.hash("Correcta1", 10), verifiedAt: new Date(),
        } });
    }
    afterAll(async () => {
        await db().contadorIntentos.deleteMany({ where: { correo: CORREO } });
        await db().user.deleteMany({ where: { correo: CORREO } });
        await db().$disconnect();
    });

    it("RN-CTA-18 20 intentos en paralelo cuentan 20 y el bloqueo se pone una sola vez", async () => {
        const clave = claveConexion(CORREO, IP);
        const cuentas = await Promise.all(Array.from({ length: 20 }, () => reservarIntento(clave, CORREO, NIVEL_CONEXION)));
        expect([...cuentas].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
        const puestos = await Promise.all(Array.from({ length: 5 }, () => ponerBloqueo(clave, NIVEL_CONEXION)));
        expect(puestos.filter(Boolean)).toHaveLength(1);
        const fila = await db().contadorIntentos.findUniqueOrThrow({ where: { clave } });
        expect(fila.bloqueadoHasta!.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
        expect(await consultarBloqueoLogin(CORREO, IP)).toMatchObject({ nivel: "conexion" });
        expect(await consultarBloqueoLogin(CORREO, "198.51.100.24")).toBeNull();
    });

    it("RN-CTA-18 60 contraseñas en paralelo desde una conexión comparan como mucho 10", async () => {
        await crearCuenta();
        const resultados = await Promise.all(Array.from({ length: 60 }, (_, i) => comprobarCredenciales(CORREO, `Mala${i}`, IP)));
        // Los dos niveles se cuentan por separado: comparan los que quedaron dentro de los dos límites
        const comparadas = resultados.filter((r) => !r.ok && r.motivo === "credenciales").length;
        expect(comparadas).toBeGreaterThan(0);
        expect(comparadas).toBeLessThanOrEqual(10);
        expect(resultados.filter((r) => !r.ok && r.motivo === "bloqueo")).toHaveLength(60 - comparadas);
        // 60 intentos en una hora también rebasan los 30 de la cuenta: manda el bloqueo de la cuenta
        expect(await consultarBloqueoLogin(CORREO, IP)).toMatchObject({ nivel: "cuenta" });
        expect(await db().contadorIntentos.findUniqueOrThrow({ where: { clave: claveConexion(CORREO, IP) } }))
            .toMatchObject({ bloqueadoHasta: expect.any(Date) });
        expect(await comprobarCredenciales(CORREO, "Correcta1", IP)).toMatchObject({ ok: false, motivo: "bloqueo" });
    });

    it("RN-CTA-18 40 fallos y la contraseña correcta en paralelo: como mucho 30 comparaciones, y avisa una vez", async () => {
        await crearCuenta();
        const intentos = [
            ...Array.from({ length: 40 }, (_, i) => () => comprobarCredenciales(CORREO, `Mala${i}`, `198.51.100.${100 + i}`)),
            () => comprobarCredenciales(CORREO, "Correcta1", "192.0.2.1"),
        ];
        const resultados = await Promise.all(intentos.map((intento) => intento()));
        const comparadas = resultados.filter((r) => r.ok || r.motivo === "credenciales");
        expect(comparadas).toHaveLength(30);
        expect(await consultarBloqueoLogin(CORREO, "203.0.113.200")).toMatchObject({ nivel: "cuenta" });
        await vi.waitFor(() => expect(avisos.enviados).toEqual([CORREO]));
        expect(await comprobarCredenciales(CORREO, "Correcta1", "203.0.113.201")).toMatchObject({ ok: false, motivo: "bloqueo" });
    });

    it("RN-CTA-18 un acierto devuelve su intento: el dueño no gasta el límite de la cuenta", async () => {
        await crearCuenta();
        for (let i = 0; i < 5; i++) expect(await comprobarCredenciales(CORREO, "Correcta1", `198.51.100.${i}`)).toMatchObject({ ok: true });
        expect((await db().contadorIntentos.findUniqueOrThrow({ where: { clave: claveCuenta(CORREO) } })).intentos).toBe(0);
    });

    it("RN-CTA-18 cuando pasa la ventana, el contador vuelve a 1", async () => {
        const clave = claveConexion(CORREO, IP);
        const hace = new Date(Date.now() - 16 * 60_000);
        await db().contadorIntentos.create({ data: { clave, correo: CORREO, intentos: 9, ventanaInicio: hace, vence: new Date(Date.now() + 60_000) } });
        expect(await reservarIntento(clave, CORREO, NIVEL_CONEXION)).toBe(1);
    });

    it("RN-CTA-18 restablecer la contraseña quita los bloqueos y la tarea diaria borra lo vencido", async () => {
        await crearCuenta();
        await Promise.all(Array.from({ length: 10 }, () => comprobarCredenciales(CORREO, "Mala", IP)));
        expect(await consultarBloqueoLogin(CORREO, IP)).not.toBeNull();
        await quitarBloqueosLogin(CORREO);
        expect(await consultarBloqueoLogin(CORREO, IP)).toBeNull();
        expect(await comprobarCredenciales(CORREO, "Correcta1", IP)).toMatchObject({ ok: true });

        await reservarIntento(claveCuenta(CORREO), CORREO, NIVEL_CUENTA);
        expect(await borrarContadoresVencidos(new Date(Date.now() + 3 * 60 * 60_000))).toBeGreaterThanOrEqual(1);
        expect(await db().contadorIntentos.count({ where: { correo: CORREO } })).toBe(0);
    });

    it("RN-CTA-04 10 intentos del código en paralelo: solo pasan 5 y luego ni el correcto sirve", async () => {
        const usuario = await db().user.create({ data: {
            correo: CORREO, password_hash: "solo-prueba", otpCode: "123456", otpExpiresAt: new Date(Date.now() + 10 * 60_000),
        } });
        const resultados = await Promise.all(Array.from({ length: 10 }, () => comprobarCodigo(usuario, "000000")));
        expect(resultados.filter((r) => !r.ok && r.incorrecto)).toHaveLength(4);
        expect(resultados.filter((r) => !r.ok && r.agotado)).toHaveLength(6);
        expect((await db().user.findUniqueOrThrow({ where: { id: usuario.id } })).intentos_otp_fallidos).toBe(5);

        expect(await comprobarCodigo(usuario, "123456")).toMatchObject({ ok: false, agotado: true });
        expect((await db().user.findUniqueOrThrow({ where: { id: usuario.id } })).verifiedAt).toBeNull();
    });

    it("RN-CTA-04 con el código correcto dentro de los 5 intentos, verifica la cuenta", async () => {
        const usuario = await db().user.create({ data: {
            correo: CORREO, password_hash: "solo-prueba", otpCode: "123456", otpExpiresAt: new Date(Date.now() + 10 * 60_000),
        } });
        await comprobarCodigo(usuario, "000000");
        expect(await comprobarCodigo(usuario, "123456")).toEqual({ ok: true });
        const verificada = await db().user.findUniqueOrThrow({ where: { id: usuario.id } });
        expect(verificada).toMatchObject({ otpCode: null, intentos_otp_fallidos: 0 });
        expect(verificada.verifiedAt).not.toBeNull();
    });
});
