import { cacheLife } from "next/cache";
import type { Vehicle } from "@/lib/types";
import { sortVehiclesByIdDesc } from "./mapper";
import {
  applyVehicleFilters,
  buildInventoryFilterIndex,
  isListed,
  listBodyTypesFrom,
  listBrandsFrom,
  type InventoryFilterIndex,
} from "./query";
import { seedVehicles } from "./seed";
import { readVehiclesSnapshot } from "./snapshot";
import type { VehicleFilterParams } from "./types";

/**
 * Prefer ETL snapshot at `data/vehicles.json`.
 * Fall back to in-memory seed when missing, empty, or invalid.
 * Cached so Cache Components can prerender a static shell.
 * Always newest-first (id DESC) to match live “Vehículos más nuevos”.
 */
async function loadVehicles(): Promise<Vehicle[]> {
  "use cache";
  cacheLife("minutes");

  const snapshot = await readVehiclesSnapshot();
  if (snapshot && snapshot.length > 0) {
    return sortVehiclesByIdDesc(snapshot);
  }
  return sortVehiclesByIdDesc(seedVehicles);
}

export async function getVehicles(): Promise<Vehicle[]> {
  return (await loadVehicles()).filter(isListed);
}

export async function getVehicleBySlug(
  slug: string,
): Promise<Vehicle | undefined> {
  const all = await loadVehicles();
  return all.find((v) => v.slug === slug);
}

export async function filterVehicles(
  params: VehicleFilterParams = {},
): Promise<Vehicle[]> {
  return applyVehicleFilters(await loadVehicles(), params);
}

export async function getFeaturedVehicles(limit = 3): Promise<Vehicle[]> {
  return (await getVehicles()).slice(0, limit);
}

export async function listBrands(): Promise<string[]> {
  return listBrandsFrom(await loadVehicles());
}

export async function listBodyTypes(): Promise<string[]> {
  return listBodyTypesFrom(await loadVehicles());
}

export async function getInventoryFilterIndex(): Promise<InventoryFilterIndex> {
  return buildInventoryFilterIndex(await loadVehicles());
}

export async function listSlugs(): Promise<string[]> {
  return (await getVehicles()).map((v) => v.slug);
}
