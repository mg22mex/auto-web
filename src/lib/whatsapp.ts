import type { Vehicle } from "@/lib/types";
import { formatPrice } from "@/lib/format";

/** Digits only (country code + number), for tel: / wa.me */
function digitsOnly(value: string | undefined, fallback: string): string {
  const cleaned = String(value ?? "")
    .replace(/\D/g, "")
    .trim();
  return cleaned || fallback;
}

/** Format MX E.164-ish digits as +52 (XXX) XXX XXXX when possible. */
export function formatMxPhoneDisplay(digits: string, fallback: string): string {
  const d = digits.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("52")) {
    const local = d.slice(2);
    return `+52 (${local.slice(0, 3)}) ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  if (d.length === 10) {
    return `(${d.slice(0, 3)}) ${d.slice(3, 6)} ${d.slice(6)}`;
  }
  return fallback;
}

/** Main showroom WhatsApp / phone — E.164 without + */
export const WHATSAPP_NUMBER = "526142274381";
export const PHONE_DISPLAY = "614 227 4381";

/** @deprecated Prefer LOCATIONS — kept for older call sites */
export const SHOWROOM_ADDRESS =
  "Periférico de la Juventud 7130 · Av. División del Norte, Chihuahua";

export const BUSINESS_HOURS = "L - V: 10 am a 7 pm · S - D: 10 am a 4 pm";

export type BranchLocation = {
  id: string;
  name: string;
  address: string;
  phoneDisplay: string;
  phoneTel: string;
  /** Branch manager: receives job applications for this branch */
  hrWhatsapp: string;
};

export const LOCATIONS: BranchLocation[] = [
  {
    id: "periferico",
    name: "Periférico de la Juventud",
    address: "Periférico de la Juventud 7130, Chihuahua",
    phoneDisplay: PHONE_DISPLAY,
    phoneTel: WHATSAPP_NUMBER,
    hrWhatsapp: "526145512001",
  },
  {
    id: "division",
    name: "Av. División del Norte",
    address: "Av. División del Norte, Chihuahua",
    phoneDisplay: PHONE_DISPLAY,
    phoneTel: WHATSAPP_NUMBER,
    hrWhatsapp: "526142349504", // San Felipe branch
  },
];

const AI_PHONE_FALLBACK_DIGITS = "526143992943";
const AI_PHONE_FALLBACK_DISPLAY = "+52 (614) 399 2943";
const AI_WHATSAPP_FALLBACK = "5216143992943";
const HR_WHATSAPP_FALLBACK = "5216141639458";

export const AI_PHONE_DIGITS = digitsOnly(
  process.env.NEXT_PUBLIC_AI_PHONE_DISPLAY,
  AI_PHONE_FALLBACK_DIGITS,
);

export const AI_PHONE_DISPLAY = formatMxPhoneDisplay(
  AI_PHONE_DIGITS,
  AI_PHONE_FALLBACK_DISPLAY,
);

export const AI_WHATSAPP_NUMBER = digitsOnly(
  process.env.NEXT_PUBLIC_AI_WHATSAPP_NUMBER,
  AI_WHATSAPP_FALLBACK,
);

export const HR_WHATSAPP_NUMBER = digitsOnly(
  process.env.NEXT_PUBLIC_HR_WHATSAPP_NUMBER,
  HR_WHATSAPP_FALLBACK,
);

export function whatsappUrl(
  text: string,
  number: string = WHATSAPP_NUMBER,
): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** Routes to the branch manager; HR_WHATSAPP_NUMBER only if the branch is unknown. */
export function hrWhatsappUrl(text: string, branchName: string): string {
  const branch = LOCATIONS.find((loc) => loc.name === branchName);
  return whatsappUrl(text, branch?.hrWhatsapp ?? HR_WHATSAPP_NUMBER);
}

export function vehicleInterestMessage(
  vehicle: Pick<Vehicle, "make" | "model" | "year" | "price">,
): string {
  return `Hola, estoy interesado en el vehículo: ${vehicle.make} ${vehicle.model} ${vehicle.year} (${formatPrice(vehicle.price)})`;
}

export function generalWhatsappMessage(): string {
  return "Hola Autosell, me gustaría recibir asesoría sobre su inventario de seminuevos.";
}

export function financingWhatsappMessage(
  monthly: number,
  price: number,
): string {
  return `Hola Autosell, quiero simular financiamiento. Precio aprox. ${formatPrice(price)}, mensualidad estimada ${formatPrice(monthly)}.`;
}

export function workWithUsMessage(fields: {
  name: string;
  phone: string;
  branch: string;
  role: string;
  notes: string;
}): string {
  return [
    "Hola Autosell RH, quiero postularme (Trabaja con nosotros).",
    "",
    `Nombre: ${fields.name || "(sin nombre)"}`,
    `Teléfono: ${fields.phone || "(sin teléfono)"}`,
    `Sucursal preferida: ${fields.branch || "(sin sucursal)"}`,
    `Área / puesto de interés: ${fields.role || "(sin área)"}`,
    fields.notes
      ? `Notas / enlace a video: ${fields.notes}`
      : "Notas / enlace a video: (ninguno por ahora)",
    "",
    "Adjunto mi video de presentación en el siguiente mensaje.",
  ].join("\n");
}
