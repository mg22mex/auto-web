"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { InventoryFilterIndex } from "@/lib/inventory";
import { normalizeBodyType } from "@/lib/inventory/query";
import { cn } from "@/lib/cn";

type QuickVehicleFilterProps = {
  index: InventoryFilterIndex;
  className?: string;
};

function brandKey(make: string): string {
  return make.trim().toLowerCase();
}

function brandModelKey(make: string, model: string): string {
  return `${brandKey(make)}::${model.trim().toLowerCase()}`;
}

function SteeringIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 1 0 10 10A10.011 10.011 0 0 0 12 2Zm0 2.2a7.8 7.8 0 0 1 7.15 4.72l-5.28.98a2.9 2.9 0 0 1-3.74 0l-5.28-.98A7.8 7.8 0 0 1 12 4.2Zm-7.72 8.2 2.76.51a3.6 3.6 0 0 1 2.45 1.82l.55.98a3.6 3.6 0 0 1 .42 1.7v2.4A7.81 7.81 0 0 1 4.28 12.4Zm9.56 7.41v-2.4a3.6 3.6 0 0 1 .42-1.7l.55-.98a3.6 3.6 0 0 1 2.45-1.82l2.76-.51a7.81 7.81 0 0 1-6.18 7.41Z" />
    </svg>
  );
}

function CarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 15.5h16l-1.2-5.1a2 2 0 0 0-1.9-1.5H7.1a2 2 0 0 0-1.9 1.5L4 15.5Z" />
      <path d="M7 9.5 8.4 6.8A1.5 1.5 0 0 1 9.7 6h4.6a1.5 1.5 0 0 1 1.3.8L17 9.5" />
      <circle cx="7.5" cy="15.5" r="1.4" />
      <circle cx="16.5" cy="15.5" r="1.4" />
    </svg>
  );
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M8 3.5V7M16 3.5V7M3.5 10h17" />
    </svg>
  );
}

const selectClass =
  "field !min-h-11 !rounded-lg !border-brand-border !bg-[#0a1f3d] !text-white";

export function QuickVehicleFilter({
  index,
  className,
}: QuickVehicleFilterProps) {
  const router = useRouter();
  const [bodyType, setBodyType] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");

  const brands = useMemo(() => {
    if (!bodyType) return index.brands;
    return index.brandsByBodyType[normalizeBodyType(bodyType)] ?? [];
  }, [bodyType, index.brands, index.brandsByBodyType]);

  const bodyTypes = useMemo(() => {
    if (!brand) return index.bodyTypes;
    return index.bodyTypesByBrand[brandKey(brand)] ?? [];
  }, [brand, index.bodyTypes, index.bodyTypesByBrand]);

  const models = useMemo(() => {
    if (!brand) return [];
    if (bodyType) {
      return (
        index.modelsByBrandBodyType[
          `${normalizeBodyType(bodyType)}::${brandKey(brand)}`
        ] ?? []
      );
    }
    return index.modelsByBrand[brandKey(brand)] ?? [];
  }, [brand, bodyType, index.modelsByBrand, index.modelsByBrandBodyType]);

  const years = useMemo(() => {
    if (!brand) return [];
    const yearMap = bodyType
      ? index.yearsByBrandModelBodyType
      : index.yearsByBrandModel;
    const keyFor = (make: string, nextModel: string) =>
      bodyType
        ? `${normalizeBodyType(bodyType)}::${brandModelKey(make, nextModel)}`
        : brandModelKey(make, nextModel);

    if (!model) {
      const set = new Set<number>();
      for (const nextModel of models) {
        for (const value of yearMap[keyFor(brand, nextModel)] ?? []) {
          set.add(value);
        }
      }
      return Array.from(set).sort((a, b) => b - a);
    }
    return yearMap[keyFor(brand, model)] ?? [];
  }, [
    brand,
    bodyType,
    model,
    models,
    index.yearsByBrandModel,
    index.yearsByBrandModelBodyType,
  ]);

  function onBodyTypeChange(next: string) {
    setBodyType(next);
    setModel("");
    setYear("");
    if (brand && next) {
      const allowed = index.brandsByBodyType[normalizeBodyType(next)] ?? [];
      if (!allowed.some((item) => item.toLowerCase() === brand.toLowerCase())) {
        setBrand("");
      }
    }
  }

  function onBrandChange(next: string) {
    setBrand(next);
    setModel("");
    setYear("");
    if (bodyType && next) {
      const allowed = index.bodyTypesByBrand[brandKey(next)] ?? [];
      if (!allowed.some((item) => normalizeBodyType(item) === normalizeBodyType(bodyType))) {
        setBodyType("");
      }
    }
  }

  function onModelChange(next: string) {
    setModel(next);
    setYear("");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (bodyType) params.set("tipo", bodyType);
    if (brand) {
      params.set("brand", brand);
      params.set("make", brand.toLowerCase());
    }
    if (model) params.set("model", model);
    if (year) {
      params.set("year", year);
      params.set("yearMin", year);
      params.set("yearMax", year);
    }
    const qs = params.toString();
    router.push(`/catalogo${qs ? `?${qs}` : ""}`);
  }

  return (
    <form
      onSubmit={onSubmit}
      className={cn(
        "w-full rounded-[20px] border border-brand-border bg-brand-surface p-4 md:p-5",
        className,
      )}
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto] xl:items-end">
        <div className="text-left">
          <label
            htmlFor="quick-tipo"
            className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand-accent"
          >
            <CarIcon className="text-brand-accent" />
            Tipo de vehículo
          </label>
          <select
            id="quick-tipo"
            value={bodyType}
            onChange={(e) => onBodyTypeChange(e.target.value)}
            className={selectClass}
          >
            <option value="">Sedán, SUV, PickUp...</option>
            {bodyTypes.map((tipo) => (
              <option key={tipo} value={tipo}>
                {tipo}
              </option>
            ))}
          </select>
        </div>

        <div className="text-left">
          <label
            htmlFor="quick-brand"
            className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand-accent"
          >
            <SteeringIcon className="text-brand-accent" />
            Marca que buscas
          </label>
          <select
            id="quick-brand"
            value={brand}
            onChange={(e) => onBrandChange(e.target.value)}
            className={selectClass}
          >
            <option value="">Buscar marca</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div className="text-left">
          <label
            htmlFor="quick-model"
            className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand-accent"
          >
            <CarIcon className="text-brand-accent" />
            Elige el modelo
          </label>
          <select
            id="quick-model"
            value={model}
            onChange={(e) => onModelChange(e.target.value)}
            disabled={!brand}
            className={selectClass}
          >
            <option value="">Buscar modelo</option>
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="text-left">
          <label
            htmlFor="quick-year"
            className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand-accent"
          >
            <CalendarIcon className="text-brand-accent" />
            Elige el año
          </label>
          <select
            id="quick-year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            disabled={!brand}
            className={selectClass}
          >
            <option value="">Buscar año</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-red px-5 text-sm font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#c01b21] xl:self-end"
        >
          Buscar auto
        </button>
      </div>
    </form>
  );
}
