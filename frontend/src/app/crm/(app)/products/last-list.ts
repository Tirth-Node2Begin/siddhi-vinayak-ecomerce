let last = "";

export const rememberProductList = (search: string) => {
  last = search;
};

/** The product list as it was left, so "Products" on a product leads back to the same filters and page. */
export const lastProductList = () => `/crm/products/${last && `?${last}`}`;
