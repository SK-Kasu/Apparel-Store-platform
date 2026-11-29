import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  deleteInventoryProduct,
  deleteInventoryVariant,
  InventoryRequestError,
  updateInventoryProduct,
  updateInventoryVariant
} from "@/lib/inventory-data";
import { requireStaff } from "@/lib/staff-auth";
import {
  asChoice,
  asNumber,
  asText,
  CATEGORY_OPTIONS,
  inventoryErrorResponse,
  readJsonBody
} from "@/lib/inventory-http";
import type { UpdateProductInput, UpdateVariantInput } from "@/lib/inventory-types";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };
type InventoryKind = "variant" | "product";

function readKind(
  body: Record<string, unknown>,
  request: Request,
  fallback: InventoryKind
): InventoryKind {
  const raw = body.kind ?? new URL(request.url).searchParams.get("kind") ?? undefined;

  if (raw !== undefined) {
    if (raw === "variant") return "variant";
    if (raw === "product") return "product";

    throw new InventoryRequestError(400, "kind must be 'variant' or 'product'");
  }

  const hasVariantFields =
    body.inventoryCount !== undefined || body.variantPrice !== undefined;
  const hasProductFields =
    body.title !== undefined ||
    body.category !== undefined ||
    body.basePrice !== undefined ||
    body.price !== undefined ||
    body.description !== undefined ||
    body.imageUrl !== undefined;

  if (hasVariantFields) return "variant";
  if (hasProductFields) return "product";

  return fallback;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    await requireStaff();

    const { id } = await params;
    const body = await readJsonBody(request);
    const kind = readKind(body, request, "variant");

    if (kind === "variant") {
      const input: UpdateVariantInput = {};

      if (body.inventoryCount !== undefined) {
        input.inventoryCount = asNumber(body.inventoryCount, "inventoryCount", {
          integer: true
        });
      }

      if (body.variantPrice !== undefined) {
        input.variantPrice = asNumber(body.variantPrice, "variantPrice", { min: 0.01 });
      }

      if (input.inventoryCount === undefined && input.variantPrice === undefined) {
        throw new InventoryRequestError(400, "Provide inventoryCount or variantPrice");
      }

      const result = await updateInventoryVariant(id, input);

      revalidatePath("/");
      revalidatePath("/shop/[category]", "page");

      return NextResponse.json({
        variant: result.data,
        source: result.source,
        ...(result.warning ? { warning: result.warning } : {})
      });
    }

    const input: UpdateProductInput = {};

    if (body.title !== undefined) {
      input.title = asText(body.title, "title", { min: 2, max: 200 });
    }

    if (body.category !== undefined) {
      input.category = asChoice(body.category, CATEGORY_OPTIONS, "category");
    }

    if (body.basePrice !== undefined || body.price !== undefined) {
      input.basePrice = asNumber(body.basePrice ?? body.price, "basePrice", { min: 0.01 });
    }

    if (body.description !== undefined) {
      input.description = asText(body.description, "description", { min: 0, max: 2000 });
    }

    if (body.imageUrl !== undefined) {
      input.imageUrl =
        body.imageUrl === null || body.imageUrl === ""
          ? null
          : asText(body.imageUrl, "imageUrl", { min: 1, max: 2000 });
    }

    if (
      input.title === undefined &&
      input.category === undefined &&
      input.basePrice === undefined &&
      input.description === undefined &&
      input.imageUrl === undefined
    ) {
      throw new InventoryRequestError(
        400,
        "Provide title, category, basePrice, description, or imageUrl"
      );
    }

    const result = await updateInventoryProduct(id, input);

    revalidatePath("/");
    revalidatePath("/shop/[category]", "page");

    return NextResponse.json({
      product: result.data,
      source: result.source,
      ...(result.warning ? { warning: result.warning } : {})
    });
  } catch (error) {
    return inventoryErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    await requireStaff();

    const { id } = await params;
    const body = await readJsonBody(request);
    const kind = readKind(body, request, "product");
    const result =
      kind === "product"
        ? await deleteInventoryProduct(id)
        : await deleteInventoryVariant(id);

    revalidatePath("/");
    revalidatePath("/shop/[category]", "page");

    return NextResponse.json({
      ...result.data,
      source: result.source,
      ...(result.warning ? { warning: result.warning } : {})
    });
  } catch (error) {
    return inventoryErrorResponse(error);
  }
}
