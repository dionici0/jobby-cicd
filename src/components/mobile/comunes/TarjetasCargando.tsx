/** Esqueleto de una lista de tarjetas mientras carga una página de la app (diseño de Leonel). */
export function TarjetasCargando({ cantidad = 4 }: { cantidad?: number }) {
    return (
        <div className="m-page px-4 pt-3 space-y-3" aria-busy="true" aria-label="Cargando">
            <div className="h-11 rounded-xl bg-muted animate-pulse" />
            {Array.from({ length: cantidad }, (_, i) => (
                <div key={i} className="rounded-2xl border border-border/60 bg-card p-4 space-y-3">
                    <div className="flex gap-3">
                        <div className="w-12 h-12 rounded-xl bg-muted animate-pulse" />
                        <div className="flex-1 space-y-2">
                            <div className="h-3 w-1/3 rounded bg-muted animate-pulse" />
                            <div className="h-4 w-4/5 rounded bg-muted animate-pulse" />
                        </div>
                    </div>
                    <div className="h-3 w-1/2 rounded bg-muted animate-pulse" />
                </div>
            ))}
        </div>
    );
}
