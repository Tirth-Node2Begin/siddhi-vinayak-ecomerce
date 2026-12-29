let last = "";

export const rememberPurchaseList = (search: string) => {
  last = search;
};

/** The purchase list as it was left, so "Purchases" on a purchase leads back to the same filters and page. */
export const lastPurchaseList = () => `/crm/purchases/${last && `?${last}`}`;
