let last = "";

export const rememberInventoryList = (search: string) => {
  last = search;
};

/** The inventory as it was left, so "Inventory" on a history leads back to the same filters and page. */
export const lastInventoryList = () => `/crm/inventory/${last && `?${last}`}`;
