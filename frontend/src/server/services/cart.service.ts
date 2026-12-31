import "server-only";

import type { CartItemInput } from "@/shared/schemas/cart";
import type { CartLine, CartPreview } from "@/shared/types/cart";
import type { Viewer } from "@/server/auth/viewer";
import { getPublicSettings } from "@/server/services/settings.service";
import { toViewerLineTotal, toViewerPrice } from "@/server/services/pricing.service";
import { getCatalogue } from "@/server/catalog/catalogue";
import type { ProductRow, VariantRow } from "@/server/catalog/sample-data";
import { MAX_LINE_QUANTITY } from "@/shared/schemas/cart";

type Found = { product: Extract<ProductRow, { kind: "BUYABLE" }>; variant: VariantRow };

function findVariant(products: ProductRow[], variantId: string): Found | null {
  for (const product of products) {
    if (!product.published || product.kind !== "BUYABLE") continue;
    const variant = product.variants.find((v) => v.id === variantId && v.active);
    if (variant) return { product, variant };
  }
  return null;
}

/**
 * Prices a guest cart for the current viewer without saving anything
 * (POST /store/cart/preview, backend.md §7.3). The browser only ever sends
 * variant ids and quantities; prices always come from here.
 */
export async function previewCart(items: CartItemInput[], viewer: Viewer): Promise<CartPreview> {
  const { pricing } = await getPublicSettings();
  const { products, brands } = await getCatalogue();

  // Merge repeated variants, keeping first-seen order.
  const merged = new Map<string, number>();
  for (const item of items) {
    merged.set(item.variantId, Math.min(MAX_LINE_QUANTITY, (merged.get(item.variantId) ?? 0) + item.quantity));
  }

  const lines: CartLine[] = [];
  const unavailable: string[] = [];

  for (const [variantId, requested] of merged) {
    const found = findVariant(products, variantId);
    if (!found) {
      unavailable.push(variantId);
      continue;
    }
    const { product, variant } = found;
    const unitPrice = toViewerPrice(variant, product, viewer, pricing);
    const stock = Math.max(0, variant.stockOnHand);
    const quantity = Math.min(requested, stock);

    lines.push({
      variantId,
      sku: variant.sku,
      productSlug: product.slug,
      productName: product.name,
      brandName: brands.find((b) => b.slug === product.brandSlug)?.name ?? product.brandSlug,
      variantLabel: variant.label,
      optionName: product.optionName,
      image: product.gallery[0],
      unitPrice,
      quantity,
      lineTotalPaise: toViewerLineTotal(variant, product, viewer, pricing, quantity),
      notice:
        stock === 0
          ? { code: "OUT_OF_STOCK" }
          : quantity < requested
            ? { code: "ONLY_N_LEFT", available: stock }
            : undefined,
    });
  }

  return {
    lines,
    unavailable,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    subtotalPaise: lines.reduce((sum, l) => sum + l.lineTotalPaise, 0),
    displayMode: viewer.buyerType === "RETAILER" ? pricing.retailerDisplay : pricing.customerDisplay,
  };
}
