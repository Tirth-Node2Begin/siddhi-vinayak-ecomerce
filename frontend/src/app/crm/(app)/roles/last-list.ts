let last = "";

export const rememberRoleList = (search: string) => {
  last = search;
};

/** The role list as it was left, so "Roles" on a role leads back to the same search and filter. */
export const lastRoleList = () => `/crm/roles/${last && `?${last}`}`;
