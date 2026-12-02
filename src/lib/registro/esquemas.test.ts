import { describe, expect, it } from "vitest";
import {
    correoSchema,
    describirErroresRegistro,
    normalizarCorreo,
    registroEmpresaSchema,
    estatusAcademicoSchema,
    MENSAJE_MATRICULAS_DISTINTAS,
    registroEstudianteSchema,
} from "./esquemas";

const estudiante = (cambios: Record<string, unknown> = {}) => ({
    correo: "ana@utchetumal.edu.mx", password: "Segura123", nombre: "Ana", apellidoPaterno: "Pérez",
    matricula: "2300012345", matriculaConfirmacion: "2300012345", carreraId: "4", estatus_academico: "ACTIVO", periodo_academico: "3",
    aceptaTerminos: true, aceptaNotificacionesEmpleo: true, ...cambios,
});

const empresa = (cambios: Record<string, unknown> = {}) => ({
    correo: "rh@acme.com", password: "Segura123", nombre_comercial: "Acme", rfc: "",
    nombre: "Luis", apellidoPaterno: "Can", cargo_contacto: "RH", aceptaTerminos: true, ...cambios,
});

function mensajes(resultado: { success: boolean; error?: { issues: { message: string }[] } }) {
    return resultado.error?.issues.map((issue) => issue.message) ?? [];
}

describe("correo del registro", () => {
    it("RN-CTA-07 guarda el correo sin espacios y en minúsculas", () => {
        expect(correoSchema.parse("  RH@Acme.COM ")).toBe("rh@acme.com");
        expect(normalizarCorreo(" Ana@UTChetumal.edu.mx ")).toBe("ana@utchetumal.edu.mx");
    });

    it("RN-CTA-07 rechaza un correo sin @ o con espacios intermedios", () => {
        expect(correoSchema.safeParse("negocio.gmail.com").success).toBe(false);
        expect(correoSchema.safeParse("ana perez@gmail.com").success).toBe(false);
    });

    it.each(["rh@acme.com", "negocio@gmail.com", "contacto@hotelxcaret.com.mx"])(
        "RN-CTA-02 RN-EMP-02 la empresa se registra con %s",
        (correo) => {
            expect(registroEmpresaSchema.safeParse(empresa({ correo })).success).toBe(true);
        },
    );

    it("RN-CTA-01 el estudiante sigue necesitando @utchetumal.edu.mx", () => {
        const resultado = registroEstudianteSchema.safeParse(estudiante({ correo: "ana@gmail.com" }));
        expect(mensajes(resultado)).toEqual(["Debes usar tu correo institucional @utchetumal.edu.mx."]);
    });
});

describe("registroEstudianteSchema", () => {
    it("RN-CTA-07 acepta un registro completo y normaliza el correo", () => {
        const resultado = registroEstudianteSchema.parse(estudiante({ correo: " Ana@UTChetumal.edu.mx" }));
        expect(resultado.correo).toBe("ana@utchetumal.edu.mx");
    });

    it.each([
        ["contraseña de 1 carácter", { password: "a" }, "La contraseña debe tener al menos 8 caracteres"],
        ["matrícula de 3 dígitos", { matricula: "123", matriculaConfirmacion: "123" }, "La matrícula debe tener exactamente 10 números"],
        ["matrícula con letras", { matricula: "23000A2345" }, "La matrícula debe tener exactamente 10 números"],
        ["estatus INACTIVO, que ya no existe (RN-CTA-21)", { estatus_academico: "INACTIVO" }, "Selecciona un estatus académico válido"],
        ["RN-CTA-20 sin confirmar la matrícula", { matriculaConfirmacion: undefined }, "Confirma tu matrícula"],
        ["RN-CTA-20 una confirmación distinta de la matrícula", { matriculaConfirmacion: "2300012354" }, MENSAJE_MATRICULAS_DISTINTAS],
        ["nombre vacío", { nombre: " " }, "Tu nombre es requerido"],
        ["sin apellido paterno", { apellidoPaterno: undefined }, "Tu apellido paterno es requerido"],
        ["carrera inválida", { carreraId: "abc" }, "Selecciona tu carrera"],
        ["sin carrera", { carreraId: "" }, "Selecciona tu carrera"],
        ["ACTIVO sin cuatrimestre", { periodo_academico: "" }, "Selecciona en qué cuatrimestre estás"],
        ["cuatrimestre fuera de rango", { periodo_academico: "12" }, "Selecciona en qué cuatrimestre estás"],
        ["sin aceptar términos", { aceptaTerminos: false }, "Debes aceptar el Aviso de Privacidad y Términos para crear tu cuenta"],
    ])("RN-CTA-07 rechaza %s", (_caso, cambio, mensaje) => {
        const resultado = registroEstudianteSchema.safeParse(estudiante(cambio));
        expect(resultado.success).toBe(false);
        expect(mensajes(resultado)).toContain(mensaje);
    });

    it("RN-CTA-07 un egresado no necesita cuatrimestre", () => {
        const resultado = registroEstudianteSchema.safeParse(estudiante({ estatus_academico: "EGRESADO", periodo_academico: undefined }));
        expect(resultado.success).toBe(true);
    });

    it("RN-CTA-06 descarta correoAnterior al validar", () => {
        const resultado = registroEstudianteSchema.parse(estudiante({ correoAnterior: "otra@utchetumal.edu.mx" }));
        expect(resultado).not.toHaveProperty("correoAnterior");
    });
});

describe("registroEmpresaSchema", () => {
    it("RN-CTA-07 acepta el RFC vacío o válido y lo pasa a mayúsculas", () => {
        expect(registroEmpresaSchema.parse(empresa()).rfc).toBe("");
        expect(registroEmpresaSchema.parse(empresa({ rfc: undefined })).rfc).toBeUndefined();
        expect(registroEmpresaSchema.parse(empresa({ rfc: " aaa010101aaa " })).rfc).toBe("AAA010101AAA");
    });

    it.each([
        ["RFC con formato inválido", { rfc: "RFC" }, "RFC inválido (Ej: XAXX010101000)"],
        ["contraseña corta", { password: "1234567" }, "La contraseña debe tener al menos 8 caracteres"],
        ["sin nombre comercial", { nombre_comercial: "" }, "El nombre comercial es requerido"],
        ["sin cargo", { cargo_contacto: undefined }, "El cargo es requerido"],
        ["sin aceptar términos", { aceptaTerminos: false }, "La empresa debe aceptar el Aviso de Privacidad y los Términos del Servicio"],
    ])("RN-CTA-07 rechaza %s", (_caso, cambio, mensaje) => {
        const resultado = registroEmpresaSchema.safeParse(empresa(cambio));
        expect(resultado.success).toBe(false);
        expect(mensajes(resultado)).toContain(mensaje);
    });
});

describe("describirErroresRegistro", () => {
    it("RN-CTA-07 dice en español todo lo que falta, sin repetir", () => {
        const resultado = registroEstudianteSchema.safeParse({ correo: "ana@utchetumal.edu.mx", password: "a", matricula: "123" });
        expect(resultado.success).toBe(false);
        const texto = describirErroresRegistro(resultado.error!);
        expect(texto).toMatch(/^Revisa los datos del registro: /);
        expect(texto).toContain("La contraseña debe tener al menos 8 caracteres");
        expect(texto).toContain("La matrícula debe tener exactamente 10 números");
        expect(texto).toContain("Tu nombre es requerido");
        expect(texto).not.toMatch(/Invalid|expected/);
    });
});

describe("estatus académico en Configuración (RN-CTA-21)", () => {
    it("RN-CTA-21 un estudiante Activo indica su cuatrimestre, del 1 al 11", () => {
        expect(estatusAcademicoSchema.safeParse({ estatus_academico: "ACTIVO", periodo_academico: "6" }).success).toBe(true);
        expect(estatusAcademicoSchema.safeParse({ estatus_academico: "ACTIVO", periodo_academico: "12" }).success).toBe(false);
        expect(estatusAcademicoSchema.safeParse({ estatus_academico: "ACTIVO" }).success).toBe(false);
    });

    it("RN-CTA-21 un egresado no indica cuatrimestre", () => {
        expect(estatusAcademicoSchema.safeParse({ estatus_academico: "EGRESADO" }).success).toBe(true);
    });

    it("RN-CTA-21 Inactivo ya no es un estatus", () => {
        expect(estatusAcademicoSchema.safeParse({ estatus_academico: "INACTIVO" }).success).toBe(false);
    });
});
