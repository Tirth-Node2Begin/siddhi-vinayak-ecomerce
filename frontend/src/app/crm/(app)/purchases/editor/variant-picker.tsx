import { Lookup, type LookupProps } from "@/components/crm/lookup";
import { usePermissions } from "@/hooks/use-permissions";
import { getInventory, type InventoryItem } from "@/lib/crm-api";
import { formatQuantity } from "@/lib/format";
import { qk } from "@/lib/query-keys";

/** Finds a SKU that can still be bought. */
export function VariantPicker(props: Omit<LookupProps<InventoryItem>, "value">) {
  const { needs } = usePermissions();
  const missing = needs("catalog.view");
  if (missing) return <p className="text-sm text-text-secondary">You can&apos;t search for SKUs. {missing}.</p>;
  return (
    <Lookup<InventoryItem>
      {...props}
      value={null}
      placeholder="Search by SKU, product or model"
      queryKey={(search) => qk.crm.inventory({ ...search, active: true })}
      queryFn={(search) => getInventory({ ...search, active: true })}
      text={(item) => item.sku}
      option={(item) => (
        <>
          <span className="font-mono">{item.sku}</span>
          <span className="block text-xs text-text-secondary">
            {item.productName} · {item.variantLabel} · {formatQuantity(item.stockOnHand, item.unit)} on hand
          </span>
        </>
      )}
      none="No active SKU matches."
    />
  );
}
