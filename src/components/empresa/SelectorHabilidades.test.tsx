// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SelectorHabilidades from "./SelectorHabilidades";
import { NOMBRES_CATALOGO } from "@/lib/habilidades";

const PLACEHOLDER = "Ej: React, Cocina Mexicana...";
const OPCIONES = [...NOMBRES_CATALOGO, "Contabilidad fiscal"];

describe("SelectorHabilidades (DEC-089)", () => {
  it("DEC-089 lo que está en el catálogo se agrega con su forma correcta, aunque se escriba distinto", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SelectorHabilidades habilidades={[]} onChange={onChange} opciones={OPCIONES} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "nodejs{Enter}");

    expect(onChange).toHaveBeenCalledWith(["Node.js"]);
  });

  it("DEC-089 lo que no está en el catálogo se agrega como se escribió (HZ-123: sin perder mayúsculas)", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SelectorHabilidades habilidades={[]} onChange={onChange} opciones={OPCIONES} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "iOS Avanzado{Enter}");

    expect(onChange).toHaveBeenCalledWith(["iOS Avanzado"]);
  });

  it("DEC-089 no agrega una variante de la que ya está", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SelectorHabilidades habilidades={["React"]} onChange={onChange} opciones={OPCIONES} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "react.js{Enter}");

    expect(onChange).not.toHaveBeenCalled();
  });

  it("DEC-089 sugiere por variante y por alias, y la sugerencia se agrega con su forma correcta", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SelectorHabilidades habilidades={[]} onChange={onChange} opciones={OPCIONES} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "reposteria");
    await user.click(screen.getByText("Repostería", { exact: false }));

    expect(onChange).toHaveBeenCalledWith(["Repostería"]);
  });

  it("respeta el límite de 15 habilidades", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const quince = Array.from({ length: 15 }, (_, i) => `Hab${i}`);
    render(<SelectorHabilidades habilidades={quince} onChange={onChange} opciones={OPCIONES} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "Nueva{Enter}");

    expect(onChange).not.toHaveBeenCalled();
  });

  it("quita una habilidad existente", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SelectorHabilidades habilidades={["React", "Node.js"]} onChange={onChange} opciones={OPCIONES} />);

    await user.click(screen.getByLabelText("Quitar React"));

    expect(onChange).toHaveBeenCalledWith(["Node.js"]);
  });
});
