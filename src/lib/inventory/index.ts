export type {
  BlackboxArchivoRow,
  BlackboxCatalogRow,
  BlackboxCategoriaRow,
  BlackboxTipoRow,
  InventorySnapshot,
  MappedInventory,
  VehicleFilterParams,
} from "./types";

export {
  filterVehicles,
  getFeaturedVehicles,
  getVehicleBySlug,
  getVehicles,
  listBrands,
  listSlugs,
} from "./repository";

export {
  isPublicPublished,
  mapBlackboxCatalog,
  mapBlackboxRowToVehicle,
  mergeImageUrls,
  parseJsonField,
  resolveBodyType,
  resolveCoverUrls,
  resolveImageUrls,
  resolveMake,
  resolveMileage,
  resolveModel,
  resolveSingleImageUrl,
  resolveSlug,
  resolveTransmission,
  resolveYear,
  slugifyPart,
  sortVehiclesByIdDesc,
} from "./mapper";

export { applyVehicleFilters, isListed, listBrandsFrom } from "./query";
export { seedVehicles } from "./seed";
export {
  extractVehiclesFromSnapshot,
  isValidVehicle,
  readVehiclesSnapshot,
  VEHICLES_SNAPSHOT_PATH,
} from "./snapshot";
