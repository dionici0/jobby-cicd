import { describe, expect, it } from "vitest";
import { autorDelReporte, type ReporteConAutor } from "./autorReporte";

const usuario = (id: number, estadoCuenta = "ACTIVA") => ({ id, correo: `cuenta${id}@example.test`, estadoCuenta });
const estudiante = (estadoCuenta = "ACTIVA") => ({ id: 3, nombre: "Ana", apellidoPaterno: "Paz", usuario: usuario(30, estadoCuenta) });
const empresa = (estatus_verificacion = "APROBADA", estadoCuenta = "ACTIVA") => ({
    id: 4, nombre_comercial: "Hotel Caribe", estatus_verificacion, usuario: usuario(40, estadoCuenta),
});
const perfil = (dueno: { estudiante?: object; empresa?: object }) => ({ estudiante: null, empresa: null, ...dueno });

function reporte(tipoDestino: string, relaciones: object): ReporteConAutor {
    return {
        id: 1, tipoDestino, publicacion: null, comentario: null, perfilReportado: null, testimonio: null, publicacionGrupo: null,
        ...relaciones,
    } as unknown as ReporteConAutor;
}

describe("autorDelReporte (DEC-096)", () => {
    it("la publicación de un estudiante: su cuenta, su ficha y la clave para contar reportes previos", () => {
        expect(autorDelReporte(reporte("PUBLICACION", { publicacion: { autorPerfil: perfil({ estudiante: estudiante() }), empresa: null } }))).toEqual({
            tipo: "ESTUDIANTE", usuarioId: 30, correo: "cuenta30@example.test", nombre: "Ana Paz",
            estudianteId: 3, empresaId: null, clave: "E:3", fichaAdmin: "/admin/estudiantes/3", estado: "ACTIVA",
        });
    });

    it("una publicación corporativa sin perfil de autor es de su empresa", () => {
        const autor = autorDelReporte(reporte("PUBLICACION", { publicacion: { autorPerfil: null, empresa: empresa() } }));
        expect(autor).toMatchObject({ tipo: "EMPRESA", usuarioId: 40, empresaId: 4, clave: "C:4", fichaAdmin: "/admin/empresas/4" });
    });

    it.each([
        { destino: "COMENTARIO", relaciones: { comentario: { autorPerfil: perfil({ empresa: empresa() }) } }, tipo: "EMPRESA" },
        { destino: "GRUPO_PUBLICACION", relaciones: { publicacionGrupo: { autorPerfil: perfil({ estudiante: estudiante() }) } }, tipo: "ESTUDIANTE" },
        { destino: "PERFIL_EMPRESA", relaciones: { perfilReportado: perfil({ empresa: empresa() }) }, tipo: "EMPRESA" },
        { destino: "PERFIL_ESTUDIANTE", relaciones: { perfilReportado: perfil({ estudiante: estudiante() }) }, tipo: "ESTUDIANTE" },
        { destino: "TESTIMONIO_EMPRESA", relaciones: { testimonio: { estudiante: estudiante() } }, tipo: "ESTUDIANTE" },
    ])("$destino → autor $tipo", ({ destino, relaciones, tipo }) => {
        expect(autorDelReporte(reporte(destino, relaciones))?.tipo).toBe(tipo);
    });

    it("RN-CTA-19 si la cuenta del autor se borró, no hay autor", () => {
        expect(autorDelReporte(reporte("COMENTARIO", { comentario: { autorPerfil: null } }))).toBeNull();
        expect(autorDelReporte(reporte("PUBLICACION", { publicacion: { autorPerfil: null, empresa: null } }))).toBeNull();
    });

    it.each([
        { caso: "empresa suspendida", autor: perfil({ empresa: empresa("SUSPENDIDA") }), estado: "SUSPENDIDA" },
        { caso: "empresa desactivada", autor: perfil({ empresa: empresa("APROBADA", "DESACTIVADA") }), estado: "DESACTIVADA" },
        { caso: "estudiante desactivado", autor: perfil({ estudiante: estudiante("DESACTIVADA") }), estado: "DESACTIVADA" },
        { caso: "estudiante con baja solicitada", autor: perfil({ estudiante: estudiante("BAJA_SOLICITADA") }), estado: "OTRA" },
    ])("el estado de la cuenta: $caso", ({ autor, estado }) => {
        expect(autorDelReporte(reporte("PERFIL_EMPRESA", { perfilReportado: autor }))?.estado).toBe(estado);
    });
});
