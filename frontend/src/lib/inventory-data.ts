import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ApiRequestError } from "./api-error";
import { type MutationResult, withDatabaseFallback } from "./db-fallback";
import { deleteLocalUpload } from "./uploads";
import type {
  CreateInventoryInput,
  DeleteInventoryResult,
  InventoryPayload,
  InventoryProduct,
  InventoryVariant,
  InventoryVariantWithProduct,
  UpdateProductInput,
  UpdateVariantInput
} from "./inventory-types";

type DecimalLike = { toFixed(digits: number): string };

type VariantRecord = {
  id: string;
  productId: string;
  sku: string;
  size: string;
  color: string;
  inventoryCount: number;
  variantPrice: DecimalLike;
  createdAt: Date;
};

type ProductRecord = {
  id: string;
  title: string;
  description: string;
  categoryId: string | null;
  imageUrl: string | null;
  basePrice: DecimalLike;
  isArchived: boolean;
  createdAt: Date;
  category: { id: string; name: string; slug: string } | null;
  variants: VariantRecord[];
};

type MockState = { products: InventoryProduct[] };

function frontendRoot(): string {
  const cwd = process.cwd();

  if (existsSync(path.join(cwd, "src", "app"))) return cwd;

  const nested = path.join(cwd, "frontend");

  if (existsSync(path.join(nested, "src", "app"))) return nested;

  return cwd;
}

function mockStorePath(): string {
  return path.join(frontendRoot(), "data", "inventory-store.json");
}

function persistMockState(state: MockState): void {
  const file = mockStorePath();
  mkdirSync(path.dirname(file), { recursive: true });

  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  renameSync(temp, file);
}

function readMockState(): MockState | null {
  try {
    const parsed = JSON.parse(readFileSync(mockStorePath(), "utf8")) as Partial<MockState>;

    if (!Array.isArray(parsed.products)) return null;

    return { products: parsed.products };
  } catch {
    return null;
  }
}

const variantSelect = {
  id: true,
  productId: true,
  sku: true,
  size: true,
  color: true,
  inventoryCount: true,
  variantPrice: true,
  createdAt: true
} as const;

export class InventoryRequestError extends ApiRequestError {
  constructor(status: number, message: string) {
    super(status, message);
    this.name = "InventoryRequestError";
  }
}

async function database() {
  const { prisma } = await import("../../../database/client");
  return prisma;
}

type DerivedFields =
  | "price"
  | "sku"
  | "size"
  | "color"
  | "inventoryCount"
  | "variantCount"
  | "stockTotal";

type ProductSeed = Omit<InventoryProduct, DerivedFields> &
  Partial<Pick<InventoryProduct, DerivedFields>>;

function refreshProduct(product: ProductSeed): InventoryProduct {
  const primary = product.variants[0];

  return {
    ...product,
    price: product.basePrice,
    sku: primary?.sku ?? "",
    size: primary?.size ?? "",
    color: primary?.color ?? "",
    inventoryCount: primary?.inventoryCount ?? 0,
    variantCount: product.variants.length,
    stockTotal: product.variants.reduce(
      (total, variant) => total + variant.inventoryCount,
      0
    )
  };
}

function seedMockState(): MockState {
  const now = Date.now();
  const at = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString();

  const trenchId = "mock-product-trench";
  const dressId = "mock-product-dress";
  const knitId = "mock-product-knit";

  return {
    products: [
      refreshProduct({
        id: trenchId,
        title: "Beige Trench Coat",
        description: "Belted longline trench in warm beige.",
        category: "Outerwear",
        categoryId: "mock-category-outerwear",
        imageUrl: "/products/trench-coat.jpg",
        basePrice: 12999,
        price: 12999,
        sku: "OUT-TRENCH-M-BEIGE",
        size: "M",
        color: "Beige",
        inventoryCount: 12,
        isArchived: false,
        createdAt: at(2),
        variantCount: 0,
        stockTotal: 0,
        variants: [
          {
            id: "mock-variant-trench-m",
            productId: trenchId,
            sku: "OUT-TRENCH-M-BEIGE",
            size: "M",
            color: "Beige",
            inventoryCount: 12,
            variantPrice: 12999,
            createdAt: at(2)
          },
          {
            id: "mock-variant-trench-l",
            productId: trenchId,
            sku: "OUT-TRENCH-L-BEIGE",
            size: "L",
            color: "Beige",
            inventoryCount: 6,
            variantPrice: 12999,
            createdAt: at(3)
          }
        ]
      }),
      refreshProduct({
        id: dressId,
        title: "Pleated Midi Dress",
        description: "Fluid pleated midi with a tie waist.",
        category: "Dresses",
        categoryId: "mock-category-dresses",
        imageUrl: "/products/pleated-midi-dress.jpg",
        basePrice: 8999,
        price: 8999,
        sku: "DRE-MIDI-S-SAGE",
        size: "S",
        color: "Sage",
        inventoryCount: 4,
        isArchived: false,
        createdAt: at(20),
        variantCount: 0,
        stockTotal: 0,
        variants: [
          {
            id: "mock-variant-dress-s",
            productId: dressId,
            sku: "DRE-MIDI-S-SAGE",
            size: "S",
            color: "Sage",
            inventoryCount: 4,
            variantPrice: 8999,
            createdAt: at(20)
          },
          {
            id: "mock-variant-dress-m",
            productId: dressId,
            sku: "DRE-MIDI-M-SAGE",
            size: "M",
            color: "Sage",
            inventoryCount: 18,
            variantPrice: 8999,
            createdAt: at(21)
          }
        ]
      }),
      refreshProduct({
        id: knitId,
        title: "Ribbed Knit Top",
        description: "Soft rib-knit crew neck.",
        category: "Tops",
        categoryId: "mock-category-tops",
        imageUrl: "/products/ribbed-knit-top.jpg",
        basePrice: 4599,
        price: 4599,
        sku: "TOP-RIB-XS-CREAM",
        size: "XS",
        color: "Cream",
        inventoryCount: 0,
        isArchived: false,
        createdAt: at(50),
        variantCount: 0,
        stockTotal: 0,
        variants: [
          {
            id: "mock-variant-knit-xs",
            productId: knitId,
            sku: "TOP-RIB-XS-CREAM",
            size: "XS",
            color: "Cream",
            inventoryCount: 0,
            variantPrice: 4599,
            createdAt: at(50)
          },
          {
            id: "mock-variant-knit-m",
            productId: knitId,
            sku: "TOP-RIB-M-CREAM",
            size: "M",
            color: "Cream",
            inventoryCount: 3,
            variantPrice: 4599,
            createdAt: at(51)
          }
        ]
      })
    ]
  };
}

function mockState(): MockState {
  const existing = readMockState();

  if (existing) return existing;

  const seeded = seedMockState();
  persistMockState(seeded);
  return seeded;
}

function decimalToNumber(value: DecimalLike): number {
  return Number(value.toFixed(2));
}

function categorySlug(category: string): string {
  return category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function serializeVariant(variant: VariantRecord): InventoryVariant {
  return {
    id: variant.id,
    productId: variant.productId,
    sku: variant.sku,
    size: variant.size,
    color: variant.color,
    inventoryCount: variant.inventoryCount,
    variantPrice: decimalToNumber(variant.variantPrice),
    createdAt: variant.createdAt.toISOString()
  };
}

function serializeProduct(product: ProductRecord): InventoryProduct {
  return refreshProduct({
    id: product.id,
    title: product.title,
    description: product.description,
    category: product.category?.name ?? "Uncategorized",
    categoryId: product.categoryId,
    imageUrl: product.imageUrl,
    basePrice: decimalToNumber(product.basePrice),
    price: decimalToNumber(product.basePrice),
    isArchived: product.isArchived,
    createdAt: product.createdAt.toISOString(),
    variantCount: 0,
    stockTotal: 0,
    variants: product.variants.map(serializeVariant)
  });
}

export async function listInventory(): Promise<InventoryPayload> {
  const result = await withDatabaseFallback(
    async () => {
      const prisma = await database();
      const products = await prisma.product.findMany({
        where: { isArchived: false },
        orderBy: { createdAt: "desc" },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          variants: { select: variantSelect, orderBy: { createdAt: "desc" } }
        }
      });

      return products.map(serializeProduct);
    },
    () =>
      mockState()
        .products.filter((product) => !product.isArchived)
        .map(refreshProduct)
  );

  return {
    currency: process.env.STORE_CURRENCY ?? "KSh",
    count: result.data.length,
    products: result.data,
    source: result.source,
    ...(result.warning ? { warning: result.warning } : {})
  };
}

async function createWithPrisma(input: CreateInventoryInput): Promise<InventoryProduct> {
  const prisma = await database();
  const price = input.basePrice.toFixed(2);

  const product = await prisma.$transaction(async (tx) => {
    let tenantId = input.tenantId;

    if (tenantId) {
      const tenant = await tx.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true }
      });

      if (!tenant) {
        throw new InventoryRequestError(400, "tenantId does not reference an existing tenant");
      }
    } else {
      const configuredTenantId = process.env.INVENTORY_TENANT_ID;

      if (configuredTenantId) {
        const tenant = await tx.tenant.findUnique({
          where: { id: configuredTenantId },
          select: { id: true }
        });

        if (!tenant) {
          throw new InventoryRequestError(
            409,
            "INVENTORY_TENANT_ID does not reference an existing tenant"
          );
        }

        tenantId = tenant.id;
      } else {
        const tenant =
          (await tx.tenant.findFirst({
            where: { slug: "radiant-regalia-collection" },
            select: { id: true }
          })) ??
          (await tx.tenant.findFirst({
            select: { id: true },
            orderBy: { slug: "asc" }
          }));

        if (!tenant) {
          throw new InventoryRequestError(
            409,
            "No tenant exists. Seed the database or set INVENTORY_TENANT_ID."
          );
        }

        tenantId = tenant.id;
      }
    }

    const slug = categorySlug(input.category);
    const category = await tx.category.upsert({
      where: { slug },
      update: { name: input.category },
      create: { name: input.category, slug }
    });

    return tx.product.create({
      data: {
        tenantId,
        categoryId: category.id,
        title: input.title,
        description: input.description ?? "",
        imageUrl: input.imageUrl ?? null,
        basePrice: price,
        variants: {
          create: [
            {
              sku: input.sku,
              size: input.size,
              color: input.color,
              inventoryCount: input.inventoryCount,
              variantPrice: price
            }
          ]
        }
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        variants: { select: variantSelect, orderBy: { createdAt: "desc" } }
      }
    });
  });

  return serializeProduct(product);
}

function createMock(input: CreateInventoryInput): InventoryProduct {
  const store = mockState();
  const duplicateSku = store.products.some((product) =>
    product.variants.some(
      (variant) => variant.sku.toLowerCase() === input.sku.toLowerCase()
    )
  );

  if (duplicateSku) {
    throw new InventoryRequestError(409, "A product with that SKU already exists");
  }

  const productId = randomUUID();
  const createdAt = new Date().toISOString();

  const product = refreshProduct({
    id: productId,
    title: input.title,
    description: input.description ?? "",
    category: input.category,
    categoryId: randomUUID(),
    imageUrl: input.imageUrl ?? null,
    basePrice: input.basePrice,
    isArchived: false,
    createdAt,
    variantCount: 0,
    stockTotal: 0,
    variants: [
      {
        id: randomUUID(),
        productId,
        sku: input.sku,
        size: input.size,
        color: input.color,
        inventoryCount: input.inventoryCount,
        variantPrice: input.basePrice,
        createdAt
      }
    ]
  });

  store.products.unshift(product);
  persistMockState(store);
  return product;
}

export async function createInventoryItem(
  input: CreateInventoryInput
): Promise<MutationResult<InventoryProduct>> {
  return withDatabaseFallback(
    () => createWithPrisma(input),
    () => createMock(input)
  );
}

async function updateVariantWithPrisma(
  id: string,
  input: UpdateVariantInput
): Promise<InventoryVariantWithProduct> {
  const prisma = await database();
  const data: { inventoryCount?: number; variantPrice?: string } = {};

  if (input.inventoryCount !== undefined) data.inventoryCount = input.inventoryCount;
  if (input.variantPrice !== undefined) data.variantPrice = input.variantPrice.toFixed(2);

  const variant = await prisma.productVariant.update({
    where: { id },
    data,
    select: {
      ...variantSelect,
      product: { select: { id: true, title: true } }
    }
  });

  return { ...serializeVariant(variant), productTitle: variant.product.title };
}

function updateMockVariant(
  id: string,
  input: UpdateVariantInput
): InventoryVariantWithProduct {
  const store = mockState();

  for (let productIndex = 0; productIndex < store.products.length; productIndex += 1) {
    const product = store.products[productIndex];
    const variantIndex = product.variants.findIndex((variant) => variant.id === id);

    if (variantIndex < 0) continue;

    const current = product.variants[variantIndex];
    const updated: InventoryVariant = {
      ...current,
      ...(input.inventoryCount !== undefined
        ? { inventoryCount: input.inventoryCount }
        : {}),
      ...(input.variantPrice !== undefined ? { variantPrice: input.variantPrice } : {})
    };

    const variants = [...product.variants];
    variants[variantIndex] = updated;

    store.products[productIndex] = refreshProduct({ ...product, variants });
    persistMockState(store);

    return { ...updated, productTitle: product.title };
  }

  throw new InventoryRequestError(404, "Product variant not found");
}

export async function updateInventoryVariant(
  id: string,
  input: UpdateVariantInput
): Promise<MutationResult<InventoryVariantWithProduct>> {
  return withDatabaseFallback(
    () => updateVariantWithPrisma(id, input),
    () => updateMockVariant(id, input)
  );
}

async function updateProductWithPrisma(
  id: string,
  input: UpdateProductInput
): Promise<InventoryProduct> {
  const prisma = await database();

  const product = await prisma.$transaction(async (tx) => {
    const data: {
      title?: string;
      description?: string;
      imageUrl?: string | null;
      basePrice?: string;
      category?: { connect: { id: string } };
    } = {};

    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = input.description;
    if (input.imageUrl !== undefined) data.imageUrl = input.imageUrl;
    if (input.basePrice !== undefined) data.basePrice = input.basePrice.toFixed(2);

    if (input.category !== undefined) {
      const slug = categorySlug(input.category);
      const category = await tx.category.upsert({
        where: { slug },
        update: { name: input.category },
        create: { name: input.category, slug }
      });

      data.category = { connect: { id: category.id } };
    }

    const previous = await tx.product.findUnique({
      where: { id },
      select: { imageUrl: true }
    });

    const updated = await tx.product.update({
      where: { id },
      data,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        variants: { select: variantSelect, orderBy: { createdAt: "desc" } }
      }
    });

    if (
      input.imageUrl !== undefined &&
      previous?.imageUrl &&
      previous.imageUrl !== input.imageUrl
    ) {
      deleteLocalUpload(previous.imageUrl);
    }

    return updated;
  });

  return serializeProduct(product);
}

function updateMockProduct(id: string, input: UpdateProductInput): InventoryProduct {
  const store = mockState();
  const productIndex = store.products.findIndex((product) => product.id === id);

  if (productIndex < 0) {
    throw new InventoryRequestError(404, "Product not found");
  }

  const product = store.products[productIndex];
  const previousImageUrl = product.imageUrl;
  const updated = refreshProduct({
    ...product,
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.category !== undefined ? { category: input.category } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
    ...(input.basePrice !== undefined ? { basePrice: input.basePrice } : {})
  });

  store.products[productIndex] = updated;
  persistMockState(store);

  if (
    input.imageUrl !== undefined &&
    previousImageUrl &&
    previousImageUrl !== input.imageUrl
  ) {
    deleteLocalUpload(previousImageUrl);
  }

  return updated;
}

export async function updateInventoryProduct(
  id: string,
  input: UpdateProductInput
): Promise<MutationResult<InventoryProduct>> {
  return withDatabaseFallback(
    () => updateProductWithPrisma(id, input),
    () => updateMockProduct(id, input)
  );
}

async function deleteVariantWithPrisma(id: string): Promise<DeleteInventoryResult> {
  const prisma = await database();

  return prisma.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({
      where: { id },
      select: { id: true, productId: true, sku: true }
    });

    if (!variant) {
      throw new InventoryRequestError(404, "Product variant not found");
    }

    const remaining = await tx.productVariant.count({
      where: { productId: variant.productId }
    });

    if (remaining <= 1) {
      await tx.product.update({
        where: { id: variant.productId },
        data: { isArchived: true }
      });

      return {
        action: "archived-product" as const,
        productId: variant.productId,
        variantId: variant.id,
        sku: variant.sku
      };
    }

    await tx.productVariant.delete({ where: { id } });

    return {
      action: "deleted-variant" as const,
      productId: variant.productId,
      variantId: variant.id,
      sku: variant.sku
    };
  });
}

function deleteMockVariant(id: string): DeleteInventoryResult {
  const store = mockState();

  for (let productIndex = 0; productIndex < store.products.length; productIndex += 1) {
    const product = store.products[productIndex];
    const variant = product.variants.find((item) => item.id === id);

    if (!variant) continue;

    if (product.variants.length <= 1) {
      store.products[productIndex] = refreshProduct({ ...product, isArchived: true });
      persistMockState(store);

      return {
        action: "archived-product",
        productId: product.id,
        variantId: variant.id,
        sku: variant.sku
      };
    }

    store.products[productIndex] = refreshProduct({
      ...product,
      variants: product.variants.filter((item) => item.id !== id)
    });
    persistMockState(store);

    return {
      action: "deleted-variant",
      productId: product.id,
      variantId: variant.id,
      sku: variant.sku
    };
  }

  throw new InventoryRequestError(404, "Product variant not found");
}

export async function deleteInventoryVariant(
  id: string
): Promise<MutationResult<DeleteInventoryResult>> {
  return withDatabaseFallback(
    () => deleteVariantWithPrisma(id),
    () => deleteMockVariant(id)
  );
}

async function deleteProductWithPrisma(id: string): Promise<DeleteInventoryResult> {
  const prisma = await database();
  const product = await prisma.product.delete({
    where: { id },
    select: { id: true, title: true, imageUrl: true }
  });

  deleteLocalUpload(product.imageUrl);

  return {
    action: "deleted-product",
    productId: product.id,
    title: product.title,
    imageUrl: product.imageUrl
  };
}

function deleteMockProduct(id: string): DeleteInventoryResult {
  const store = mockState();
  const productIndex = store.products.findIndex((product) => product.id === id);

  if (productIndex < 0) {
    throw new InventoryRequestError(404, "Product not found");
  }

  const [product] = store.products.splice(productIndex, 1);
  persistMockState(store);
  deleteLocalUpload(product.imageUrl);

  return {
    action: "deleted-product",
    productId: product.id,
    title: product.title,
    imageUrl: product.imageUrl
  };
}

export async function deleteInventoryProduct(
  id: string
): Promise<MutationResult<DeleteInventoryResult>> {
  return withDatabaseFallback(
    () => deleteProductWithPrisma(id),
    () => deleteMockProduct(id)
  );
}
