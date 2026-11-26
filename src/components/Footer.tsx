import Image from "next/image";
import Link from "next/link";
import {
  AI_PHONE_DIGITS,
  AI_PHONE_DISPLAY,
  BUSINESS_HOURS,
  LOCATIONS,
  whatsappUrl,
  generalWhatsappMessage,
} from "@/lib/whatsapp";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-brand-border bg-brand-bg">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 md:grid-cols-3 md:px-6">
        <div>
          <Image
            src="/logo.png"
            alt="Autosell.MX"
            width={160}
            height={38}
            className="h-9 w-auto"
          />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-brand-muted">
            Seminuevos premium en Chihuahua. Inventario garantizado,
            financiamiento flexible y atención personalizada.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wide text-white">
            Vehículos
          </h3>
          <ul className="mt-4 space-y-2 text-sm text-brand-muted">
            <li>
              <Link href="/catalogo" className="hover:text-white">
                Catálogo completo
              </Link>
            </li>
            <li>
              <Link href="/vende-tu-auto" className="hover:text-white">
                Vende tu auto
              </Link>
            </li>
            <li>
              <Link href="/cita" className="hover:text-white">
                Agenda tu cita
              </Link>
            </li>
            <li>
              <Link href="/nosotros" className="hover:text-white">
                Nosotros
              </Link>
            </li>
            <li>
              <Link href="/nosotros#trabaja-con-nosotros" className="hover:text-white">
                Trabaja con nosotros
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wide text-white">
            Ubicaciones y contacto
          </h3>
          <ul className="mt-4 space-y-4 text-sm text-brand-muted">
            {LOCATIONS.map((loc) => (
              <li key={loc.id}>
                <p className="font-semibold text-white">{loc.name}</p>
                <p>{loc.address}</p>
                <a
                  href={`tel:+${loc.phoneTel}`}
                  className="hover:text-white"
                >
                  Tel. {loc.phoneDisplay}
                </a>
              </li>
            ))}
            <li>
              <p className="font-semibold text-white">Asistente AI</p>
              <a
                href={`tel:+${AI_PHONE_DIGITS}`}
                className="hover:text-white"
              >
                Tel. {AI_PHONE_DISPLAY}
              </a>
            </li>
            <li>{BUSINESS_HOURS}</li>
            <li>
              <a
                href={whatsappUrl(generalWhatsappMessage())}
                className="text-brand-whatsapp hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-brand-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-brand-muted md:flex-row md:items-center md:justify-between md:px-6">
          <p>© 2026 Autosell.MX. Todos los derechos reservados.</p>
          <p>
            <Link href="/nosotros" className="hover:text-white">
              Aviso de privacidad
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
