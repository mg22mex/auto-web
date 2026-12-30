import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Vehicle, VehicleStatus } from "@/lib/types";
import { dedupeGalleryImages } from "./mapper";

/** Statically scoped so Turbopack does not trace the whole project. */
export const VEHICLES_SNAPSHOT_PATH = path.join(
  process.cwd(),
  "data",
  "vehicles.json",
);

const STATUSES = new Set<VehicleStatus>(["Available", "Sold"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Lightweight runtime guard for ETL snapshot rows. */
export function isValidVehicle(value: unknown): value is Vehicle {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string" || !value.id) return false;
  if (typeof value.slug !== "string" || !value.slug) return false;
  if (typeof value.make !== "string" || !value.make) return false;
  if (typeof value.model !== "string" || !value.model) return false;
  if (typeof value.year !== "number" || !Number.isFinite(value.year)) return false;
  if (typeof value.price !== "number" || !Number.isFinite(value.price)) return false;
  if (typeof value.mileage !== "number" || !Number.isFinite(value.mileage)) {
    return false;
  }
  if (typeof value.transmission !== "string") return false;
  if (typeof value.exteriorColor !== "string") return false;
  if (typeof value.bodyType !== "string") return false;
  if (typeof value.guaranteed !== "boolean") return false;
  if (typeof value.status !== "string" || !STATUSES.has(value.status as VehicleStatus)) {
    return false;
  }
  if (!Array.isArray(value.images) || !value.images.every((u) => typeof u === "string")) {
    return false;
  }
  if (typeof value.description !== "string") return false;
  return true;
}

export function extractVehiclesFromSnapshot(parsed: unknown): Vehicle[] {
  const list = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.vehicles)
      ? parsed.vehicles
      : null;

  if (!list) return [];
  return list.filter(isValidVehicle).map((vehicle) => ({
    ...vehicle,
    images: dedupeGalleryImages(vehicle.images),
  }));
}

export async function readVehiclesSnapshot(): Promise<Vehicle[] | null> {
  try {
    const raw = await readFile(
      /* turbopackIgnore: true */ VEHICLES_SNAPSHOT_PATH,
      "utf8",
    );
    const parsed = JSON.parse(raw) as unknown;
    const vehicles = extractVehiclesFromSnapshot(parsed);
    return vehicles.length > 0 ? vehicles : null;
  } catch {
    return null;
  }
}
