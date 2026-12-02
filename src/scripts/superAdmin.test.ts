import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import type { PrismaClient } from "@prisma/client";
import { crearSuperAdminDesdeEntorno } from "./superAdmin";

const prismaMock = {
    user: {
        findUnique: vi.fn(),
        create: vi.fn(),
    },
};
const prisma = prismaMock as unknown as Pick<PrismaClient, "user">;

const ENTORNO = { ADMIN_EMAIL: "primer.admin@utchetumal.edu.mx", ADMIN_PASSWORD: "Una-Clave-Larga-De-Prueba" };

beforeEach(() => {
    prismaMock.user.findUnique.mockReset().mockResolvedValue(null);
    prismaMock.user.create.mockReset().mockResolvedValue({ id: 1 });
});

describe("crearSuperAdminDesdeEntorno (seed-admin)", () => {
    it.each([undefined, "", "   "])(
        "RN-CTA-15 sin ADMIN_PASSWORD (%j) se detiene sin crear nada: no hay contraseña por defecto",
        async (valor) => {
            const entorno = { ...ENTORNO, ADMIN_PASSWORD: valor };
            await expect(crearSuperAdminDesdeEntorno(prisma, entorno)).rejects.toThrow("ADMIN_PASSWORD");
            expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
            expect(prismaMock.user.create).not.toHaveBeenCalled();
        },
    );

    it("RN-CTA-15 sin ADMIN_EMAIL se detiene sin crear nada: no hay correo por defecto", async () => {
        const entorno = { ...ENTORNO, ADMIN_EMAIL: undefined };
        await expect(crearSuperAdminDesdeEntorno(prisma, entorno)).rejects.toThrow("ADMIN_EMAIL");
        expect(prismaMock.user.create).not.toHaveBeenCalled();
    });

    it("RN-CTA-15 crea el superadmin con el hash de ADMIN_PASSWORD", async () => {
        const resultado = await crearSuperAdminDesdeEntorno(prisma, ENTORNO);

        expect(resultado).toEqual({ correo: ENTORNO.ADMIN_EMAIL, creado: true });
        const { data } = prismaMock.user.create.mock.calls[0][0];
        expect(data).toMatchObject({
            correo: ENTORNO.ADMIN_EMAIL,
            rol: "ADMIN",
            admin: { create: { esSuperAdmin: true } },
        });
        expect(data.password_hash).not.toBe(ENTORNO.ADMIN_PASSWORD);
        await expect(bcrypt.compare(ENTORNO.ADMIN_PASSWORD, data.password_hash)).resolves.toBe(true);
    });

    it("HZ-111 guarda el correo como lo busca el login: sin espacios y en minúsculas", async () => {
        const resultado = await crearSuperAdminDesdeEntorno(prisma, { ...ENTORNO, ADMIN_EMAIL: " Primer.Admin@UTChetumal.edu.mx " });
        expect(resultado.correo).toBe("primer.admin@utchetumal.edu.mx");
        expect(prismaMock.user.findUnique).toHaveBeenCalledWith({ where: { correo: "primer.admin@utchetumal.edu.mx" } });
        expect(prismaMock.user.create.mock.calls[0][0].data).toMatchObject({ correo: "primer.admin@utchetumal.edu.mx", verifiedAt: expect.any(Date) });
    });

    it("RN-CTA-15 no devuelve la contraseña ni la escribe en pantalla", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});

        const resultado = await crearSuperAdminDesdeEntorno(prisma, ENTORNO);

        expect(JSON.stringify(resultado)).not.toContain(ENTORNO.ADMIN_PASSWORD);
        const impreso = log.mock.calls.flat().join(" ");
        expect(impreso).not.toContain(ENTORNO.ADMIN_PASSWORD);
        log.mockRestore();
    });

    it("no crea otro superadmin si el correo ya existe", async () => {
        prismaMock.user.findUnique.mockResolvedValue({ id: 9 });

        const resultado = await crearSuperAdminDesdeEntorno(prisma, ENTORNO);

        expect(resultado).toEqual({ correo: ENTORNO.ADMIN_EMAIL, creado: false });
        expect(prismaMock.user.create).not.toHaveBeenCalled();
    });
});
