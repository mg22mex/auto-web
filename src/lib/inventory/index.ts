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
  getInventoryFilterIndex,
  getVehicleBySlug,
  getVehicles,
  listBodyTypes,
  listBrands,
  listSlugs,
} from "./repository";

export {
  isPublicPublished,
  mapBlackboxCatalog,
  mapBlackboxRowToVehicle,
  canonicalGalleryKey,
  dedupeGalleryImages,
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

export {
  applyVehicleFilters,
  bodyTypesMatch,
  buildInventoryFilterIndex,
  isListed,
  isUsableBodyType,
  listBodyTypesFrom,
  listBrandsFrom,
  normalizeBodyType,
} from "./query";
export type { InventoryFilterIndex } from "./query";
export { seedVehicles } from "./seed";
export {
  extractVehiclesFromSnapshot,
  isValidVehicle,
  readVehiclesSnapshot,
  VEHICLES_SNAPSHOT_PATH,
} from "./snapshot";
