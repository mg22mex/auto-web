/**
 * JS mirror of `src/lib/inventory/mapper.ts` (Blackbox localhost.sql schema).
 */

export const MEDIA_BASE = "https://www.autosell.mx/public/uploads/catalogo";

const TRANSMISSION_LABELS = {
  automatica: "Automática",
  automatico: "Automática",
  auto: "Automática",
  standard: "Manual",
  manual: "Manual",
  std: "Manual",
  cvt: "CVT",
};

export function slugifyPart(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function stripAccents(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function joinUrl(base, ...parts) {
  const trimmedBase = base.replace(/\/+$/, "");
  const path = parts
    .flatMap((p) => String(p).split("/"))
    .map((p) => p.trim())
    .filter(Boolean)
    .join("/");
  return `${trimmedBase}/${path}`;
}

export function resolveMake(row) {
  return String(row.categoria_nombre ?? row.categoria ?? row.marca ?? "").trim();
}

export function resolveModel(row) {
  const titulo = String(row.titulo ?? row.modelo ?? "").trim();
  const version = String(row.version ?? "").trim();
  if (!titulo) return version;
  if (!version) return titulo;
  if (titulo.toLowerCase().includes(version.toLowerCase())) return titulo;
  return `${titulo} ${version}`.trim();
}

export function resolveYear(row) {
  return Number(row.year ?? row.anio) || 0;
}

export function resolveMileage(row) {
  const raw = String(row.kilometraje ?? "")
    .replace(/[^\d]/g, "")
    .trim();
  return raw ? Number(raw) : 0;
}

export function resolveTransmission(row) {
  const raw = String(row.transmision ?? "").trim();
  if (!raw) return "—";
  const key = stripAccents(raw).toLowerCase();
  return TRANSMISSION_LABELS[key] ?? raw;
}

export function resolveBodyType(row) {
  return (
    String(row.tipo_nombre ?? row.tipo_vehiculo ?? "").trim() ||
    String(row.tipo ?? "").trim() ||
    "—"
  );
}

export function resolveSlug(row, usedSlugs) {
  const id = String(row.id);
  const raw = String(row.slug ?? "").trim();
  const make = resolveMake(row);
  const model = resolveModel(row);
  const year = resolveYear(row);

  let slug =
    raw ||
    [make, model, year, id]
      .filter(Boolean)
      .map((part) => slugifyPart(String(part)))
      .join("-");

  if (usedSlugs) {
    let n = 2;
    const base = slug;
    while (usedSlugs.has(slug)) slug = `${base}-${n++}`;
    usedSlugs.add(slug);
  }
  return slug;
}

export function resolveSingleImageUrl(catalogId, archivo) {
  const file = String(archivo.nombre ?? archivo.archivo ?? "").trim();
  const folder = String(archivo.folder ?? "").trim();
  const ruta = String(archivo.ruta ?? archivo.path ?? "").trim();
  const candidate = file || ruta || folder;
  if (!candidate) return null;

  if (/^https?:\/\//i.test(candidate)) return candidate;
  if (candidate.startsWith("/public/") || candidate.startsWith("/uploads/")) {
    return `https://www.autosell.mx${candidate}`;
  }
  if (candidate.startsWith("public/") || candidate.startsWith("uploads/")) {
    return `https://www.autosell.mx/${candidate}`;
  }
  if (folder && file) return joinUrl(MEDIA_BASE, folder, file);
  if (ruta && file && ruta !== file) return joinUrl(MEDIA_BASE, ruta, file);
  if (ruta && !file) return joinUrl(MEDIA_BASE, ruta);
  if (folder && !file) return joinUrl(MEDIA_BASE, folder);
  if (file.includes("/")) return joinUrl(MEDIA_BASE, file);
  return joinUrl(MEDIA_BASE, `obj${catalogId}`, file);
}

export function resolveImageUrls(catalogId, archivos) {
  return archivos
    .filter((a) => String(a.catalogo_id ?? a.objeto_id) === String(catalogId))
    .filter((a) => {
      const st = String(a.status ?? "publish").toLowerCase();
      return st === "publish" || st === "publicado" || st === "";
    })
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
    .map((a) => resolveSingleImageUrl(catalogId, a))
    .filter(Boolean);
}

function imageFileName(url) {
  const path = String(url ?? "").split("?")[0];
  const slash = path.lastIndexOf("/");
  return slash >= 0 ? path.slice(slash + 1) : path;
}

/** `big_photo.jpg` and `photo.jpg` are the same catalog shot. */
export function canonicalGalleryKey(url) {
  const path = String(url ?? "").split("?")[0].trim();
  const slash = path.lastIndexOf("/");
  const dir = slash >= 0 ? path.slice(0, slash + 1) : "";
  const file = slash >= 0 ? path.slice(slash + 1) : path;
  const bare = file.startsWith("big_") ? file.slice(4) : file;
  return `${dir}${bare}`.toLowerCase();
}

/** Keep first occurrence; prefer the `big_` URL when both sizes exist. */
export function dedupeGalleryImages(urls) {
  const chosen = new Map();
  const order = [];

  for (const url of urls) {
    if (!url) continue;
    const key = canonicalGalleryKey(url);
    const existing = chosen.get(key);
    if (!existing) {
      chosen.set(key, url);
      order.push(key);
      continue;
    }
    if (
      imageFileName(url).startsWith("big_") &&
      !imageFileName(existing).startsWith("big_")
    ) {
      chosen.set(key, url);
    }
  }

  return order.map((key) => chosen.get(key));
}

/** Prefer live-style `big_{file}` ahead of the bare cover/img name. */
function coverFileCandidates(fileName) {
  const name = String(fileName ?? "").trim();
  if (!name) return [];
  if (/^https?:\/\//i.test(name)) return [name];
  const base = name.includes("/") ? name.slice(name.lastIndexOf("/") + 1) : name;
  if (base.startsWith("big_")) return [name];
  const bigName = name.includes("/")
    ? `${name.slice(0, name.lastIndexOf("/") + 1)}big_${base}`
    : `big_${base}`;
  return [bigName, name];
}

/** Cover/img on the catalog row itself (folder + cover|img), `big_` first. */
export function resolveCoverUrls(row) {
  const folder = String(row.folder ?? "").trim() || `obj${row.id}`;
  const urls = [];
  for (const file of [row.cover, row.img]) {
    const name = String(file ?? "").trim();
    if (!name) continue;
    for (const candidate of coverFileCandidates(name)) {
      if (/^https?:\/\//i.test(candidate)) {
        urls.push(candidate);
        continue;
      }
      urls.push(joinUrl(MEDIA_BASE, folder, candidate));
    }
  }
  return urls;
}

export function mergeImageUrls(row, archivos = []) {
  const gallery = resolveImageUrls(row.id, archivos);
  const covers = resolveCoverUrls(row);
  const seen = new Set();
  const out = [];
  // Cover first so VehicleCard images[0] matches live curated/front photo.
  for (const url of [...covers, ...gallery]) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return dedupeGalleryImages(out);
}

export function sortVehiclesByIdDesc(vehicles) {
  return [...vehicles].sort((a, b) => Number(b.id) - Number(a.id));
}

export function isPublicPublished(row) {
  const status = String(row.status ?? "").trim().toLowerCase();
  const visibility = stripAccents(
    String(row.visibilidad ?? "").trim().toLowerCase(),
  );
  return status === "publicado" && visibility === "publico";
}

function truthyFlag(value) {
  return value === true || value === 1 || value === "1" || value === "true";
}

export function parseJsonField(value) {
  if (value == null || value === "") return null;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function flattenSpecs(...blobs) {
  const out = {};
  for (const blob of blobs) {
    if (!blob) continue;
    if (Array.isArray(blob)) {
      blob.forEach((item, i) => {
        if (item == null) return;
        if (typeof item === "object") {
          for (const [k, v] of Object.entries(item)) {
            if (v != null && String(v).trim()) out[String(k)] = String(v);
          }
        } else if (String(item).trim()) {
          out[`item_${i + 1}`] = String(item);
        }
      });
      continue;
    }
    for (const [k, v] of Object.entries(blob)) {
      if (v == null) continue;
      const text = typeof v === "object" ? JSON.stringify(v) : String(v);
      if (text.trim()) out[k] = text;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function resolveColor(row, specs) {
  const direct = String(row.color ?? "").trim();
  if (direct) return direct;
  const fromSpecs =
    specs?.colorexterior ||
    specs?.colorExterior ||
    specs?.color ||
    specs?.["Color exterior"];
  return String(fromSpecs ?? "").trim() || "—";
}

export function mapBlackboxRowToVehicle(row, archivos = [], usedSlugs) {
  if (!isPublicPublished(row)) return null;
  const make = resolveMake(row);
  const model = resolveModel(row);
  if (!make || !model) return null;

  const specs = flattenSpecs(
    parseJsonField(row.caracteristicas),
    parseJsonField(row.seguridad),
    parseJsonField(row.conectividad),
  );

  return {
    id: String(row.id),
    externalId: String(row.id),
    slug: resolveSlug(row, usedSlugs),
    make,
    model,
    year: resolveYear(row),
    price: Number(row.precio) || 0,
    mileage: resolveMileage(row),
    transmission: resolveTransmission(row),
    exteriorColor: resolveColor(row, specs),
    bodyType: resolveBodyType(row),
    guaranteed: row.garantizado != null ? truthyFlag(row.garantizado) : true,
    status: "Available",
    images: mergeImageUrls(row, archivos),
    description: String(row.descripcion ?? "").trim(),
    ...(specs ? { specs } : {}),
  };
}

export function mapBlackboxCatalog(rows, archivos = []) {
  const used = new Set();
  return sortVehiclesByIdDesc(
    rows
      .map((row) => mapBlackboxRowToVehicle(row, archivos, used))
      .filter(Boolean),
  );
}

export function categoryLabel(row) {
  return String(
    row?.categoria_nombre ?? row?.tipo_nombre ?? row?.nombre ?? row?.name ?? row?.titulo ?? "",
  ).trim();
}

export function categoryId(row) {
  return String(row?.categoria_id ?? row?.id ?? "");
}

export function tipoId(row) {
  return String(row?.tipo_id ?? row?.id ?? "");
}
