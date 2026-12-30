import { Suspense } from "react";
import { CertifiedVehicles } from "@/components/CertifiedVehicles";
import { Heading } from "@/components/Heading";
import { QuickVehicleFilter } from "@/components/QuickVehicleFilter";
import { SearchBar } from "@/components/SearchBar";
import { TestimonialsCarousel } from "@/components/TestimonialsCarousel";
import { LocationChip } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { getInventoryFilterIndex } from "@/lib/inventory";
import { generalWhatsappMessage, whatsappUrl } from "@/lib/whatsapp";

async function HomeQuickFilter() {
  const index = await getInventoryFilterIndex();
  return <QuickVehicleFilter index={index} className="animate-fade-up" />;
}

function QuickFilterFallback() {
  return (
    <div className="h-[11.5rem] animate-pulse rounded-[20px] border border-brand-border bg-brand-surface xl:h-[7.5rem]" />
  );
}

export default function Home() {
  return (
    <>
      <section className="hero-glow">
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-12 md:px-6 md:pb-24 md:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <LocationChip className="animate-fade-up" />
            <h1 className="animate-fade-up-delay mt-6 text-4xl font-extrabold tracking-tight text-white md:text-6xl md:leading-[1.05]">
              Conduce el auto que siempre{" "}
              <span className="text-brand-accent">quisiste</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base text-brand-muted md:text-lg">
              Inventario premium en Chihuahua, garantía de perfecto funcionamiento
              y mensualidades flexibles desde 10% de enganche.
            </p>
            <div className="mx-auto mt-8 max-w-2xl animate-fade-up-delay">
              <SearchBar />
            </div>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button href="/catalogo" variant="primary">
                Ver catálogo completo
              </Button>
              <Button
                href={whatsappUrl(generalWhatsappMessage())}
                variant="whatsapp"
              >
                <WhatsAppIcon className="h-4 w-4" />
                Escríbenos por WhatsApp
              </Button>
            </div>
          </div>

          <div className="mx-auto mt-8 max-w-6xl">
            <Suspense fallback={<QuickFilterFallback />}>
              <HomeQuickFilter />
            </Suspense>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 md:px-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-[24px] border border-brand-border bg-brand-surface p-8">
            <Heading
              as="h2"
              text="Mensualidades flexibles: tú eliges cuánto pagar"
              highlight="tú"
              className="text-2xl md:text-3xl"
            />
            <p className="mt-3 text-brand-muted">
              Enganche desde el 10% o elige cuánto quieres pagar al mes.
              Nosotros te ayudamos a tramitar tu crédito.
            </p>
            <Button href="/catalogo" variant="primary" className="mt-6">
              Ver inventario
            </Button>
          </div>
          <div className="rounded-[24px] border border-brand-border bg-brand-surface p-8">
            <Heading
              as="h2"
              text="Compra y venta con seguridad"
              highlight="seguridad"
              className="text-2xl md:text-3xl"
            />
            <p className="mt-3 text-brand-muted">
              Somos parte de la Asociación Nacional de Comerciantes en
              Automóviles y Camiones Nuevos y Usados A.C.
            </p>
            <Button href="/cita" variant="secondary" className="mt-6">
              Agenda tu cita
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [
              "Variedad de marcas",
              "Del todo terreno al deportivo, en un solo lugar.",
            ],
            ["Autos garantizados", "Garantía de perfecto funcionamiento."],
            [
              "Financiamiento",
              "Planes a tu medida, con enganche desde 10%.",
            ],
            [
              "Atención a la medida",
              "Un equipo que te guía de inicio a fin.",
            ],
          ].map(([title, copy]) => (
            <div
              key={title}
              className="rounded-[24px] border border-brand-border bg-brand-surface p-5"
            >
              <h3 className="font-bold text-white">{title}</h3>
              <p className="mt-1 text-sm text-brand-muted">{copy}</p>
            </div>
          ))}
        </div>
      </section>

      <CertifiedVehicles />

      <TestimonialsCarousel />
    </>
  );
}
