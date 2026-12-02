import { claveHabilidad } from "@/lib/habilidades";

/**
 * Pone en negritas la parte de `texto` que coincide con lo que se escribió, aunque difiera en mayúsculas o acentos
 * («repos» resalta «Repos» en «Repostería»). Si no coincide de forma literal (por ejemplo, se encontró por un alias),
 * muestra el texto sin resaltar.
 */
export default function TextoResaltado({ texto, buscado, className }: { texto: string; buscado: string; className?: string }) {
    const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const aguja = plano(buscado.trim());
    // Sin acentos cada letra conserva su posición (NFD y luego quitar marcas deja un carácter por letra)
    const inicio = aguja && claveHabilidad(aguja) ? plano(texto).indexOf(aguja) : -1;
    if (inicio < 0) return <>{texto}</>;
    return (
        <>
            {texto.slice(0, inicio)}
            <span className={className}>{texto.slice(inicio, inicio + aguja.length)}</span>
            {texto.slice(inicio + aguja.length)}
        </>
    );
}
