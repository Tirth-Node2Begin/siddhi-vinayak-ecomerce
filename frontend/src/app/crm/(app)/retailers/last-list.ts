let last = "";

export const rememberRetailerList = (search: string) => {
  last = search;
};

/** The retailer list as it was left, so "Retailers" on a review leads back to the same filters and page. */
export const lastRetailerList = () => `/crm/retailers/${last && `?${last}`}`;
