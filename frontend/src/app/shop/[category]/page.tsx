import type { Metadata } from "next";
import { CategoryView } from "./category-view";
import { loadLiveStoreProducts } from "@/lib/store-inventory";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop | Radiant Regalia Collection"
};

type RouteContext = { params: Promise<{ category: string }> };

export default async function CategoryPage({ params }: RouteContext) {
  const { category } = await params;
  const initialLive = await loadLiveStoreProducts();

  return <CategoryView slug={category} initialLive={initialLive} />;
}
