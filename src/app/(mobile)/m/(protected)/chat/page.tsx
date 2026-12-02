import { BandejaMensajesPageContent } from "@/components/chat/BandejaMensajesPageContent";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { ShieldAlert } from "lucide-react";
import { notFound } from "next/navigation";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";

export const generateMetadata = metadatosSiEncendido("chat", {
    title: "Mensajes",
    description: "Bandeja de conversaciones y solicitudes de chat.",
});

export const dynamic = "force-dynamic";

export default function MobileChatPage() {
    if (!estaEncendido("chat")) notFound();
    return (
        <>
            <MobileHeader title="Mensajes" />
            <div className="m-page px-2 pt-2 pb-4 space-y-2">
                {/* Aviso legal breve en la bandeja (banner completo aparece en cada hilo) */}
                <div className="m-no-tap-highlight mx-2 flex items-start gap-2 px-3 py-2 rounded-xl bg-secondary/50 border border-border text-[11px] leading-snug text-muted-foreground">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
                    <span>
                        Las conversaciones de Joby pueden ser revisadas por la
                        administración para velar por el uso apropiado.
                    </span>
                </div>

                <div className="m-chat-stack">
                    <BandejaMensajesPageContent />
                </div>
            </div>
        </>
    );
}
