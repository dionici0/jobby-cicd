import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    create: vi.fn(), admins: vi.fn(), notificaciones: vi.fn(), bandeja: vi.fn(), outbox: vi.fn(), queryRaw: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
    const tx = {
        consultaSoporte: { create: mocks.create },
        user: { findMany: mocks.admins },
        notificacion: { createMany: mocks.notificaciones },
        bandejaEstado: { upsert: mocks.bandeja },
        outboxEvento: { createMany: mocks.outbox },
        $queryRaw: mocks.queryRaw,
    };
    return { prisma: { $transaction: async (fn: (cliente: typeof tx) => unknown) => fn(tx) } };
});

import { registrarConsulta, textosConsulta } from "./consultas";
import { claveConexionConsulta, claveCorreoConsulta } from "./limiteConsultas";

const ahora = new Date("2026-11-23T18:00:00Z");
const datos = { nombre: "Ana <b>López</b>", correo: " Ana@Gmail.com ", perfil: "EMPRESA" as const, mensaje: "Mi empresa fue rechazada, ¿qué hago?" };
const ADMINS = [{ id: 7, correo: "laura@utchetumal.edu.mx" }, { id: 9, correo: "beto@utchetumal.edu.mx" }];
const IP = "203.0.113.7";

/** Cuántos lleva cada contador después de sumar esta consulta. */
function contadores({ correo = 1, conexion = 1, delDia = 5 } = {}) {
    mocks.queryRaw.mockImplementation(async (_sql: TemplateStringsArray, clave: string) => {
        const intentos = clave.startsWith("soporte:correo:") ? correo : clave.startsWith("soporte:conexion:") ? conexion : delDia;
        return [{ intentos, ventanaInicio: ahora }];
    });
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.create.mockResolvedValue({ id: 41 });
    mocks.admins.mockResolvedValue(ADMINS);
    mocks.notificaciones.mockResolvedValue({ count: 2 });
    mocks.outbox.mockResolvedValue({ count: 2 });
    // La primera de ese correo y esa conexión, y la 5 del día
    contadores();
});

describe("RN-NOT-10 guardar una consulta del Centro de ayuda (DEC-056)", () => {
    it("RN-NOT-10 la consulta se guarda en la bandeja con el correo en minúsculas", async () => {
        expect(await registrarConsulta(datos, IP, ahora)).toEqual({ guardada: true, consultaId: 41, admins: 2, conCorreo: true });
        expect(mocks.create).toHaveBeenCalledWith({
            data: { nombre: datos.nombre, correo: "ana@gmail.com", perfil: "EMPRESA", mensaje: datos.mensaje, createdAt: ahora },
            select: { id: true },
        });
    });

    it("RN-NOT-10 avisa en la campana de cada admin activo con enlace a la consulta (como RN-NOT-05)", async () => {
        await registrarConsulta(datos, IP, ahora);
        expect(mocks.admins).toHaveBeenCalledWith(expect.objectContaining({
            where: { rol: "ADMIN", estadoCuenta: "ACTIVA", admin: { isNot: null } },
        }));
        expect(mocks.notificaciones).toHaveBeenCalledWith({
            data: ADMINS.map((admin) => expect.objectContaining({
                usuarioId: admin.id, titulo: "Consulta nueva en el Centro de ayuda",
                mensaje: "«Ana <b>López</b>» (Reclutador de una empresa) escribió al Centro de ayuda.",
                enlace: "/admin/consultas/41",
            })),
        });
        expect(mocks.bandeja).toHaveBeenCalledTimes(2);
    });

    it("RN-NOT-10 dentro del tope diario encola un correo por admin, sin el texto de quien escribió (HZ-71)", async () => {
        await registrarConsulta(datos, IP, ahora);
        const [{ data, skipDuplicates }] = mocks.outbox.mock.calls[0];
        expect(skipDuplicates).toBe(true);
        expect(data).toEqual(ADMINS.map((admin) => expect.objectContaining({
            tipo: "CONSULTA_SOPORTE", destinatarioEmail: admin.correo, enlace: "/admin/consultas/41", enlaceTexto: "Ver consulta",
            claveDeduplicacion: `consulta-soporte:41:${admin.id}`, notBefore: ahora, estado: "PENDIENTE",
        })));
        for (const correo of data) {
            const texto = `${correo.asunto} ${correo.titulo} ${correo.mensaje}`;
            expect(texto).not.toContain("Ana");
            expect(texto).not.toContain("<b>");
            expect(texto).not.toContain("rechazada");
            expect(texto).toContain("Reclutador de una empresa");
        }
    });

    it("DEC-066 después de la consulta 20 del día solo avisa en la campana, sin correo (PM, 2026-11-23)", async () => {
        contadores({ delDia: 21 });
        expect(await registrarConsulta(datos, IP, ahora)).toEqual({ guardada: true, consultaId: 41, admins: 2, conCorreo: false });
        expect(mocks.notificaciones).toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("RN-NOT-10 sin admins activos la consulta se guarda igual y no gasta el tope diario", async () => {
        mocks.admins.mockResolvedValue([]);
        expect(await registrarConsulta(datos, IP, ahora)).toEqual({ guardada: true, consultaId: 41, admins: 0, conCorreo: false });
        expect(mocks.create).toHaveBeenCalled();
        expect(mocks.notificaciones).not.toHaveBeenCalled();
        // Solo los dos límites; el tope diario no se toca
        expect(mocks.queryRaw.mock.calls.map((llamada) => llamada[1])).toEqual([claveCorreoConsulta(datos.correo), claveConexionConsulta(IP)]);
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("DEC-066 la cuarta del mismo correo no se guarda ni avisa: la transacción se deshace y no cuenta (revisión)", async () => {
        contadores({ correo: 4 });
        const resultado = await registrarConsulta(datos, IP, ahora);
        expect(resultado).toEqual({ guardada: false, limite: { limite: "correo", esperaMs: 24 * 60 * 60_000 } });
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.notificaciones).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("DEC-066 la consulta 11 de la conexión tampoco se guarda", async () => {
        contadores({ conexion: 11 });
        expect(await registrarConsulta(datos, IP, ahora)).toEqual({ guardada: false, limite: { limite: "conexion", esperaMs: 60 * 60_000 } });
        expect(mocks.create).not.toHaveBeenCalled();
    });

    it("RN-NOT-10 un error al guardar sale tal cual (y la transacción deshace los contadores)", async () => {
        mocks.create.mockRejectedValue(new Error("se cayó"));
        await expect(registrarConsulta(datos, IP, ahora)).rejects.toThrow("se cayó");
    });

    it("textosConsulta usa la etiqueta del perfil del formulario (textos provisionales)", () => {
        expect(textosConsulta("Beto", "ESTUDIANTE").campana.mensaje).toBe("«Beto» (Estudiante o egresado) escribió al Centro de ayuda.");
        expect(textosConsulta("Beto", "OTRO").correo).toEqual({
            asunto: "Consulta nueva en el Centro de ayuda de Joby",
            titulo: "Llegó una consulta nueva",
            mensaje: "Alguien escribió al Centro de ayuda de Joby (perfil: Otro). Revísala en el panel de administración y respóndele por correo.",
        });
    });
});
