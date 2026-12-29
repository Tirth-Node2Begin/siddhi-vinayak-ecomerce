let last = "";

export const rememberStaffList = (search: string) => {
  last = search;
};

/** The staff list as it was left, so "Staff" on a person leads back to the same filters and page. */
export const lastStaffList = () => `/crm/staff/${last && `?${last}`}`;
