import { describe, expect, it } from "vitest";
import { aCasosModeracion } from "./casosModeracion";

const fecha = new Date("2026-12-02T16:00:00.000Z");
const ana = { id: 3, nombre: "Ana", apellidoPaterno: "Paz", usuario: { id: 30, correo: "al@utchetumal.edu.mx", estadoCuenta: "ACTIVA" } };
const luis = { id: 5, nombre: "Luis", apellidoPaterno: "Chi", usuario: { id: 50, correo: "luis@utchetumal.edu.mx", estadoCuenta: "ACTIVA" } };

function reporte(id: number, autor: object | null, estatus = "PENDIENTE", extra: object = {}) {
    return {
        id, tipoDestino: "COMENTARIO", tipo: "ACOSO", motivoExplicacion: null, estatus, createdAt: fecha,
        publicacion: null, perfilReportado: null, testimonio: null, publicacionGrupo: null,
        comentario: { autorPerfil: autor ? { estudiante: autor, empresa: null } : null },
        evidencia: { contenidoTexto: `Comentario ${id}`, capturadoEnServidorAt: fecha },
        eventos: [], ...extra,
    };
}

describe("aCasosModeracion (DEC-096)", () => {
    it("cuenta los demás reportes sobre el mismo autor y cuántos terminaron con medida", () => {
        const casos = aCasosModeracion([
            reporte(1, ana),
            reporte(2, ana, "RESUELTO_SANCIONADO"),
            reporte(3, ana, "DESCARTADO"),
            reporte(4, luis),
        ] as never);

        expect(casos[0].autor).toMatchObject({ nombre: "Ana Paz", otrosReportes: 2, otrosConMedida: 1 });
        expect(casos[1].autor).toMatchObject({ otrosReportes: 2, otrosConMedida: 0 });
        expect(casos[3].autor).toMatchObject({ nombre: "Luis Chi", otrosReportes: 0, otrosConMedida: 0 });
    });

    it("al navegador no llegan el correo del autor ni la copia interna del reporte", () => {
        const [caso] = aCasosModeracion([reporte(1, ana, "PENDIENTE", { evidencia: { contenidoTexto: "x", capturadoEnServidorAt: fecha, metadatosSnapshot: { autorNombre: "Ana" } } })] as never);

        expect(JSON.stringify(caso)).not.toContain("al@utchetumal.edu.mx");
        expect(JSON.stringify(caso)).not.toContain("metadatosSnapshot");
        expect(caso.autor).toEqual({
            nombre: "Ana Paz", tipo: "ESTUDIANTE", fichaAdmin: "/admin/estudiantes/3", estado: "ACTIVA", otrosReportes: 0, otrosConMedida: 0,
        });
    });

    it("HZ-36 de quien resolvió solo su nombre; las fechas salen como texto", () => {
        const [caso] = aCasosModeracion([reporte(1, ana, "DESCARTADO", {
            eventos: [{ id: 9, accion: "DESCARTE", motivoResolucion: "Sin falta", createdAt: fecha, admin: { nombre: "Rosa", apellidoPaterno: "Díaz" } }],
        })] as never);

        expect(caso.eventos).toEqual([{ id: 9, accion: "DESCARTE", motivoResolucion: "Sin falta", createdAt: fecha.toISOString(), admin: "Rosa Díaz" }]);
        expect(caso.createdAt).toBe(fecha.toISOString());
    });

    it("sin autor: no hay caso de reincidencia y solo se puede descartar u ocultar", () => {
        const [caso] = aCasosModeracion([reporte(1, null)] as never);
        expect(caso.autor).toBeNull();
        expect(caso.medidas).toEqual(["DESCARTE", "OCULTAR_CONTENIDO"]);
    });
});
