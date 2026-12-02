import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ registros: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { bitacoraAdmin: { findMany: mocks.registros } } }));

import { historialEmpresa } from "./historialEmpresa";

/** Simula la bitácora: cada consulta recibe los registros de sus acciones (la de la cuenta y la de las ediciones). */
function bitacora<T extends { accion: string }>(registros: T[]) {
    mocks.registros.mockImplementation(async ({ where }: { where: { accion: string | { in: string[] } } }) =>
        registros.filter((r) => (typeof where.accion === "string" ? r.accion === where.accion : where.accion.in.includes(r.accion))));
}

const fecha = new Date("2026-11-18T16:00:00Z");
const admin = { nombre: "Laura", apellidoPaterno: "Díaz" };

describe("historialEmpresa (RN-EMP-12, RN-EMP-16)", () => {
    it("RN-EMP-12 lee de la bitácora solo las acciones de la cuenta de esa empresa, de la más nueva a la más vieja", async () => {
        bitacora([]);
        await historialEmpresa(19);
        expect(mocks.registros.mock.calls[0][0]).toMatchObject({
            where: {
                objetivoTipo: "EMPRESA", objetivoId: 19,
                accion: { in: [
                    "EMPRESA_CORREO_CAMBIADO", "EMPRESA_NOMBRE_COMERCIAL_CAMBIADO", "CSF_REVISADA", "CSF_DESCARGADA", "CSF_BORRADA_SIN_ENVIAR",
                    "SOLICITUD_ENVIADA", "EMPRESA_APROBADA", "EMPRESA_CORRECCIONES_PEDIDAS", "EMPRESA_RECHAZADA", "EMPRESA_SUSPENDIDA",
                    "EMPRESA_REACTIVADA", "CUENTA_DESACTIVADA", "CUENTA_REACTIVADA",
                    "EMPRESA_DATOS_CORREGIDOS",
                ] },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 100,
        });
        // DEC-092: las ediciones del perfil van aparte, para no sacar de la ficha la aprobación o la constancia
        expect(mocks.registros.mock.calls[1][0]).toMatchObject({
            where: { objetivoTipo: "EMPRESA", objetivoId: 19, accion: "EMPRESA_PERFIL_PUBLICO_EDITADO" }, take: 30,
        });
    });

    it("DEC-092 mezcla las dos consultas de la más nueva a la más vieja", async () => {
        bitacora([
            { id: 2, createdAt: new Date("2026-11-20T10:00:00Z"), accion: "EMPRESA_APROBADA", actorTipo: "ADMIN", actorNombre: "Laura Díaz", motivo: null, admin, antes: null, despues: null },
            { id: 3, createdAt: new Date("2026-11-21T10:00:00Z"), accion: "EMPRESA_PERFIL_PUBLICO_EDITADO", actorTipo: "EMPRESA", actorNombre: null, motivo: null, admin: null, antes: {}, despues: { telefono: "9831234567" } },
            { id: 1, createdAt: new Date("2026-11-19T10:00:00Z"), accion: "SOLICITUD_ENVIADA", actorTipo: "EMPRESA", actorNombre: null, motivo: null, admin: null, antes: null, despues: null },
        ] as never);
        expect((await historialEmpresa(19)).map((r) => r.id)).toEqual([3, 2, 1]);
    });

    it("RN-EMP-16 RN-EMP-12 dice qué pasó, quién y por qué", async () => {
        bitacora([
            { id: 5, createdAt: fecha, accion: "EMPRESA_CORREO_CAMBIADO", actorTipo: "EMPRESA", actorNombre: null, motivo: null, admin: null,
                antes: { correo: "a@e.test" }, despues: { correo: "b@e.test" } },
            { id: 4, createdAt: fecha, accion: "EMPRESA_NOMBRE_COMERCIAL_CAMBIADO", actorTipo: "ADMIN", actorNombre: null, motivo: "Cambió de marca", admin,
                antes: { nombreComercial: "Uno" }, despues: { nombreComercial: "Dos" } },
            { id: 3, createdAt: fecha, accion: "CSF_REVISADA", actorTipo: "ADMIN", actorNombre: null, motivo: null, admin, antes: null, despues: { resultado: "CORRECCION_REQUERIDA" } },
            { id: 2, createdAt: fecha, accion: "CSF_DESCARGADA", actorTipo: "ADMIN", actorNombre: null, motivo: null, admin: null, antes: null, despues: null },
            { id: 1, createdAt: fecha, accion: "CSF_BORRADA_SIN_ENVIAR", actorTipo: "SISTEMA", actorNombre: null, motivo: null, admin: null, antes: null, despues: null },
        ]);
        expect(await historialEmpresa(19)).toEqual([
            { id: 5, fecha, quien: "La empresa", titulo: "Cambio de correo", detalle: "a@e.test → b@e.test", motivo: null },
            { id: 4, fecha, quien: "Laura Díaz", titulo: "Cambio de nombre comercial", detalle: "Uno → Dos", motivo: "Cambió de marca" },
            { id: 3, fecha, quien: "Laura Díaz", titulo: "Revisión de la constancia fiscal", detalle: "No coincide: se pidió corregir", motivo: null },
            { id: 2, fecha, quien: "Un admin que ya no existe", titulo: "Descarga de la constancia fiscal", detalle: null, motivo: null },
            { id: 1, fecha, quien: "Sistema", titulo: "Constancia fiscal borrada", detalle: "No se envió a revisión en 30 días.", motivo: null },
        ]);
    });

    it("RN-ADM-07 muestra la solicitud, los cambios de estado y de la cuenta con el nombre del admin en la fecha (KAN-47)", async () => {
        bitacora([
            { id: 9, createdAt: fecha, accion: "EMPRESA_REACTIVADA", actorTipo: "ADMIN", actorNombre: "Laura Pérez", motivo: "Aclarado", admin,
                antes: { estatus: "SUSPENDIDA" }, despues: { estatus: "APROBADA" } },
            { id: 8, createdAt: fecha, accion: "EMPRESA_CORRECCIONES_PEDIDAS", actorTipo: "ADMIN", actorNombre: "Laura Pérez", motivo: "Falta el logo",
                admin, antes: { estatus: "APROBADA" }, despues: { estatus: "REQUIERE_CAMBIOS", csfNueva: true } },
            { id: 7, createdAt: fecha, accion: "CSF_REVISADA", actorTipo: "ADMIN", actorNombre: "Laura Pérez", motivo: "No coincide el RFC", admin,
                antes: { estatus: "PENDIENTE" }, despues: { resultado: "CORRECCION_REQUERIDA", estatus: "REQUIERE_CAMBIOS" } },
            { id: 6, createdAt: fecha, accion: "CUENTA_DESACTIVADA", actorTipo: "ADMIN", actorNombre: null, motivo: "Fraude", admin: null,
                antes: { estadoCuenta: "ACTIVA" }, despues: { estadoCuenta: "DESACTIVADA" } },
            { id: 5, createdAt: fecha, accion: "SOLICITUD_ENVIADA", actorTipo: "EMPRESA", actorNombre: null, motivo: null, admin: null,
                antes: { estatus: "SIN_ENVIAR" }, despues: { estatus: "PENDIENTE" } },
        ]);
        expect(await historialEmpresa(19)).toEqual([
            // El nombre que tenía el admin en la fecha, aunque hoy se llame distinto
            { id: 9, fecha, quien: "Laura Pérez", titulo: "Reactivación", detalle: "Suspendida → Aprobada", motivo: "Aclarado" },
            { id: 8, fecha, quien: "Laura Pérez", titulo: "Correcciones pedidas", detalle: "Aprobada → Requiere cambios · Se pidió una constancia nueva", motivo: "Falta el logo" },
            { id: 7, fecha, quien: "Laura Pérez", titulo: "Revisión de la constancia fiscal", detalle: "No coincide: se pidió corregir · En revisión → Requiere cambios", motivo: "No coincide el RFC" },
            { id: 6, fecha, quien: "Un admin que ya no existe", titulo: "Cuenta desactivada", detalle: "Activa → Desactivada", motivo: "Fraude" },
            { id: 5, fecha, quien: "La empresa", titulo: "Solicitud enviada a revisión", detalle: "Sin enviar → En revisión", motivo: null },
        ]);
    });

    it("DEC-092 la revisión lleva el inicio de la huella del PDF y la descarga dice si fue la validada", async () => {
        const huella = "a".repeat(64);
        bitacora([
            { id: 2, createdAt: fecha, accion: "CSF_DESCARGADA", actorTipo: "ADMIN", actorNombre: "Laura Díaz", motivo: null, admin, antes: null, despues: { version: "validada" } },
            { id: 1, createdAt: fecha, accion: "CSF_REVISADA", actorTipo: "ADMIN", actorNombre: "Laura Díaz", motivo: null, admin, antes: null, despues: { resultado: "VALIDADA", sha256: huella } },
        ]);
        const [descarga, revision] = await historialEmpresa(19);
        expect(descarga.titulo).toBe("Descarga de la constancia validada");
        expect(revision.detalle).toBe(`Coincide con el expediente · Huella ${"a".repeat(12)}…`);
    });

    it("DEC-092 la corrección del admin dice qué dato cambió, de qué a qué, y si confirmó a la nueva persona de contacto", async () => {
        bitacora([
            { id: 1, createdAt: fecha, accion: "EMPRESA_DATOS_CORREGIDOS", actorTipo: "ADMIN", actorNombre: "Laura Díaz", motivo: "Estaba mal", admin,
                antes: { municipio: "Othón P. Blanco", nombre: "Ana" }, despues: { municipio: "Bacalar", nombre: "Luis", contactoConfirmadoPorAdmin: true } },
        ]);
        const [registro] = await historialEmpresa(19);
        expect(registro).toMatchObject({ titulo: "Corrección de ubicación o contacto", motivo: "Estaba mal" });
        expect(registro.detalle).toBe(
            "Municipio: «Othón P. Blanco» → «Bacalar» · Nombre del contacto: «Ana» → «Luis» · El admin confirmó con la empresa a la nueva persona de contacto",
        );
    });

    it("DEC-092 la edición del perfil público dice qué cambió, recorta los textos largos y de las imágenes muestra la huella", async () => {
        bitacora([
            { id: 1, createdAt: fecha, accion: "EMPRESA_PERFIL_PUBLICO_EDITADO", actorTipo: "EMPRESA", actorNombre: null, motivo: null, admin: null,
                antes: { descripcion: "x".repeat(80), logo: "b".repeat(64), fotos: 1 },
                despues: { descripcion: "Hotel", logo: "c".repeat(64), fotos: 2, fotoAgregada: "d".repeat(64) } },
        ]);
        const [registro] = await historialEmpresa(19);
        expect(registro).toMatchObject({ quien: "La empresa", titulo: "Edición del perfil público" });
        expect(registro.detalle).toBe(
            `Foto agregada (huella ${"d".repeat(12)}…) · Logo: nuevo (huella ${"c".repeat(12)}…) · Descripción: «${"x".repeat(60)}…» → «Hotel»`,
        );
    });
});
