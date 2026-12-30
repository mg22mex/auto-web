import type { Vehicle } from "@/lib/types";
import type { VehicleFilterParams } from "./types";

const BODY_TYPE_ALIASES: Record<string, string> = {
  truck: "pickup",
  troca: "pickup",
  "pick up": "pickup",
  "pick-up": "pickup",
  pickup: "pickup",
  sedan: "sedan",
};

export function isListed(vehicle: Vehicle): boolean {
  return vehicle.status === "Available";
}

export function normalizeBodyType(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ");
  return BODY_TYPE_ALIASES[normalized] ?? normalized;
}

export function isUsableBodyType(value: string): boolean {
  const trimmed = value.trim();
  return Boolean(trimmed) && trimmed !== "—" && trimmed !== "-";
}

export function bodyTypesMatch(left: string, right: string): boolean {
  return normalizeBodyType(left) === normalizeBodyType(right);
}

export function applyVehicleFilters(
  vehicles: Vehicle[],
  params: VehicleFilterParams = {},
): Vehicle[] {
  return vehicles.filter((v) => {
    if (!isListed(v)) return false;
    if (params.make && v.make.toLowerCase() !== params.make.toLowerCase()) {
      return false;
    }
    if (params.model && v.model.toLowerCase() !== params.model.toLowerCase()) {
      return false;
    }
    if (params.bodyType && !bodyTypesMatch(v.bodyType, params.bodyType)) {
      return false;
    }
    if (params.yearMin && v.year < params.yearMin) return false;
    if (params.yearMax && v.year > params.yearMax) return false;
    if (params.priceMin && v.price < params.priceMin) return false;
    if (params.priceMax && v.price > params.priceMax) return false;
    if (params.q) {
      const haystack =
        `${v.make} ${v.model} ${v.bodyType} ${v.year} ${v.exteriorColor}`.toLowerCase();
      if (!haystack.includes(params.q.toLowerCase().trim())) return false;
    }
    return true;
  });
}

export function listBrandsFrom(vehicles: Vehicle[]): string[] {
  return Array.from(new Set(vehicles.filter(isListed).map((v) => v.make))).sort(
    (a, b) => a.localeCompare(b, "es"),
  );
}

export function listBodyTypesFrom(vehicles: Vehicle[]): string[] {
  const labels = new Map<string, string>();
  for (const vehicle of vehicles.filter(isListed)) {
    if (!isUsableBodyType(vehicle.bodyType)) continue;
    const key = normalizeBodyType(vehicle.bodyType);
    if (!labels.has(key)) labels.set(key, vehicle.bodyType.trim());
  }
  return Array.from(labels.values()).sort((a, b) => a.localeCompare(b, "es"));
}

/** Cascading tipo → make → models → years index for the home quick filter. */
export type InventoryFilterIndex = {
  brands: string[];
  bodyTypes: string[];
  brandsByBodyType: Record<string, string[]>;
  bodyTypesByBrand: Record<string, string[]>;
  modelsByBrand: Record<string, string[]>;
  modelsByBrandBodyType: Record<string, string[]>;
  yearsByBrandModel: Record<string, number[]>;
  yearsByBrandModelBodyType: Record<string, number[]>;
};

function brandKey(make: string): string {
  return make.trim().toLowerCase();
}

function brandModelKey(make: string, model: string): string {
  return `${brandKey(make)}::${model.trim().toLowerCase()}`;
}

function bodyTypeBrandKey(bodyType: string, make: string): string {
  return `${normalizeBodyType(bodyType)}::${brandKey(make)}`;
}

function bodyTypeBrandModelKey(
  bodyType: string,
  make: string,
  model: string,
): string {
  return `${normalizeBodyType(bodyType)}::${brandModelKey(make, model)}`;
}

function pushUnique(map: Record<string, string[]>, key: string, value: string) {
  if (!map[key]) map[key] = [];
  if (!map[key]!.includes(value)) map[key]!.push(value);
}

function pushYear(map: Record<string, number[]>, key: string, year: number) {
  if (!map[key]) map[key] = [];
  if (!map[key]!.includes(year)) map[key]!.push(year);
}

export function buildInventoryFilterIndex(
  vehicles: Vehicle[],
): InventoryFilterIndex {
  const listed = vehicles.filter(isListed);
  const brands = listBrandsFrom(listed);
  const bodyTypes = listBodyTypesFrom(listed);
  const brandsByBodyType: Record<string, string[]> = {};
  const bodyTypesByBrand: Record<string, string[]> = {};
  const modelsByBrand: Record<string, string[]> = {};
  const modelsByBrandBodyType: Record<string, string[]> = {};
  const yearsByBrandModel: Record<string, number[]> = {};
  const yearsByBrandModelBodyType: Record<string, number[]> = {};
  const bodyTypeLabels = new Map(
    bodyTypes.map((label) => [normalizeBodyType(label), label]),
  );

  for (const v of listed) {
    const bk = brandKey(v.make);
    pushUnique(modelsByBrand, bk, v.model);

    const mk = brandModelKey(v.make, v.model);
    pushYear(yearsByBrandModel, mk, v.year);

    if (!isUsableBodyType(v.bodyType)) continue;
    const tipoKey = normalizeBodyType(v.bodyType);
    const tipoLabel = bodyTypeLabels.get(tipoKey) ?? v.bodyType.trim();
    pushUnique(brandsByBodyType, tipoKey, v.make);
    pushUnique(bodyTypesByBrand, bk, tipoLabel);
    pushUnique(modelsByBrandBodyType, bodyTypeBrandKey(tipoLabel, v.make), v.model);
    pushYear(
      yearsByBrandModelBodyType,
      bodyTypeBrandModelKey(tipoLabel, v.make, v.model),
      v.year,
    );
  }

  for (const map of [
    brandsByBodyType,
    bodyTypesByBrand,
    modelsByBrand,
    modelsByBrandBodyType,
  ]) {
    for (const key of Object.keys(map)) {
      map[key]!.sort((a, b) => a.localeCompare(b, "es"));
    }
  }
  for (const map of [yearsByBrandModel, yearsByBrandModelBodyType]) {
    for (const key of Object.keys(map)) {
      map[key]!.sort((a, b) => b - a);
    }
  }

  return {
    brands,
    bodyTypes,
    brandsByBodyType,
    bodyTypesByBrand,
    modelsByBrand,
    modelsByBrandBodyType,
    yearsByBrandModel,
    yearsByBrandModelBodyType,
  };
}
