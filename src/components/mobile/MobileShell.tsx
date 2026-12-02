"use client";

import type { ReactNode } from "react";
import { MobileBottomNav } from "./MobileBottomNav";

interface MobileShellProps {
    children: ReactNode;
    /** Interruptores del chat y la comunidad (RN-GEN-01). */
    funciones?: { chat: boolean; comunidad: boolean };
}

/**
 * Shell principal de la app móvil.
 *
 * Renderiza el contenido + navbar inferior fija. Las páginas individuales
 * pueden incluir su propio `<MobileHeader>` arriba según lo necesiten.
 *
 * `m-shell` centra la app (máx. 480 px) y el padding-bottom del contenido lo
 * provee la clase `m-page`, para que nunca quede tapado por la navbar fija
 * (`m-bottom-nav`). Las tres están en globals.css (HZ-135).
 */
export function MobileShell({ children, funciones }: MobileShellProps) {
    return (
        <div className="m-shell m-no-tap-highlight">
            <div className="flex-1 flex flex-col">{children}</div>
            <MobileBottomNav funciones={funciones} />
        </div>
    );
}
