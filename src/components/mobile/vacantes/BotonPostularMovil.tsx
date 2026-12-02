"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import type { TipoContrato } from "@prisma/client";
import { Button } from "@/components/ui/button";
import ModalPostulacion from "@/components/ModalPostulacion";
import { strings } from "../strings";

interface Props {
    vacanteId: number;
    vacanteTitulo: string;
    empresaNombre: string;
    tipoContrato: TipoContrato;
    tieneCVPerfil: boolean;
}

/**
 * DEC-095: en la app se postula con el mismo modal y la misma acción que en la web (RN-POS-02, RN-POS-04, RN-POS-05,
 * RN-POS-16): elegir el CV, el aviso de estadía con su casilla y el tope de 4 MB (HZ-113). Al enviar, la app muestra
 * su pantalla de confirmación. El modal va en un portal, como en «Mis postulaciones» de la web: la barra fija de la
 * vacante tiene `backdrop-filter`, que haría que el `fixed` del modal se midiera contra la barra y no contra la pantalla.
 */
export function BotonPostularMovil({ vacanteId, vacanteTitulo, empresaNombre, tipoContrato, tieneCVPerfil }: Props) {
    const router = useRouter();
    const [abierto, setAbierto] = useState(false);
    return (
        <>
            <Button type="button" onClick={() => setAbierto(true)} className="w-full h-12 rounded-xl font-bold text-sm gap-2">
                <Send className="w-4 h-4" aria-hidden />
                {strings.es.vacantes.postularme}
            </Button>
            {abierto && createPortal(
                <ModalPostulacion
                    vacanteId={vacanteId}
                    vacanteTitulo={vacanteTitulo}
                    empresaNombre={empresaNombre}
                    tipoContrato={tipoContrato}
                    tieneCVPerfil={tieneCVPerfil}
                    onClose={() => setAbierto(false)}
                    onSuccess={() => router.push("/m/postulaciones/enviada")}
                />,
                document.body,
            )}
        </>
    );
}
