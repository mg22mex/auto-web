import type { Metadata } from "next";
import { Heading } from "@/components/Heading";
import { WorkWithUsForm } from "@/components/WorkWithUsForm";

export const metadata: Metadata = {
  title: "Trabaja con nosotros",
  description:
    "Únete al equipo Autosell en Chihuahua. Envía tu solicitud por WhatsApp.",
};

export default function TrabajaConNosotrosPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 md:px-6 md:py-16">
      <Heading
        as="h1"
        text="Trabaja con nosotros"
        highlight="nosotros"
        className="text-4xl md:text-5xl"
      />
      <p className="mt-4 text-lg leading-relaxed text-brand-muted">
        Forma parte del equipo Autosell en Chihuahua. Completa tus datos y te
        abriremos WhatsApp con un mensaje listo para RH.
      </p>
      <WorkWithUsForm className="mt-10" />
    </div>
  );
}
