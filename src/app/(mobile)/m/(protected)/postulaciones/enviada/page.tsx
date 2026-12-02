import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { strings } from "@/components/mobile/strings";

export const metadata: Metadata = { title: "Postulación enviada" };

const t = strings.es.postulaciones;

/** DEC-095: la confirmación después de postularse desde la app (diseño de Leonel). */
export default function PostulacionEnviadaPage() {
    return (
        <main className="m-page flex-1 flex flex-col items-center justify-center px-6 text-center space-y-5">
            <div className="w-20 h-20 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10" aria-hidden />
            </div>
            <div className="space-y-2">
                <h1 className="text-xl font-bold text-foreground">{t.enviadaTitulo}</h1>
                <p className="text-sm text-muted-foreground max-w-xs mx-auto leading-relaxed">{t.enviadaTexto}</p>
            </div>
            <div className="w-full max-w-xs space-y-2">
                <Link href="/m/postulaciones" className="m-press block h-12 leading-[3rem] rounded-xl bg-primary text-primary-foreground text-sm font-bold">
                    {t.irPostulaciones}
                </Link>
                <Link href="/m/vacantes" className="m-press block h-12 leading-[3rem] rounded-xl border border-border bg-card text-sm font-bold">
                    {t.seguirBuscando}
                </Link>
            </div>
        </main>
    );
}
