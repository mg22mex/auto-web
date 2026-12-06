"use client";

import { useEffect, useMemo, useState } from "react";
import { Heading } from "@/components/Heading";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import {
  GOOGLE_MAPS_PLACES,
  GOOGLE_REVIEWS,
  type GoogleReview,
} from "@/data/google-reviews";
import { LOCATIONS } from "@/lib/whatsapp";

const ROTATE_MS = 6500;
const VISIBLE = 3;

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-brand-accent" aria-label={`${rating} de 5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} className={i < rating ? "opacity-100" : "opacity-25"}>
          ★
        </span>
      ))}
    </span>
  );
}

function ReviewCard({ review }: { review: GoogleReview }) {
  const place =
    review.locationId === "division"
      ? GOOGLE_MAPS_PLACES.division
      : GOOGLE_MAPS_PLACES.periferico;
  const branch =
    LOCATIONS.find((l) => l.id === review.locationId)?.name ?? place.label;

  return (
    <article className="flex h-full flex-col rounded-[24px] border border-brand-border bg-brand-surface p-6">
      <Stars rating={review.rating} />
      <p className="mt-4 flex-1 text-sm leading-relaxed text-brand-muted md:text-base">
        “{review.quote}”
      </p>
      <div className="mt-6 border-t border-brand-border pt-4">
        <p className="font-bold text-white">{review.author}</p>
        <p className="mt-1 text-sm text-brand-muted">
          {review.vehicleLabel ?? branch}
        </p>
        <a
          href={review.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-xs font-semibold text-brand-accent hover:underline"
        >
          Google Maps · {branch}
        </a>
      </div>
    </article>
  );
}

export function TestimonialsCarousel() {
  const reviews = GOOGLE_REVIEWS;
  const [offset, setOffset] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || reviews.length <= VISIBLE) return;
    const id = window.setInterval(() => {
      setOffset((prev) => (prev + 1) % reviews.length);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [paused, reviews.length]);

  const visible = useMemo(() => {
    if (reviews.length === 0) return [];
    return Array.from({ length: Math.min(VISIBLE, reviews.length) }, (_, i) => {
      return reviews[(offset + i) % reviews.length]!;
    });
  }, [offset, reviews]);

  return (
    <section className="mx-auto max-w-7xl px-4 pb-16 md:px-6">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">
            Testimonios
          </p>
          <Heading
            as="h2"
            text="Lo que dicen nuestros clientes"
            highlight="clientes"
            className="mt-2 text-3xl md:text-4xl"
          />
          <p className="mt-3 max-w-2xl text-sm text-brand-muted md:text-base">
            Reseñas de Google Maps por sucursal — rotan automáticamente entre
            Periférico de la Juventud y Av. División del Norte.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm text-brand-muted">
          <a
            href={GOOGLE_MAPS_PLACES.periferico.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-brand-border px-3 py-1.5 hover:text-white"
          >
            Periférico {GOOGLE_MAPS_PLACES.periferico.rating}★ (
            {GOOGLE_MAPS_PLACES.periferico.reviewCount})
          </a>
          <a
            href={GOOGLE_MAPS_PLACES.division.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-brand-border px-3 py-1.5 hover:text-white"
          >
            División {GOOGLE_MAPS_PLACES.division.rating}★ (
            {GOOGLE_MAPS_PLACES.division.reviewCount})
          </a>
        </div>
      </div>

      <div
        className="grid gap-6 md:grid-cols-2 xl:grid-cols-3"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
      >
        {visible.map((review, i) => (
          <div
            key={`${review.id}-${offset}-${i}`}
            className={cn(
              "animate-fade-up",
              i === 2 ? "md:col-span-2 xl:col-span-1" : undefined,
            )}
          >
            <ReviewCard review={review} />
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-center gap-2">
        {reviews.map((review, i) => (
          <button
            key={review.id}
            type="button"
            aria-label={`Mostrar reseña ${i + 1}`}
            aria-current={i === offset}
            onClick={() => setOffset(i)}
            className={cn(
              "h-2.5 w-2.5 rounded-full transition-colors",
              i === offset ? "bg-brand-accent" : "bg-brand-border hover:bg-brand-muted",
            )}
          />
        ))}
      </div>

      <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-[24px] border border-brand-border bg-brand-bg px-6 py-8 md:flex-row md:items-center md:px-10">
        <p className="max-w-xl text-xl font-extrabold tracking-tight text-white md:text-2xl">
          Sé el siguiente cliente en estrenar con la confianza de un auto
          certificado.
        </p>
        <Button href="/cita" variant="primary">
          Agenda tu cita
        </Button>
      </div>
    </section>
  );
}
