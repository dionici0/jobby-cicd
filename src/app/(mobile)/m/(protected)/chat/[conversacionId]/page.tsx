import { BandejaMensajesPageContent } from "@/components/chat/BandejaMensajesPageContent";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { MobileAlertMonitoreo } from "@/components/mobile/MobileAlertMonitoreo";
import { notFound } from "next/navigation";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";

export const generateMetadata = metadatosSiEncendido("chat", {
    title: "Conversación",
    description: "Hilo de conversación con monitoreo administrativo.",
});

export const dynamic = "force-dynamic";

interface Props {
    params: Promise<{ conversacionId: string }>;
    searchParams: Promise<{ c?: string }>;
}

export default async function MobileChatThreadPage({
    params,
    searchParams,
}: Props) {
    if (!estaEncendido("chat")) notFound();
    const { conversacionId } = await params;
    const { c } = await searchParams;

    // Aseguramos que el thread esté enfocado en esta conversación.
    const idSeleccionada = c ?? conversacionId;

    return (
        <>
            <MobileHeader title="Conversación" showBack backHref="/m/chat" />
            <div className="m-page px-2 pt-2 pb-4 space-y-2">
                {/* Banner legal obligatorio: visible en cada hilo */}
                <div className="mx-2">
                    <MobileAlertMonitoreo />
                </div>

                <div className="m-chat-stack">
                    <BandejaMensajesPageContent
                        searchParams={{ c: idSeleccionada }}
                    />
                </div>
            </div>
        </>
    );
}
