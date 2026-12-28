type Prices = { mrpPaise: number | null; customerPricePaise: number | null; retailerPricePaise: number | null };

/** ₹21,00,000: what fits into the column (database.md) */
export const MAX_PRICE_PAISE = 210_000_000;

/** The rules between the three prices of a variant, all without GST. The same as PriceRules.php. */
export function priceErrors(prices: Prices): Partial<Record<keyof Prices, string>> {
  const { mrpPaise: mrp, customerPricePaise: customer, retailerPricePaise: retailer } = prices;
  const errors: Partial<Record<keyof Prices, string>> = {};
  for (const [field, paise] of Object.entries(prices) as [keyof Prices, number | null][]) {
    if (paise !== null && paise < 1) errors[field] = "Enter a price above ₹0.";
    else if (paise !== null && paise > MAX_PRICE_PAISE) errors[field] = "Enter ₹21,00,000 or less.";
  }
  if (customer === null && retailer !== null) errors.customerPricePaise ??= "Fill in both prices, or leave both empty.";
  if (retailer === null && customer !== null) errors.retailerPricePaise ??= "Fill in both prices, or leave both empty.";
  if (customer !== null && retailer !== null && retailer > customer) {
    errors.retailerPricePaise ??= "The retailer price can't be above the customer price.";
  }
  if (mrp !== null && customer !== null && customer > mrp) {
    errors.mrpPaise ??= "The MRP can't be below the customer price.";
  }
  return errors;
}
