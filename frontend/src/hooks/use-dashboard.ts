import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getDashboard, type Period } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";

/** What is waiting right now is the same in every period, so the menu, the bell and the cards all ask for "week". */
export const useDashboard = (period: Period = "week") =>
  useQuery({
    queryKey: qk.crm.dashboard(period),
    queryFn: () => getDashboard(period),
    placeholderData: keepPreviousData,
  });
