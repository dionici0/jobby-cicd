import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    anioEnChetumal, compararFechas, corteFechaLimiteVigente, diasEntre, esFechaCalendario, fechaEnChetumal,
    fechaGuardadaComoCalendario, fechaLimiteVigente, finDelDiaEnChetumal, formatearFechaCalendario,
    formatearFechaGuardada, formatearInstante, hoyEnChetumal, inicioDelDiaEnChetumal, instanteDeFechaGuardada,
    mananaEnChetumal, plazoCumplido, sumarDias,
} from "./fechasChetumal";

// Fecha límite del 10 de noviembre de 2026, guardada como en Vercel (00:00Z) y como en un equipo en
// Chetumal (05:00Z, antes de KAN-27).
const FECHA_LIMITE_GUARDADA = [
    ["00:00Z", new Date("2026-11-10T00:00:00.000Z")],
    ["05:00Z", new Date("2026-11-10T05:00:00.000Z")],
] as const;
// Momentos de RN-VAC-04 en hora de Chetumal (UTC−5).
const DIA_ANTERIOR_19_00 = new Date("2026-11-10T00:00:00.000Z"); // 9 nov, 19:00
const DIA_LIMITE_23_59 = new Date("2026-11-11T04:59:00.000Z"); // 10 nov, 23:59
const DIA_LIMITE_23_59_59 = new Date("2026-11-11T04:59:59.999Z"); // 10 nov, 23:59:59.999
const DIA_SIGUIENTE_00_00 = new Date("2026-11-11T05:00:00.000Z"); // 11 nov, 00:00

describe("fechasChetumal", () => {
    describe("RN-GEN-04 fecha de hoy en Chetumal alrededor de la medianoche UTC", () => {
        it.each([
            ["2026-11-04T00:00:00.000Z", "2026-11-03"], // 19:00 del día anterior en Chetumal
            ["2026-11-04T00:30:00.000Z", "2026-11-03"],
            ["2026-11-04T04:59:59.999Z", "2026-11-03"], // 23:59:59 en Chetumal
            ["2026-11-04T05:00:00.000Z", "2026-11-04"], // 00:00 en Chetumal
            ["2026-11-04T06:00:00.000Z", "2026-11-04"], // hora de la tarea diaria (01:00)
            ["2027-01-01T04:59:59.999Z", "2026-12-31"], // cambio de año
            ["2026-07-15T04:59:59.999Z", "2026-07-14"], // en verano tampoco hay horario de verano
        ])("%s cae el %s en Chetumal", (instante, fecha) => {
            expect(fechaEnChetumal(new Date(instante))).toBe(fecha);
            expect(hoyEnChetumal(new Date(instante))).toBe(fecha);
        });
    });

    describe("sumarDias", () => {
        it.each([
            ["2026-11-03", 7, "2026-11-10"],
            ["2026-11-03", -7, "2026-10-27"],
            ["2026-12-31", 1, "2027-01-01"],
            ["2028-02-28", 1, "2028-02-29"],
            ["2026-02-28", 1, "2026-03-01"],
            ["2026-10-04", 30, "2026-11-03"],
        ])("%s + %i días = %s", (fecha, dias, esperado) => {
            expect(sumarDias(fecha, dias)).toBe(esperado);
        });

        it("rechaza un texto que no es AAAA-MM-DD", () => {
            expect(() => sumarDias("3/11/2026", 1)).toThrow("Fecha de calendario inválida");
        });
    });

    describe("compararFechas y diasEntre", () => {
        it("ordena fechas de calendario", () => {
            expect(compararFechas("2026-11-02", "2026-11-03")).toBeLessThan(0);
            expect(compararFechas("2026-11-03", "2026-11-03")).toBe(0);
            expect(compararFechas("2027-01-01", "2026-12-31")).toBeGreaterThan(0);
        });

        it("cuenta días de calendario entre dos fechas", () => {
            expect(diasEntre("2026-10-04", "2026-11-03")).toBe(30);
            expect(diasEntre("2026-11-03", "2026-10-19")).toBe(-15);
            expect(diasEntre("2026-11-03", "2026-11-03")).toBe(0);
        });
    });

    describe("RN-GEN-04 plazoCumplido (convención de DEC-061)", () => {
        it("se cumple en la fecha de inicio más N días y después, no antes", () => {
            expect(plazoCumplido("2026-10-27", 7, "2026-11-02")).toBe(false);
            expect(plazoCumplido("2026-10-27", 7, "2026-11-03")).toBe(true);
            expect(plazoCumplido("2026-10-27", 7, "2026-11-04")).toBe(true);
        });

        it("un instante de las 23:30 de Chetumal cuenta para su fecha de Chetumal, no la de UTC", () => {
            const ultimoCodigo = new Date("2026-10-28T04:30:00.000Z"); // 27 de octubre, 23:30 en Chetumal
            expect(plazoCumplido(fechaEnChetumal(ultimoCodigo), 7, "2026-11-03")).toBe(true);
        });
    });

    describe("inicioDelDiaEnChetumal", () => {
        it("la medianoche de Chetumal es a las 05:00 UTC", () => {
            expect(inicioDelDiaEnChetumal("2026-11-03")).toEqual(new Date("2026-11-03T05:00:00.000Z"));
            expect(inicioDelDiaEnChetumal("2027-01-01")).toEqual(new Date("2027-01-01T05:00:00.000Z"));
        });

        it("es el primer instante de esa fecha en Chetumal", () => {
            const inicio = inicioDelDiaEnChetumal("2026-11-03");
            expect(fechaEnChetumal(inicio)).toBe("2026-11-03");
            expect(fechaEnChetumal(new Date(inicio.getTime() - 1))).toBe("2026-11-02");
        });
    });

    describe("fecha límite guardada como medianoche del servidor", () => {
        it.each([
            ["2026-11-10T00:00:00.000Z", "2026-11-10"], // servidor en UTC (Vercel)
            ["2026-11-10T05:00:00.000Z", "2026-11-10"], // servidor en Chetumal
            ["2026-11-10T06:00:00.000Z", "2026-11-10"], // servidor en Ciudad de México
        ])("%s se lee como %s", (instante, fecha) => {
            expect(fechaGuardadaComoCalendario(new Date(instante))).toBe(fecha);
        });

        it("instanteDeFechaGuardada marca el corte para comparar en la base", () => {
            const corte = instanteDeFechaGuardada("2026-11-03");
            expect(corte).toEqual(new Date("2026-11-03T00:00:00.000Z"));
            expect(new Date("2026-11-02T05:00:00.000Z") < corte).toBe(true);
            expect(new Date("2026-11-03T00:00:00.000Z") < corte).toBe(false);
        });
    });

    it("formatea una fecha de calendario en español sin correrla de día", () => {
        expect(formatearFechaCalendario("2026-11-03")).toBe("3 de noviembre de 2026");
        expect(formatearFechaCalendario("2027-01-01")).toBe("1 de enero de 2027");
    });

    describe("esFechaCalendario", () => {
        it.each(["2026-11-03", "2028-02-29", "2026-12-31"])("acepta %s", (fecha) => {
            expect(esFechaCalendario(fecha)).toBe(true);
        });

        it.each(["2026-02-29", "2026-02-30", "2026-04-31", "2026-13-01", "2026-00-10", "2026-06-00", "3/11/2026", ""])(
            "rechaza %s",
            (fecha) => {
                expect(esFechaCalendario(fecha)).toBe(false);
            },
        );
    });

    describe("finDelDiaEnChetumal", () => {
        it("es las 23:59:59.999 de Chetumal (04:59:59.999 UTC del día siguiente)", () => {
            expect(finDelDiaEnChetumal("2026-11-10")).toEqual(new Date("2026-11-11T04:59:59.999Z"));
            expect(finDelDiaEnChetumal("2026-12-31")).toEqual(new Date("2027-01-01T04:59:59.999Z"));
        });

        it("es el último instante de esa fecha en Chetumal", () => {
            const fin = finDelDiaEnChetumal("2026-11-10");
            expect(fechaEnChetumal(fin)).toBe("2026-11-10");
            expect(fechaEnChetumal(new Date(fin.getTime() + 1))).toBe("2026-11-11");
        });
    });

    describe("RN-GEN-04 mínimo mañana en fecha de Chetumal", () => {
        afterEach(() => {
            vi.useRealTimers();
        });

        it("a las 20:00 de Chetumal, mañana es el día siguiente de Chetumal aunque en UTC ya sea otro día", () => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date("2026-11-04T01:00:00.000Z")); // 3 nov, 20:00 en Chetumal
            expect(hoyEnChetumal()).toBe("2026-11-03");
            expect(mananaEnChetumal()).toBe("2026-11-04");
        });

        it("a las 00:00 de Chetumal cambia el día", () => {
            expect(mananaEnChetumal(new Date("2026-11-04T04:59:59.999Z"))).toBe("2026-11-04");
            expect(mananaEnChetumal(new Date("2026-11-04T05:00:00.000Z"))).toBe("2026-11-05");
        });

        it("el año en curso es el de Chetumal en Nochevieja", () => {
            expect(anioEnChetumal(new Date("2027-01-01T04:59:59.999Z"))).toBe(2026);
            expect(anioEnChetumal(new Date("2027-01-01T05:00:00.000Z"))).toBe(2027);
        });
    });

    describe.each(FECHA_LIMITE_GUARDADA)("RN-VAC-04 fecha límite guardada a las %s", (_variante, fechaLimite) => {
        afterEach(() => {
            vi.useRealTimers();
        });

        it.each([
            ["a las 19:00 de Chetumal del día anterior", "recibe postulaciones", DIA_ANTERIOR_19_00, true],
            ["a las 23:59 de Chetumal del día límite", "recibe postulaciones", DIA_LIMITE_23_59, true],
            ["en el último milisegundo del día límite", "recibe postulaciones", DIA_LIMITE_23_59_59, true],
            ["a las 00:00 de Chetumal del día siguiente", "ya no recibe postulaciones", DIA_SIGUIENTE_00_00, false],
        ])("%s %s", (_momento, _resultado, ahora, vigente) => {
            vi.useFakeTimers();
            vi.setSystemTime(ahora);
            expect(fechaLimiteVigente(fechaLimite)).toBe(vigente);
            // El corte para Prisma (`fecha_limite >= corte`) decide lo mismo que la regla.
            expect(fechaLimite.getTime() >= corteFechaLimiteVigente().getTime()).toBe(vigente);
        });

        it("se lee y se muestra como el 10 de noviembre", () => {
            expect(fechaGuardadaComoCalendario(fechaLimite)).toBe("2026-11-10");
            expect(formatearFechaGuardada(fechaLimite)).toBe("10 de noviembre de 2026");
        });
    });

    it("RN-VAC-04 sin fecha límite siempre está vigente", () => {
        expect(fechaLimiteVigente(null, DIA_SIGUIENTE_00_00)).toBe(true);
        expect(fechaLimiteVigente(undefined, DIA_SIGUIENTE_00_00)).toBe(true);
    });

    it("RN-VAC-04 acepta la fecha límite como texto ISO (props serializadas)", () => {
        expect(fechaLimiteVigente("2026-11-10T00:00:00.000Z", DIA_LIMITE_23_59)).toBe(true);
        expect(fechaLimiteVigente("2026-11-10T00:00:00.000Z", DIA_SIGUIENTE_00_00)).toBe(false);
    });

    describe("RN-GEN-04 fecha de calendario frente a instante", () => {
        const medianocheUTC = new Date("2026-11-10T00:00:00.000Z");

        it("una fecha de calendario guardada a las 00:00Z se muestra con su fecha, no con la de Chetumal", () => {
            expect(formatearFechaGuardada(medianocheUTC)).toBe("10 de noviembre de 2026");
            expect(formatearFechaGuardada(medianocheUTC, "corta")).toBe("10 nov 2026");
            expect(formatearFechaGuardada(medianocheUTC, "numerica")).toBe("10/11/2026");
        });

        it("el mismo valor como instante es el 9 de noviembre a las 19:00 en Chetumal", () => {
            expect(formatearInstante(medianocheUTC)).toBe("9 de noviembre de 2026");
            expect(formatearInstante(medianocheUTC, "hora")).toBe("19:00");
            expect(formatearInstante(medianocheUTC, "fechaHora")).toBe("9 nov 2026, 19:00");
        });

        it("experiencias y proyectos guardados a las 12:00Z se muestran con su mes", () => {
            expect(formatearFechaGuardada(new Date("2025-09-01T12:00:00.000Z"), "mesAnio")).toBe("sep 2025");
            expect(formatearFechaGuardada("2025-09-01", "mesAnio")).toBe("sep 2025");
        });
    });

    describe("RN-GEN-04 formato de instantes en hora de Chetumal", () => {
        const instante = new Date("2026-09-03T19:05:00.000Z"); // 3 sep, 14:05 en Chetumal

        it.each([
            ["larga", "3 de septiembre de 2026"],
            ["corta", "3 sep 2026"],
            ["numerica", "3/9/2026"],
            ["diaMes", "3 sep"],
            ["diaMesLargo", "3 de septiembre"],
            ["mesAnio", "sep 2026"],
            ["hora", "14:05"],
            ["diaMesHora", "3 sep, 14:05"],
            ["fechaHora", "3 sep 2026, 14:05"],
        ] as const)("%s → %s", (formato, esperado) => {
            expect(formatearInstante(instante, formato)).toBe(esperado);
        });

        it("acepta texto ISO y milisegundos", () => {
            expect(formatearInstante(instante.toISOString(), "hora")).toBe("14:05");
            expect(formatearInstante(instante.getTime(), "hora")).toBe("14:05");
        });

        it("una entrada inválida da texto vacío en lugar de «Invalid Date»", () => {
            expect(formatearInstante("no es fecha")).toBe("");
            expect(formatearFechaGuardada(Number.NaN)).toBe("");
        });
    });

    describe("RN-GEN-04 la zona del servidor no cambia el resultado", () => {
        beforeEach(() => {
            vi.useFakeTimers();
            vi.setSystemTime(DIA_ANTERIOR_19_00);
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it("a las 19:00 de Chetumal, hoy sigue siendo el 9 aunque en UTC ya sea el 10", () => {
            expect(hoyEnChetumal()).toBe("2026-11-09");
            expect(corteFechaLimiteVigente()).toEqual(new Date("2026-11-09T00:00:00.000Z"));
            expect(formatearInstante(new Date())).toBe("9 de noviembre de 2026");
        });
    });
});
