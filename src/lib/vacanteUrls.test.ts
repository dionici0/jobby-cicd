import { describe, it, expect } from "vitest";
import { encodeId } from "./hash";
import { urlCortaVacante, urlPerfilPublicoVacante } from "./vacanteUrls";

// Caracterización de la construcción de URLs públicas de vacante.
// Se comparan contra la composición esperada con encodeId (esquema actual).

describe("urlCortaVacante", () => {
  it("construye el link corto /e con origin absoluto", () => {
    expect(urlCortaVacante(1, 2, "https://joby.mx")).toBe(
      `https://joby.mx/e/${encodeId(1)}?vacante=${encodeId(2)}`,
    );
  });

  it("sin origin devuelve una URL relativa", () => {
    expect(urlCortaVacante(1, 2)).toBe(`/e/${encodeId(1)}?vacante=${encodeId(2)}`);
  });

  it("tolera un id null produciendo segmento vacío (como encodeId)", () => {
    expect(urlCortaVacante(null, 2)).toBe(`/e/?vacante=${encodeId(2)}`);
  });
});

describe("urlPerfilPublicoVacante", () => {
  it("construye el link directo al perfil público con origin absoluto", () => {
    expect(urlPerfilPublicoVacante(3, 4, "https://joby.mx")).toBe(
      `https://joby.mx/perfil-publico-empresa/${encodeId(3)}?vacante=${encodeId(4)}`,
    );
  });

  it("sin origin devuelve una URL relativa", () => {
    expect(urlPerfilPublicoVacante(3, 4)).toBe(
      `/perfil-publico-empresa/${encodeId(3)}?vacante=${encodeId(4)}`,
    );
  });
});

describe("rutaCandidatosVacante (HZ-112)", () => {
  it("HZ-112 arma el enlace con el id que lee la página de candidatos", async () => {
    const { rutaCandidatosVacante } = await import("./vacanteUrls");
    const { decodeId } = await import("./utils/hash");
    const ruta = rutaCandidatosVacante(42);
    expect(ruta).toMatch(/^\/empresa\/candidatos\/[A-Za-z0-9]+$/);
    expect(decodeId(ruta.split("/").at(-1)!)).toBe(42);
  });
});
