"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { GuaranteedBadge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { dedupeGalleryImages } from "@/lib/inventory/mapper";

type VehicleGalleryProps = {
  images: string[];
  alt: string;
  guaranteed?: boolean;
};

export function VehicleGallery({
  images,
  alt,
  guaranteed = false,
}: VehicleGalleryProps) {
  const photos = dedupeGalleryImages(images.filter(Boolean));
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<Record<number, boolean>>({});

  const count = photos.length;
  const safeIndex = count === 0 ? 0 : Math.min(index, count - 1);
  const current = photos[safeIndex];
  const hasMultiple = count > 1;

  const go = useCallback(
    (next: number) => {
      if (count === 0) return;
      setIndex((next + count) % count);
    },
    [count],
  );

  useEffect(() => {
    if (!hasMultiple) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight") go(safeIndex + 1);
      if (e.key === "ArrowLeft") go(safeIndex - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, hasMultiple, safeIndex]);

  return (
    <div className="min-w-0 w-full space-y-3">
      <div className="relative aspect-[16/10] max-h-[540px] w-full overflow-hidden rounded-xl border border-brand-border bg-slate-950/50">
        {current && !failed[safeIndex] ? (
          <Image
            key={current}
            src={current}
            alt={`${alt} — foto ${safeIndex + 1} de ${count}`}
            fill
            priority
            className="object-contain"
            sizes="(max-width: 1024px) 100vw, min(60vw, 720px)"
            onError={() =>
              setFailed((prev) => ({ ...prev, [safeIndex]: true }))
            }
          />
        ) : (
          <div className="flex h-full items-center justify-center text-brand-muted">
            Foto principal del auto
          </div>
        )}

        {guaranteed ? (
          <GuaranteedBadge className="absolute left-4 top-4 z-10" />
        ) : null}

        {hasMultiple ? (
          <>
            <button
              type="button"
              aria-label="Foto anterior"
              onClick={() => go(safeIndex - 1)}
              className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-brand-border bg-brand-bg/80 text-white backdrop-blur hover:bg-brand-bg"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Foto siguiente"
              onClick={() => go(safeIndex + 1)}
              className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-brand-border bg-brand-bg/80 text-white backdrop-blur hover:bg-brand-bg"
            >
              ›
            </button>
            <span className="absolute bottom-3 right-3 z-10 rounded-full bg-brand-bg/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
              {safeIndex + 1} / {count}
            </span>
          </>
        ) : null}
      </div>

      {hasMultiple ? (
        <div
          className="flex max-w-full gap-2 overflow-x-auto pb-1"
          role="listbox"
          aria-label="Galería de fotos"
        >
          {photos.map((src, i) => (
            <button
              key={`${src}-${i}`}
              type="button"
              role="option"
              aria-selected={i === safeIndex}
              aria-label={`Ver foto ${i + 1}`}
              onClick={() => setIndex(i)}
              className={cn(
                "relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border transition-colors",
                i === safeIndex
                  ? "border-brand-accent"
                  : "border-brand-border opacity-70 hover:opacity-100",
              )}
            >
              {failed[i] ? (
                <span className="flex h-full items-center justify-center bg-brand-bg text-[10px] text-brand-muted">
                  N/D
                </span>
              ) : (
                <Image
                  src={src}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="96px"
                  onError={() =>
                    setFailed((prev) => ({ ...prev, [i]: true }))
                  }
                />
              )}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
