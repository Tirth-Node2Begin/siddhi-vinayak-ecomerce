let last = "";

export const rememberList = (search: string) => {
  last = search;
};

/** The order list as it was left, so "Orders" on an order leads back to the same filters and page. */
export const lastList = () => `/crm/orders/${last && `?${last}`}`;
