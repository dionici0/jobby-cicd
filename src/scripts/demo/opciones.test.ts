import { describe, expect, it } from "vitest";
import { leerOpciones, revisarDestino } from "./opciones";
import { armarCuentas, correoFinal } from "./cuentas";

const LOCAL = "postgresql://postgres@127.0.0.1:55433/joby_test_demo14";
const REMOTA = "postgresql://joby:secreta@ep-ejemplo.neon.tech/neondb?sslmode=require";

describe("siembra de demostración · opciones y base", () => {
    it("lee las opciones y rechaza las desconocidas o sin valor", () => {
        expect(leerOpciones(["--produccion", "--confirmar", "neondb", "--reemplazar"])).toMatchObject({ produccion: true, confirmar: "neondb", reemplazar: true });
        expect(() => leerOpciones(["--borrar-todo"])).toThrow("Opción desconocida");
        expect(() => leerOpciones(["--cuentas"])).toThrow("Falta el valor de --cuentas");
        expect(leerOpciones(["--quitar"])).toMatchObject({ quitar: true, reemplazar: false });
        expect(() => leerOpciones(["--quitar", "--reemplazar"])).toThrow("no los dos");
    });

    it("sin --produccion solo acepta una base de esta computadora", () => {
        expect(revisarDestino({ produccion: false, confirmar: null }, LOCAL)).toEqual({ ok: true, base: "joby_test_demo14", local: true });
        const remota = revisarDestino({ produccion: false, confirmar: null }, REMOTA);
        expect(remota.ok).toBe(false);
        if (!remota.ok) {
            expect(remota.mensaje).toContain("--produccion --confirmar neondb");
            expect(remota.mensaje).not.toContain("secreta");
        }
    });

    it("con --produccion pide confirmar el nombre exacto de la base", () => {
        expect(revisarDestino({ produccion: true, confirmar: "otra" }, REMOTA).ok).toBe(false);
        expect(revisarDestino({ produccion: true, confirmar: null }, REMOTA).ok).toBe(false);
        expect(revisarDestino({ produccion: true, confirmar: "neondb" }, REMOTA)).toEqual({ ok: true, base: "neondb", local: false });
        expect(revisarDestino({ produccion: false, confirmar: null }, "no es url").ok).toBe(false);
    });
});

describe("siembra de demostración · cuentas para exponer", () => {
    it("por omisión usa los correos inventados y una contraseña al azar para cada una", () => {
        const cuentas = armarCuentas();
        expect(cuentas.estudiante1.correo).toBe("ximena.canul@alumnos-demo.invalid");
        expect(cuentas.empresa1.correo).toBe("talento@nodocaribe-demo.invalid");
        expect(cuentas.admin.correo.endsWith(".invalid")).toBe(true);
        expect(cuentas.empresa2.passwordGenerada).toBe(true);
        expect(cuentas.empresa2.password.length).toBeGreaterThanOrEqual(16);
        expect(new Set([cuentas.admin.password, cuentas.empresa1.password, cuentas.estudiante2.password]).size).toBe(3);
    });

    it("el archivo de cuentas cambia correos y contraseñas, y valida lo que trae", () => {
        const cuentas = armarCuentas({ admin: { correo: "Vinculacion@Ejemplo.MX", nombre: "Ana", apellidoPaterno: "Pech" }, estudiante2: { correo: "diego@ejemplo.mx", password: "una-clave-larga" } });
        expect(cuentas.admin).toMatchObject({ correo: "vinculacion@ejemplo.mx", nombre: "Ana", apellidoPaterno: "Pech", apellidoMaterno: null });
        expect(cuentas.estudiante2).toMatchObject({ correo: "diego@ejemplo.mx", password: "una-clave-larga", passwordGenerada: false });
        expect(correoFinal(cuentas, { correo: "diego.pech@alumnos-demo.invalid", demo: "estudiante2" })).toBe("diego@ejemplo.mx");
        expect(correoFinal(cuentas, { correo: "andrea.medina@alumnos-demo.invalid" })).toBe("andrea.medina@alumnos-demo.invalid");
        expect(() => armarCuentas({ empresa1: { correo: "no es correo" } })).toThrow("empresa1.correo");
        expect(() => armarCuentas({ empresa1: { correo: "a@b.mx", password: "corta" } })).toThrow("8 caracteres");
        expect(() => armarCuentas({ otra: {} })).toThrow("no es válido");
        expect(() => armarCuentas({ empresa1: { correo: "a@b.mx" }, empresa2: { correo: "a@b.mx" } })).toThrow("mismo correo");
    });
});
