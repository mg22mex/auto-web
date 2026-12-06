import type { Metadata } from "next";
import Link from "next/link";
import { Heading } from "@/components/Heading";
import { Button } from "@/components/ui/Button";
import {
  AI_PHONE_DIGITS,
  AI_PHONE_DISPLAY,
  BUSINESS_HOURS,
  LOCATIONS,
} from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "Nosotros",
  description: "Autosell.MX — seminuevos premium en Chihuahua.",
};

export default function NosotrosPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 md:px-6 md:py-16">
      <Heading
        as="h1"
        text="Somos Autosell"
        highlight="Autosell"
        className="text-4xl md:text-5xl"
      />
      <p className="mt-4 text-lg leading-relaxed text-brand-muted">
        Somos una agencia de seminuevos premium en Chihuahua. Combinamos
        inventario selecto, financiamiento flexible y atención cercana para que
        conduzcas el auto que siempre quisiste.
      </p>

      <div className="mt-8 space-y-4 rounded-[24px] border border-brand-border bg-brand-surface p-6 text-sm text-brand-muted">
        <h2 className="text-base font-bold uppercase tracking-wide text-white">
          Ubicaciones y contacto
        </h2>
        {LOCATIONS.map((loc) => (
          <div key={loc.id}>
            <p className="font-semibold text-white">{loc.name}</p>
            <p className="mt-1">{loc.address}</p>
            <p className="mt-1">
              <span className="font-semibold text-white">Tel:</span>{" "}
              <a href={`tel:+${loc.phoneTel}`} className="hover:text-white">
                {loc.phoneDisplay}
              </a>
            </p>
          </div>
        ))}
        <p>
          <span className="font-semibold text-white">Asistente AI:</span>{" "}
          <a href={`tel:+${AI_PHONE_DIGITS}`} className="hover:text-white">
            {AI_PHONE_DISPLAY}
          </a>
        </p>
        <p>
          <span className="font-semibold text-white">Horario:</span>{" "}
          {BUSINESS_HOURS}
        </p>
      </div>

      <div className="mt-10 rounded-[24px] border border-brand-border bg-brand-surface p-6 md:p-8">
        <p className="text-sm text-brand-muted">
          ¿Quieres unirte al equipo? Postúlate en{" "}
          <Link
            href="/trabaja-con-nosotros"
            className="font-semibold text-brand-accent hover:underline"
          >
            Trabaja con nosotros
          </Link>
          .
        </p>
        <Button href="/trabaja-con-nosotros" variant="secondary" className="mt-4">
          Ir a reclutamiento
        </Button>
      </div>
    </div>
  );
}
