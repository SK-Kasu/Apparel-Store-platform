import type { StoreProduct } from "./catalog";
import type { InventoryProduct } from "./inventory-types";

const FALLBACK_IMAGES: Record<string, string> = {
  "new-in": "/products/trench-coat.jpg",
  dresses: "/products/pleated-skirt.jpg",
  tops: "/products/knit-sweater.jpg",
  outerwear: "/products/trench-coat.jpg",
  pants: "/products/wool-coat.jpg",
  shoes: "/products/oversized-blazer.jpg",
  bags: "/products/wool-coat.jpg",
  accessories: "/products/pleated-skirt.jpg"
};

const KNOWN_SIZES = ["XS", "S", "M", "L", "XL"];
const NEW_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const DEFAULT_DESCRIPTION =
  "Fresh from the Radiant Regalia atelier - considered construction, honest fabric, and a quiet finish.";

export function slugifyCategory(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function fallbackImageFor(slug: string): string {
  return FALLBACK_IMAGES[slug] ?? FALLBACK_IMAGES["new-in"];
}

export function inventoryToStoreProduct(product: InventoryProduct): StoreProduct {
  const categorySlug = slugifyCategory(product.category);
  const variants = product.variants ?? [];

  const colors = unique([
    product.color,
    ...variants.map((variant) => variant.color)
  ]);

  const sizes = unique(variants.map((variant) => variant.size))
    .filter((size) => KNOWN_SIZES.includes(size));

  if (sizes.length === 0 && product.size && KNOWN_SIZES.includes(product.size)) {
    sizes.push(product.size);
  }

  const createdAt = Date.parse(product.createdAt);
  const isNew =
    categorySlug === "new-in" ||
    (Number.isFinite(createdAt) && Date.now() - createdAt < NEW_WINDOW_MS);

  return {
    id: product.id,
    name: product.title,
    categorySlug,
    category: product.category,
    price: product.price ?? product.basePrice,
    image: product.imageUrl?.trim() || fallbackImageFor(categorySlug),
    description: product.description?.trim() || DEFAULT_DESCRIPTION,
    colors: colors.length > 0 ? colors : ["Beige"],
    sizes: sizes.length > 0 ? sizes : ["S", "M", "L"],
    isNew,
    ...(isNew ? { badge: "New" } : {})
  };
}

export function mergeLiveProducts(base: StoreProduct[], live: StoreProduct[]): StoreProduct[] {
  const seen = new Set(base.map((product) => product.id));
  const extras = live.filter((product) => !seen.has(product.id));

  return [...extras, ...base];
}
