let last = "";

export const rememberVendorList = (search: string) => {
  last = search;
};

/** The vendor list as it was left, so "Vendors" on a vendor leads back to the same filters and page. */
export const lastVendorList = () => `/crm/vendors/${last && `?${last}`}`;
