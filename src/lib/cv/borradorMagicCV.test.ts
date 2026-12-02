import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ upsert: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { magicCVDraft: { upsert: mocks.upsert } } }));

import { guardarBorradorMagicCV } from "./borradorMagicCV";

const RETOQUES = { "7": { puesto: { valor: "Cocinero de línea", desde: "abc" } } };

beforeEach(() => vi.resetAllMocks());

describe("borrador del Magic Resume", () => {
    it("guarda la configuración y la plantilla, conservando los retoques que ya tenía", async () => {
        await guardarBorradorMagicCV(3, { retoquesExperiencias: RETOQUES, fontSize: "md" }, {
            config: { templateId: "2", accentColor: "#123456", fontSize: "lg", hiddenExperiences: [7] },
        });

        expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
            where: { estudianteId: 3 },
            update: expect.objectContaining({
                templateId: "2", colorAcento: "#123456",
                draftState: expect.objectContaining({ fontSize: "lg", hiddenExperiences: [7], retoquesExperiencias: RETOQUES }),
            }),
        }));
    });

    it("HZ-124 guarda los retoques sin tocar la plantilla ni la configuración", async () => {
        await guardarBorradorMagicCV(3, { fontSize: "md" }, { retoquesExperiencias: RETOQUES });
        expect(mocks.upsert.mock.calls[0][0].update).toEqual({ draftState: { fontSize: "md", retoquesExperiencias: RETOQUES } });
    });

    it("sin nada que guardar no escribe", async () => {
        await guardarBorradorMagicCV(3, null, {});
        expect(mocks.upsert).not.toHaveBeenCalled();
    });
});
