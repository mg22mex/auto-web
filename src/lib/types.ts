export type VehicleStatus = "Available" | "Sold";

export type Vehicle = {
  id: string;
  /** Blackbox `bx_s_catalogo.id` when sourced from ETL */
  externalId?: string;
  slug: string;
  make: string;
  model: string;
  year: number;
  price: number;
  mileage: number;
  transmission: string;
  exteriorColor: string;
  bodyType: string;
  guaranteed: boolean;
  status: VehicleStatus;
  images: string[];
  description: string;
  /** Flattened Blackbox JSON blobs (caracteristicas / seguridad / conectividad) */
  specs?: Record<string, string>;
};

export type PurchaseMethod = "financiado" | "contado";

export type LeadPayload = {
  name: string;
  phone: string;
  email: string;
  purchaseMethod: PurchaseMethod;
  vehicle?: Pick<Vehicle, "make" | "model" | "year" | "price" | "slug">;
  message?: string;
};
