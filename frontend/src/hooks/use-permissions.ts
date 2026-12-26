import { useQuery } from "@tanstack/react-query";
import { getMe } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";

export const useMe = () => useQuery({ queryKey: qk.crm.me(), queryFn: getMe, staleTime: Infinity });

/** Decides what to show. The server checks every request again. */
export function usePermissions() {
  const { data: me } = useMe();
  // yes while loading, so nothing is greyed out for a moment
  const can = (key: PermissionKey) => me?.permissions.includes(key) ?? true;
  return {
    can,
    /** For the tooltip of a button that is off; "" when it is allowed. */
    needs: (key: PermissionKey) =>
      can(key) ? "" : `Needs permission: ${PERMISSIONS.find((permission) => permission.key === key)?.label}`,
  };
}
