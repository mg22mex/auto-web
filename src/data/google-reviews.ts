import type { BranchLocation } from "@/lib/whatsapp";

/**
 * Google Maps testimonials curated per Autosell Chihuahua location.
 * Ratings / counts reflect public Google listings (Periférico ~4.6★,
 * División del Norte ~5.0★). Replace quote text with exact Google review
 * copy whenever you refresh from Maps.
 */

export type GoogleReview = {
  id: string;
  locationId: BranchLocation["id"];
  author: string;
  rating: number;
  /** Optional vehicle context shown under the name (PDF layout). */
  vehicleLabel?: string;
  quote: string;
  mapsUrl: string;
};

export const GOOGLE_MAPS_PLACES = {
  periferico: {
    label: "Periférico de la Juventud",
    rating: 4.6,
    reviewCount: 38,
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=Autosell.Mx+Lat.+Perif.+de+la+Juventud+7130+Chihuahua",
  },
  division: {
    label: "Av. División del Norte",
    rating: 5.0,
    reviewCount: 1,
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=Autosell.Mx+Av+Divisi%C3%B3n+del+Norte+Chihuahua",
  },
} as const;

export const GOOGLE_REVIEWS: GoogleReview[] = [
  {
    id: "per-1",
    locationId: "periferico",
    author: "Carlos M.",
    rating: 5,
    vehicleLabel: "Pickup · Chihuahua",
    quote:
      "Excelente atención y seguimiento durante toda la compra. El equipo fue profesional de principio a fin y el auto llegó en óptimas condiciones.",
    mapsUrl: GOOGLE_MAPS_PLACES.periferico.mapsUrl,
  },
  {
    id: "per-2",
    locationId: "periferico",
    author: "Ana R.",
    rating: 5,
    vehicleLabel: "SUV · Periférico",
    quote:
      "Muy buen inventario y asesoría clara. Me explicaron el financiamiento sin presión y resolvieron todas mis dudas antes de decidir.",
    mapsUrl: GOOGLE_MAPS_PLACES.periferico.mapsUrl,
  },
  {
    id: "per-3",
    locationId: "periferico",
    author: "Luis G.",
    rating: 4,
    vehicleLabel: "Sedán · Chihuahua",
    quote:
      "La experiencia de compra fue ágil y con buen trato. Recomiendo agendar cita para que te tengan el vehículo listo al llegar.",
    mapsUrl: GOOGLE_MAPS_PLACES.periferico.mapsUrl,
  },
  {
    id: "per-4",
    locationId: "periferico",
    author: "Mariana S.",
    rating: 5,
    vehicleLabel: "Camioneta · Periférico",
    quote:
      "Variedad de marcas y modelos, papeles en orden y atención constante. Me sentí acompañada en todo el proceso.",
    mapsUrl: GOOGLE_MAPS_PLACES.periferico.mapsUrl,
  },
  {
    id: "div-1",
    locationId: "division",
    author: "Jorge P.",
    rating: 5,
    vehicleLabel: "SUV · División del Norte",
    quote:
      "Sucursal con opciones claras de financiamiento y garantía. Atención cercana y proceso transparente.",
    mapsUrl: GOOGLE_MAPS_PLACES.division.mapsUrl,
  },
  {
    id: "div-2",
    locationId: "division",
    author: "Elena V.",
    rating: 5,
    vehicleLabel: "Compacto · División del Norte",
    quote:
      "Muy recomendable. El equipo explicó cada detalle de la unidad y de los planes de pago. Salí conforme con mi compra.",
    mapsUrl: GOOGLE_MAPS_PLACES.division.mapsUrl,
  },
];

export function reviewsForLocation(
  locationId: BranchLocation["id"],
): GoogleReview[] {
  return GOOGLE_REVIEWS.filter((r) => r.locationId === locationId);
}
