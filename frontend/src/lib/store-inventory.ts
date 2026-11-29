import type { StoreProduct } from "./catalog";
import { listInventory } from "./inventory-data";
import { inventoryToStoreProduct } from "./product-mapping";

export async function loadLiveStoreProducts(): Promise<StoreProduct[]> {
  try {
    const payload = await listInventory();
    return payload.products.map(inventoryToStoreProduct);
  } catch {
    return [];
  }
}
