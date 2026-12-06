import type { Vehicle } from "@/lib/types";
import type { VehicleFilterParams } from "./types";

export function isListed(vehicle: Vehicle): boolean {
  return vehicle.status === "Available";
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

/** Cascading make → models → years index for the home quick filter. */
export type InventoryFilterIndex = {
  brands: string[];
  modelsByBrand: Record<string, string[]>;
  yearsByBrandModel: Record<string, number[]>;
};

function brandKey(make: string): string {
  return make.trim().toLowerCase();
}

function brandModelKey(make: string, model: string): string {
  return `${brandKey(make)}::${model.trim().toLowerCase()}`;
}

export function buildInventoryFilterIndex(
  vehicles: Vehicle[],
): InventoryFilterIndex {
  const listed = vehicles.filter(isListed);
  const brands = listBrandsFrom(listed);
  const modelsByBrand: Record<string, string[]> = {};
  const yearsByBrandModel: Record<string, number[]> = {};

  for (const v of listed) {
    const bk = brandKey(v.make);
    if (!modelsByBrand[bk]) modelsByBrand[bk] = [];
    if (!modelsByBrand[bk].includes(v.model)) modelsByBrand[bk].push(v.model);

    const mk = brandModelKey(v.make, v.model);
    if (!yearsByBrandModel[mk]) yearsByBrandModel[mk] = [];
    if (!yearsByBrandModel[mk].includes(v.year)) {
      yearsByBrandModel[mk].push(v.year);
    }
  }

  for (const key of Object.keys(modelsByBrand)) {
    modelsByBrand[key]!.sort((a, b) => a.localeCompare(b, "es"));
  }
  for (const key of Object.keys(yearsByBrandModel)) {
    yearsByBrandModel[key]!.sort((a, b) => b - a);
  }

  return { brands, modelsByBrand, yearsByBrandModel };
}
