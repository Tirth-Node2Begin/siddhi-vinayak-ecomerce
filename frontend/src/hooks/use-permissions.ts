import { useQuery, type Query } from "@tanstack/react-query";
import { getMe } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";

/** Rights to look at something. Staff, roles and settings have only one right, for looking and changing. */
const LOOK = /\.view$|^(staff|settings)\.manage$/;

/** Who is logged in. Asked again when the tab or the window (shell.tsx) gets the focus, because someone else may have logged in in another tab. */
export const useMe = () =>
  useQuery({
    queryKey: qk.crm.me(),
    queryFn: async ({ client }) => {
      const before = client.getQueryData<Awaited<ReturnType<typeof getMe>>>(qk.crm.me());
      const me = await getMe();
      const others = { predicate: ({ queryKey }: Query) => queryKey[1] !== "me" };
      const lostView = before?.permissions.some((key) => LOOK.test(key) && !me.permissions.includes(key));
      // what was loaded for another person, or before a right to look was taken away, may hold prices this one may not see
      if (before && (before.id !== me.id || lostView)) void client.resetQueries(others);
      // with any other change the pages stay, and with them what is being typed
      else if (before && before.permissions.toSorted().join() !== me.permissions.toSorted().join()) {
        void client.invalidateQueries(others);
      }
      return me;
    },
    staleTime: Infinity,
    refetchOnWindowFocus: "always",
  });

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
