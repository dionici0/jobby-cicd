import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ transaction: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));

import { AVISO_MATRICULA_EN_USO, corregirMatricula } from "./matricula";

describe("corregirMatricula (RN-CTA-20)", () => {
    beforeEach(() => vi.resetAllMocks());

    it("RN-CTA-20 si dos correcciones chocan con el índice único (P2002), la escuela recibe el aviso de matrícula en uso", async () => {
        mocks.transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "6" }));
        await expect(corregirMatricula(1, 42, "2300012399", "Usurpada")).rejects.toThrow(AVISO_MATRICULA_EN_USO);
    });

    it("cualquier otro error de la base se deja pasar", async () => {
        mocks.transaction.mockRejectedValue(new Error("conexión perdida"));
        await expect(corregirMatricula(1, 42, "2300012399", "Usurpada")).rejects.toThrow("conexión perdida");
    });

    it.each([
        ["una matrícula de 9 números", "230001239", "Error", "La matrícula debe tener exactamente 10 números"],
        ["sin motivo", "2300012399", " ", "Escribe el motivo de la corrección."],
        ["un motivo de más de 500 caracteres", "2300012399", "x".repeat(501), "El motivo no puede pasar de 500 caracteres."],
    ])("RN-CTA-20 rechaza %s sin abrir la transacción", async (_caso, matricula, motivo, error) => {
        await expect(corregirMatricula(1, 42, matricula, motivo)).rejects.toThrow(error);
        expect(mocks.transaction).not.toHaveBeenCalled();
    });
});
