/*
 * Los PDF de la siembra: el CV de cada estudiante, hecho con la misma plantilla que «Generar CV» de la app, y la
 * Constancia de Situación Fiscal de cada empresa, que es un documento de demostración y lo dice en cada página.
 */

import React from "react";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { PlantillaCV, type CVData } from "@/lib/pdf/PlantillaCV";
import type { EmpresaDemo } from "./datos/empresas";

/** Los colores de acento que ofrece el constructor de CV; cada estudiante usa uno. */
const ACENTOS = ["#0F766E", "#1D4ED8", "#5B21B6", "#B45309", "#BE123C", "#047857"];

export async function cvEnPdf(datos: CVData, indice: number): Promise<Buffer> {
    const plantilla = React.createElement(PlantillaCV, {
        data: datos,
        accentColor: ACENTOS[indice % ACENTOS.length],
        showPhoto: Boolean(datos.foto_perfil_url),
        templateInfo: { base: indice % 2 === 0 ? "moderno" : "minimalista", variante: "classic" },
    });
    return renderToBuffer(plantilla as Parameters<typeof renderToBuffer>[0]);
}

const estilos = StyleSheet.create({
    pagina: { padding: 48, fontSize: 11, fontFamily: "Helvetica", color: "#111827" },
    aviso: { backgroundColor: "#FEF3C7", color: "#92400E", padding: 10, marginBottom: 24, fontSize: 10, fontFamily: "Helvetica-Bold", textAlign: "center" },
    titulo: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 4 },
    subtitulo: { fontSize: 10, color: "#6B7280", marginBottom: 24 },
    fila: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#E5E7EB", paddingVertical: 6 },
    etiqueta: { width: 170, color: "#6B7280" },
    pie: { position: "absolute", bottom: 32, left: 48, right: 48, fontSize: 8, color: "#9CA3AF", textAlign: "center" },
});

/** La CSF de demostración de una empresa inventada, en base64 (como la guarda la app). */
export async function constanciaDemo(empresa: EmpresaDemo, emitida: Date): Promise<string> {
    const fila = (etiqueta: string, valor: string) =>
        React.createElement(View, { style: estilos.fila, key: etiqueta },
            React.createElement(Text, { style: estilos.etiqueta }, etiqueta),
            React.createElement(Text, null, valor));
    const aviso = "DOCUMENTO DE DEMOSTRACIÓN: NO ES UNA CONSTANCIA DEL SAT. La empresa y sus datos son inventados.";
    const documento = React.createElement(Document, { title: `Constancia de demostración - ${empresa.rfc}` },
        React.createElement(Page, { size: "LETTER", style: estilos.pagina },
            React.createElement(Text, { style: estilos.aviso }, aviso),
            React.createElement(Text, { style: estilos.titulo }, "Constancia de Situación Fiscal (demostración)"),
            React.createElement(Text, { style: estilos.subtitulo }, "Generada por la siembra de demostración de Joby"),
            fila("RFC", empresa.rfc),
            fila("Denominación o razón social", empresa.razon_social),
            fila("Nombre comercial", empresa.nombre_comercial),
            fila("Actividad económica", empresa.giro),
            fila("Domicilio fiscal", `${empresa.municipio}, ${empresa.estado}`),
            fila("Fecha de emisión", emitida.toISOString().slice(0, 10)),
            React.createElement(Text, { style: estilos.pie, fixed: true }, aviso)));
    return (await renderToBuffer(documento)).toString("base64");
}
