import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { avisarSolicitudAAdmins, textosSolicitudEmpresa } from "./solicitudEmpresa";
import { armarCorreo } from "@/lib/correo/plantilla";

const enviadaAt = new Date("2026-11-22T17:00:00Z");

function crearTx(admins: Array<{ id: number; correo: string }>) {
    const tx = {
        user: { findMany: vi.fn(async () => admins) },
        notificacion: { createMany: vi.fn(async () => ({ count: admins.length })) },
        bandejaEstado: { upsert: vi.fn(async () => ({})) },
        outboxEvento: { createMany: vi.fn(async () => ({ count: admins.length })) },
    };
    return { tx, cliente: tx as unknown as Prisma.TransactionClient };
}

describe("avisarSolicitudAAdmins (RN-NOT-05, RN-ADM-08, DEC-055)", () => {
    it("RN-NOT-05 cada admin activo recibe un aviso en su campana y un correo, con enlace a la revisión de la empresa", async () => {
        const { tx, cliente } = crearTx([{ id: 1, correo: "laura@utchetumal.edu.mx" }, { id: 2, correo: "beto@utchetumal.edu.mx" }]);

        expect(await avisarSolicitudAAdmins(cliente, { empresaId: 19, nombreComercial: "Hotel Caribe", reenvio: false, enviadaAt })).toBe(2);

        expect(tx.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { rol: "ADMIN", estadoCuenta: "ACTIVA", admin: { isNot: null } } }));
        expect(tx.notificacion.createMany).toHaveBeenCalledExactlyOnceWith({ data: [1, 2].map((usuarioId) => ({
            usuarioId, tipo: "GENERAL", titulo: "Solicitud de empresa por revisar",
            mensaje: "«Hotel Caribe» envió su solicitud de verificación.", enlace: "/admin/empresas/19",
        })) });
        expect(tx.bandejaEstado.upsert).toHaveBeenCalledTimes(2);
        expect(tx.outboxEvento.createMany).toHaveBeenCalledExactlyOnceWith({
            data: [[1, "laura@utchetumal.edu.mx"], [2, "beto@utchetumal.edu.mx"]].map(([id, correo]) => ({
                tipo: "SOLICITUD_EMPRESA", postulacionId: null, destinatarioEmail: correo,
                asunto: "Solicitud por revisar: Hotel Caribe", titulo: "Una empresa espera tu revisión",
                // Revisión de KAN-43 (HZ-71): el nombre que escribió la empresa va solo en el asunto, que es texto plano
                mensaje: "La empresa «Hotel Caribe» envió su solicitud de verificación. Revísala en el panel de administración de Joby.",
                enlace: "/admin/empresas/19", enlaceTexto: "Revisar solicitud", tipoColor: "INFO",
                claveDeduplicacion: `solicitud-empresa:19:${enviadaAt.getTime()}:${id}`, notBefore: enviadaAt, estado: "PENDIENTE",
            })),
            skipDuplicates: true,
        });
    });

    it("RN-NOT-05 sin admins activos no escribe nada", async () => {
        const { tx, cliente } = crearTx([]);
        expect(await avisarSolicitudAAdmins(cliente, { empresaId: 19, nombreComercial: "Hotel Caribe", reenvio: true, enviadaAt })).toBe(0);
        expect(tx.notificacion.createMany).not.toHaveBeenCalled();
        expect(tx.outboxEvento.createMany).not.toHaveBeenCalled();
    });

    it("RN-NOT-05 HZ-71 el nombre comercial vuelve al cuerpo del correo como texto: la plantilla lo escapa", () => {
        const textos = textosSolicitudEmpresa('Hotel <a href="https://falso.test">Revisar</a>', false);
        expect(textos.correo.mensaje).toContain('La empresa «Hotel <a href="https://falso.test">Revisar</a>»');
        expect(textos.correo.asunto).toContain("Hotel");
        expect(textos.campana.mensaje).toContain("Hotel");
        const { html } = armarCorreo({ title: textos.correo.titulo, message: textos.correo.mensaje });
        expect(html).not.toContain('<a href="https://falso.test">');
        expect(html).toContain("Hotel &lt;a href=&quot;https://falso.test&quot;&gt;Revisar&lt;/a&gt;");
    });

    it("RN-NOT-05 distingue el reenvío y una empresa sin nombre comercial", () => {
        expect(textosSolicitudEmpresa("Hotel Caribe", true).campana.mensaje)
            .toBe("«Hotel Caribe» reenvió su solicitud de verificación con sus correcciones.");
        expect(textosSolicitudEmpresa(null, false)).toMatchObject({
            campana: { mensaje: "Una empresa envió su solicitud de verificación." },
            correo: { asunto: "Solicitud por revisar: empresa", mensaje: expect.stringMatching(/^Una empresa envió/) },
        });
    });
});
