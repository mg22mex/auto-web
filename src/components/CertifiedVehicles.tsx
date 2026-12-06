import { CertifiedBadge } from "@/components/CertifiedBadge";
import { Heading } from "@/components/Heading";
import { Button } from "@/components/ui/Button";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { generalWhatsappMessage, whatsappUrl } from "@/lib/whatsapp";

const POINTS = [
  {
    title: "Revisión mecánica a fondo",
    copy: "Cada unidad se inspecciona a detalle y llega lista para rodar desde el primer día.",
  },
  {
    title: "Papeles en regla",
    copy: "Procedencia y documentación validadas para una compra segura y legal.",
  },
  {
    title: "Respaldo de asociación nacional",
    copy: "Somos parte de la Asociación Nacional de Comerciantes en Automóviles y Camiones Nuevos y Usados A.C.",
  },
] as const;

export function CertifiedVehicles() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 md:px-6">
      <div className="overflow-hidden rounded-[24px] border border-brand-border bg-brand-surface">
        <div className="grid items-center gap-10 p-8 md:p-10 lg:grid-cols-[240px_1fr]">
          <CertifiedBadge />

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">
              Certificado seminuevos
            </p>
            <Heading
              as="h2"
              text="Autos certificados Autosell"
              highlight="certificados"
              className="mt-3 text-3xl md:text-4xl"
            />
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-brand-muted md:text-lg">
              Autos impecables. Papeles en regla. Compras con la tranquilidad de
              un seminuevo revisado y una operación clara.
            </p>

            <ul className="mt-8 grid gap-5 sm:grid-cols-3">
              {POINTS.map((item) => (
                <li key={item.title}>
                  <h3 className="font-bold text-white">{item.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-brand-muted">
                    {item.copy}
                  </p>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button href="/catalogo" variant="primary">
                Ver autos certificados
              </Button>
              <Button
                href={whatsappUrl(generalWhatsappMessage())}
                variant="whatsapp"
              >
                <WhatsAppIcon className="h-4 w-4" />
                Cotizar por WhatsApp
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
