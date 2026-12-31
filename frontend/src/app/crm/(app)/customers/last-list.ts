let last = "";

export const rememberCustomerList = (search: string) => {
  last = search;
};

/** The customer list as it was left, so "Customers" on a customer leads back to the same filters and page. */
export const lastCustomerList = () => `/crm/customers/${last && `?${last}`}`;
