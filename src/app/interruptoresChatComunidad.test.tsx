// @vitest-environment node
// RN-GEN-01 (P-GEN-05, DEC-058; PM 2026-11-24): con el chat o la comunidad apagados, sus páginas responden «no
// encontrado» y sus APIs 404, sin leer la sesión ni la base.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
    const accesos: string[] = [];
    const prisma = new Proxy({}, {
        get(_destino, propiedad) {
            accesos.push(String(propiedad));
            return new Proxy(() => Promise.resolve(null), { get: () => () => Promise.resolve(null) });
        },
    });
    return {
        accesos, prisma, getUsuarioAutenticado: vi.fn(), getSession: vi.fn(),
        notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
    };
});

vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: m.getUsuarioAutenticado }));
vi.mock("@/lib/session", () => ({ getSession: m.getSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", async (original) => ({
    ...(await original<typeof import("next/navigation")>()),
    notFound: m.notFound,
    redirect: vi.fn(() => { throw new Error("NEXT_REDIRECT"); }),
}));

import MensajesEstudiante from "./(dashboard)/mensajes/page";
import MensajesEmpresa from "./empresa/(dashboard)/mensajes/page";
import ChatMovil from "./(mobile)/m/(protected)/chat/page";
import ConversacionMovil from "./(mobile)/m/(protected)/chat/[conversacionId]/page";
import ComunidadEstudiante from "./(dashboard)/comunidad/page";
import RedEstudiante from "./(dashboard)/comunidad/red/page";
import CarreraEstudiante from "./(dashboard)/comunidad/carrera/page";
import ComunidadEmpresa from "./empresa/(dashboard)/comunidad/page";
import ComunidadMovil from "./(mobile)/m/(protected)/comunidad/page";
import RedMovil from "./(mobile)/m/(protected)/comunidad/red/page";
import CarreraMovil from "./(mobile)/m/(protected)/comunidad/carrera/page";
import { GET as streamChat } from "./api/chat/stream/route";
import { GET as descargarDocumento } from "./api/chat/documentos/[id]/descargar/route";

type Pagina = (props: never) => unknown;
const props = { searchParams: Promise.resolve({}), params: Promise.resolve({ conversacionId: "1" }) } as never;

const PAGINAS_CHAT: [string, Pagina][] = [
    ["/mensajes", MensajesEstudiante], ["/empresa/mensajes", MensajesEmpresa],
    ["/m/chat", ChatMovil], ["/m/chat/[conversacionId]", ConversacionMovil],
];
const PAGINAS_COMUNIDAD: [string, Pagina][] = [
    ["/comunidad", ComunidadEstudiante], ["/comunidad/red", RedEstudiante], ["/comunidad/carrera", CarreraEstudiante],
    ["/empresa/comunidad", ComunidadEmpresa], ["/m/comunidad", ComunidadMovil], ["/m/comunidad/red", RedMovil],
    ["/m/comunidad/carrera", CarreraMovil],
];

beforeEach(() => {
    m.accesos.length = 0;
    m.getUsuarioAutenticado.mockReset();
    m.getSession.mockReset();
    m.notFound.mockClear();
});

afterEach(() => {
    vi.unstubAllEnvs();
});

function esperarSinSesionNiBase() {
    expect(m.getUsuarioAutenticado).not.toHaveBeenCalled();
    expect(m.getSession).not.toHaveBeenCalled();
    expect(m.accesos).toEqual([]);
}

describe("páginas y APIs con su interruptor apagado (RN-GEN-01)", () => {
    it.each(PAGINAS_CHAT)("con el chat apagado %s responde «no encontrado»", async (_ruta, pagina) => {
        vi.stubEnv("INTERRUPTOR_CHAT", "");
        await expect(Promise.resolve().then(() => pagina(props))).rejects.toThrow("NEXT_NOT_FOUND");
        esperarSinSesionNiBase();
    });

    it.each(PAGINAS_COMUNIDAD)("con la comunidad apagada %s responde «no encontrado»", async (_ruta, pagina) => {
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        await expect(Promise.resolve().then(() => pagina(props))).rejects.toThrow("NEXT_NOT_FOUND");
        esperarSinSesionNiBase();
    });

    it("con el chat apagado sus APIs responden 404", async () => {
        vi.stubEnv("INTERRUPTOR_CHAT", "");
        const stream = await streamChat(new Request("https://joby.test/api/chat/stream") as never);
        const descarga = await descargarDocumento(new Request("https://joby.test/api/chat/documentos/1/descargar"),
            { params: Promise.resolve({ id: "1" }) });
        expect([stream.status, descarga.status]).toEqual([404, 404]);
        esperarSinSesionNiBase();
    });
});
