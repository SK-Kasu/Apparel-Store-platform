"use client";

import { useCallback, useEffect, useState } from "react";
import { PRODUCTS, type StoreProduct } from "./catalog";
import type { InventoryProduct } from "./inventory-types";
import { inventoryToStoreProduct } from "./product-mapping";

export {
  mergeLiveProducts,
  inventoryToStoreProduct,
  slugifyCategory
} from "./product-mapping";

let liveProducts: StoreProduct[] = [];

export function getLiveProducts(): StoreProduct[] {
  return liveProducts;
}

export function findStoreProduct(id: string): StoreProduct | undefined {
  return liveProducts.find((product) => product.id === id) ?? PRODUCTS.find((product) => product.id === id);
}

export async function fetchLiveProducts(): Promise<StoreProduct[]> {
  try {
    const response = await fetch("/api/inventory", { cache: "no-store" });

    if (!response.ok) {
      return liveProducts;
    }

    const payload = (await response.json()) as { products?: InventoryProduct[] };

    liveProducts = Array.isArray(payload.products)
      ? payload.products.map(inventoryToStoreProduct)
      : [];

    return liveProducts;
  } catch {
    return liveProducts;
  }
}

export function useLiveProducts(initial?: StoreProduct[]): {
  products: StoreProduct[];
  loading: boolean;
} {
  const [products, setProducts] = useState<StoreProduct[]>(initial ?? liveProducts);
  const [loading, setLoading] = useState(!initial && liveProducts.length === 0);

  const load = useCallback(async () => {
    const next = await fetchLiveProducts();
    setProducts(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { products, loading };
}
