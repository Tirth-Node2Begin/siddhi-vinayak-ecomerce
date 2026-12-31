import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getDashboard, type Period } from "@/lib/crm-api";
import { useMe } from "@/hooks/use-permissions";
import { qk } from "@/lib/query-keys";

/** What is waiting right now is the same in every period, so the menu, the bell and the cards all ask for "week". */
export function useDashboard(period: Period = "week") {
  const { data: me } = useMe();
  return useQuery({
    queryKey: qk.crm.dashboard(period),
    queryFn: () => getDashboard(period),
    placeholderData: keepPreviousData,
    enabled: !!me && !me.mustChangePassword && me.permissions.includes("dashboard.view"),
  });
}
