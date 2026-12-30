import type { Vehicle } from "@/lib/types";

export type VehicleFilterParams = {
  make?: string;
  model?: string;
  bodyType?: string;
  q?: string;
  yearMin?: number;
  yearMax?: number;
  priceMin?: number;
  priceMax?: number;
};

/**
 * `bx_s_catalogo` row (aligned to localhost.sql / Blackbox).
 * `make` comes from joined `bx_s_catalogo_categorias.categoria_nombre`.
 */
export type BlackboxCatalogRow = {
  id: number | string;
  slug?: string | null;
  titulo?: string | null;
  version?: string | null;
  year?: number | string | null;
  /** Legacy alias only */
  anio?: number | string | null;
  precio?: number | string | null;
  kilometraje?: number | string | null;
  transmision?: string | null;
  tipo_vehiculo?: string | null;
  descripcion?: string | null;
  status?: string | null;
  visibilidad?: string | null;
  orden?: number | null;
  categoria_id?: number | string | null;
  tipo_id?: number | string | null;
  /** Joined brand name from categorias */
  categoria_nombre?: string | null;
  categoria?: string | null;
  /** Joined body type from tipos */
  tipo_nombre?: string | null;
  tipo?: string | null;
  folder?: string | null;
  cover?: string | null;
  img?: string | null;
  caracteristicas?: string | Record<string, unknown> | null;
  seguridad?: string | Record<string, unknown> | null;
  conectividad?: string | Record<string, unknown> | null;
  /** Deprecated seed-era aliases */
  marca?: string | null;
  modelo?: string | null;
  color?: string | null;
  garantizado?: number | boolean | string | null;
};

/**
 * `bx_s_catalogo_archivos` — PK `aid`, FK `objeto_id`, file in `nombre`.
 */
export type BlackboxArchivoRow = {
  aid?: number | string;
  objeto_id?: number | string;
  /** Normalized alias used by mapper */
  catalogo_id?: number | string;
  nombre?: string | null;
  archivo?: string | null;
  folder?: string | null;
  ruta?: string | null;
  path?: string | null;
  orden?: number | null;
  status?: string | null;
  tipo?: string | null;
};

export type BlackboxCategoriaRow = {
  categoria_id?: number | string;
  id?: number | string;
  categoria_nombre?: string | null;
  nombre?: string | null;
  name?: string | null;
  titulo?: string | null;
};

export type BlackboxTipoRow = {
  tipo_id?: number | string;
  id?: number | string;
  tipo_nombre?: string | null;
  nombre?: string | null;
  name?: string | null;
  titulo?: string | null;
};

export type InventorySnapshot = {
  generatedAt: string;
  source: string;
  count: number;
  vehicles: Vehicle[];
};

export type MappedInventory = {
  vehicles: Vehicle[];
};
