import { describe, it, expect } from "vitest";
import {
  REQUISITOS_PARA_POSTULAR, calcularProgresoEstudiante, faltantesParaPostular, mensajeFaltaParaPostular,
  perfilListoParaPostular, type EstudianteParaProgreso,
} from "./perfilEstudiante";

// Caracterización del cálculo de progreso del perfil estudiantil.
// Base 20% + ubicación/bio 20% + habilidades 20% + foto 15% + cv 15% + portafolio 10% = 100%.

const vacio: EstudianteParaProgreso = {
  estado: null,
  municipio: null,
  bio: null,
  habilidades: [],
  foto_perfil_url: null,
  cvArchivoId: null,
  experiencias: [],
  experienciasAcreditadas: [],
  proyectos: [],
};

describe("calcularProgresoEstudiante", () => {
  it("parte de 20% con el perfil vacío y lista los 5 faltantes", () => {
    const r = calcularProgresoEstudiante(vacio);
    expect(r.progreso).toBe(20);
    expect(r.faltantes).toHaveLength(5);
    expect(r.faltantesAlerta).toHaveLength(5);
  });

  it("llega a 100% con el perfil completo y sin faltantes", () => {
    const r = calcularProgresoEstudiante({
      estado: "Quintana Roo",
      municipio: "Chetumal",
      bio: "Estudiante de TI",
      habilidades: ["React"],
      foto_perfil_url: "/uploads/foto.png",
      cvArchivoId: 55,
      experiencias: [{}],
      experienciasAcreditadas: [],
      proyectos: [],
    });
    expect(r.progreso).toBe(100);
    expect(r.faltantes).toHaveLength(0);
    expect(r.faltantesAlerta).toHaveLength(0);
  });

  it("suma ubicación (+20%) solo cuando estado, municipio y bio están presentes", () => {
    const r = calcularProgresoEstudiante({
      ...vacio,
      estado: "Quintana Roo",
      municipio: "Chetumal",
      bio: "Hola",
    });
    expect(r.progreso).toBe(40);
    expect(r.faltantes).toHaveLength(4);
  });

  it("no suma ubicación si falta la bio", () => {
    const r = calcularProgresoEstudiante({
      ...vacio,
      estado: "Quintana Roo",
      municipio: "Chetumal",
      bio: null,
    });
    expect(r.progreso).toBe(20);
  });

  it("cuenta el portafolio (+10%) con solo proyectos (sin experiencias)", () => {
    const r = calcularProgresoEstudiante({ ...vacio, proyectos: [{}] });
    expect(r.progreso).toBe(30);
  });

  it("incluye porcentajes en faltantes y no en faltantesAlerta", () => {
    const r = calcularProgresoEstudiante(vacio);
    expect(r.faltantes.some((f) => f.includes("%"))).toBe(true);
    expect(r.faltantesAlerta.some((f) => f.includes("%"))).toBe(false);
  });
});

describe("calcularProgresoEstudiante (HZ-09)", () => {
  it("HZ-09 cuenta en la barra la experiencia agregada en el perfil (+10%)", () => {
    expect(calcularProgresoEstudiante({ ...vacio, experienciasAcreditadas: [{}] }).progreso).toBe(30);
  });

  it("HZ-09 la barra sigue sugiriendo foto y experiencia: sin ellas no llega al 100%", () => {
    const basico = { ...vacio, estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "Hola", habilidades: ["React"], cvArchivoId: 55 };
    const r = calcularProgresoEstudiante(basico);
    expect(r.progreso).toBe(75);
    expect(r.faltantesAlerta).toEqual(["Foto de Perfil", "Experiencia o Proyectos"]);
  });
});

describe("biografía de solo espacios", () => {
  it("RN-POS-02 no cuenta ni en la barra ni para postular, así las dos dicen lo mismo", () => {
    const conEspacios = { ...vacio, estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "   " };
    expect(calcularProgresoEstudiante(conEspacios).progreso).toBe(20);
    expect(faltantesParaPostular(conEspacios).map((f) => f.clave)).toContain("bio");
  });
});

describe("requisitos para postular (RN-POS-02, DEC-039)", () => {
  const basico = { estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "Estudiante de TI", habilidades: ["React"], cvArchivoId: 55 };

  it("RN-POS-02 con estado y municipio, biografía, una habilidad y un CV no falta nada, sin foto ni experiencia", () => {
    expect(faltantesParaPostular(basico)).toEqual([]);
    expect(perfilListoParaPostular({ ...vacio, ...basico })).toBe(true);
  });

  it.each([
    ["el estado", { estado: null }, "ubicacion"],
    ["el municipio", { municipio: null }, "ubicacion"],
    ["la biografía", { bio: null }, "bio"],
    ["una biografía de solo espacios", { bio: "   " }, "bio"],
    ["las habilidades", { habilidades: [] }, "habilidad"],
    ["el CV", { cvArchivoId: null }, "cv"],
  ])("RN-POS-02 sin %s falta solo ese requisito", (_caso, cambio, clave) => {
    expect(faltantesParaPostular({ ...basico, ...cambio }).map((f) => f.clave)).toEqual([clave]);
  });

  it("RN-POS-02 haber llegado al 100% alguna vez ya no basta: sin CV no puede postular", () => {
    const antes100 = { ...vacio, ...basico, cvArchivoId: null, foto_perfil_url: "/foto.png", experiencias: [{}], perfil_completado_at: new Date() };
    expect(perfilListoParaPostular(antes100)).toBe(false);
  });

  it("RN-POS-02 el aviso enumera solo lo que falta", () => {
    expect(mensajeFaltaParaPostular(faltantesParaPostular({ ...basico, cvArchivoId: null }))).toBe("Para postular te falta: CV.");
    expect(mensajeFaltaParaPostular(faltantesParaPostular({ ...basico, bio: null, cvArchivoId: null }))).toBe("Para postular te falta: biografía y CV.");
    expect(mensajeFaltaParaPostular(faltantesParaPostular({ ...vacio })))
      .toBe("Para postular te falta: estado y municipio, biografía, al menos una habilidad y CV.");
  });

  it("RN-POS-02 la lista tiene los cuatro requisitos, en este orden", () => {
    expect(REQUISITOS_PARA_POSTULAR.map((r) => r.clave)).toEqual(["ubicacion", "bio", "habilidad", "cv"]);
  });
});
