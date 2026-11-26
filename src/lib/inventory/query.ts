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
