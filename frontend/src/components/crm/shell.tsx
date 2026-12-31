"use client";

import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname, useRouter, useSelectedLayoutSegment } from "next/navigation";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { LoadError } from "@/components/ui/empty-state";
import { useMe } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { qk } from "@/lib/query-keys";
import { firstPage } from "./menu";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";

const isLoggedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

function makeQueryClient() {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      // the login ran out, a right was taken away, or the password was reset, while the CRM was open: asking for the
      // account again leads to the login page or the new password, or clears what this person may no longer see (useMe)
      onError: (error, { queryKey }) => {
        const refused =
          isLoggedOut(error) ||
          (error instanceof ApiError && ["FORBIDDEN", "PASSWORD_CHANGE_REQUIRED"].includes(error.code));
        if (refused && queryKey[1] !== "me") void client.invalidateQueries({ queryKey: qk.crm.me() });
      },
    }),
    defaultOptions: {
      // "always": without internet a request fails and says so. Normally it waits, and a dialog that saves can't be closed.
      queries: {
        staleTime: 30_000,
        // a refusal (4xx) stays a refusal
        retry: (failed, error) =>
          failed < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
        networkMode: "always",
      },
      mutations: { networkMode: "always" },
    },
  });
  return client;
}

/** Without the account there are no permissions, so no page can say what to show. */
function Page({ children }: { children: ReactNode }) {
  const { data: me, error, isFetching, refetch } = useMe();
  // another person in the same tab starts with fresh pages, without what the first one typed
  const [person, setPerson] = useState({ id: me?.id, changes: 0 });
  if (me && me.id !== person.id) {
    setPerson({ id: me.id, changes: person.id === undefined ? 0 : person.changes + 1 });
  }

  const router = useRouter();
  const pathname = usePathname();
  // a temporary password opens nothing else, and a role of the shop's own may leave out the dashboard
  const elsewhere = !me
    ? undefined
    : me.mustChangePassword
      ? "/crm/account/"
      : pathname === "/crm/" && !me.permissions.includes("dashboard.view")
        ? firstPage(me.permissions).href
        : undefined;
  const moving = elsewhere !== undefined && elsewhere !== pathname;
  useEffect(() => {
    if (moving) router.replace(elsewhere);
  }, [moving, elsewhere, router]);

  const loggedOut = isLoggedOut(error);
  useEffect(() => {
    // a new document, so nothing of this login stays in memory. A form with unsaved changes asks first.
    if (loggedOut) location.replace(`/crm/login/?next=${encodeURIComponent(location.pathname + location.search)}`);
  }, [loggedOut]);

  if (moving) return null;
  if (me || !error) return <Fragment key={person.changes}>{children}</Fragment>;
  if (loggedOut) return null;
  return (
    <>
      <h1 className="sr-only">Siddhi Vinayak CRM</h1>
      <Card className="mt-4 lg:mt-15">
        <LoadError title="Couldn't load your account." onRetry={refetch} retrying={isFetching} />
      </Card>
    </>
  );
}

/** Everything around a CRM page: menu, top bar, and the data and address the pages share. */
export function Shell({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const dashboard = segment === null;
  const [queryClient] = useState(makeQueryClient);
  useEffect(() => {
    // TanStack Query only hears when a tab is hidden and shown. With two windows side by side neither is ever hidden.
    const ask = () => void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
    addEventListener("focus", ask);
    return () => removeEventListener("focus", ask);
  }, [queryClient]);
  const page = (
    <main id="main" tabIndex={-1} className="outline-none max-md:has-data-bottom-bar:pb-24">
      <Page>{children}</Page>
    </main>
  );
  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>
        <a
          href="#main"
          className="fixed top-3 left-3 z-50 rounded-control bg-crm-action px-5 py-3 text-sm font-semibold text-bg not-focus:sr-only"
        >
          Skip to content
        </a>
        {segment === "account" ? (
          <div className="mx-auto grid min-h-dvh max-w-lg items-center px-4 py-6">{page}</div>
        ) : (
          <div className="lg:flex">
            <Sidebar />
            <div
              data-dashboard={dashboard || undefined}
              className="relative mx-auto max-w-[1440px] min-w-0 flex-1 px-4 pb-6 md:px-6 lg:[--tools:10rem] lg:data-dashboard:[--tools:30rem] xl:data-dashboard:[--tools:33rem]"
            >
              <TopBar dashboard={dashboard} />
              {/* room for the buttons that stay at the bottom of the screen on phones */}
              {page}
            </div>
          </div>
        )}
      </NuqsAdapter>
    </QueryClientProvider>
  );
}
