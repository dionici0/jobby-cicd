"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { strings } from "../strings";

const t = strings.es.vacantes;

/** Búsqueda del catálogo: espera a que dejes de escribir y cambia `q` en la URL, de vuelta a la página 1. */
export function BuscadorVacantes({ inicial }: { inicial: string }) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [texto, setTexto] = useState(inicial);
    const buscado = useDebouncedValue(texto.trim(), 350);
    const ultimoBuscado = useRef(inicial);

    useEffect(() => {
        if (buscado === ultimoBuscado.current) return;
        ultimoBuscado.current = buscado;
        const params = new URLSearchParams(searchParams.toString());
        if (buscado) params.set("q", buscado);
        else params.delete("q");
        params.delete("page");
        const consulta = params.toString();
        router.replace(consulta ? `${pathname}?${consulta}` : pathname);
    }, [buscado, pathname, router, searchParams]);

    return (
        <div className="flex-1 flex items-center gap-2 h-11 px-3 rounded-xl border border-border bg-card focus-within:ring-2 focus-within:ring-primary/30">
            <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />
            <input
                type="search"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={t.buscar}
                aria-label={t.buscar}
                enterKeyHint="search"
                className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            {texto && (
                <button type="button" onClick={() => setTexto("")} aria-label={t.limpiar} className="m-press text-muted-foreground">
                    <X className="w-4 h-4" />
                </button>
            )}
        </div>
    );
}
