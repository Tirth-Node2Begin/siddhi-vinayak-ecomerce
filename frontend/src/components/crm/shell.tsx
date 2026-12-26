"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { LoadError } from "@/components/ui/empty-state";
import { useMe } from "@/hooks/use-permissions";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";

/** Without the account there are no permissions, so no page can say what to show. */
function Page({ children }: { children: ReactNode }) {
  const { isError, isFetching, refetch } = useMe();
  if (!isError) return children;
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
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // "always": without internet a request fails and says so. Normally it waits, and a dialog that saves can't be closed.
          queries: { staleTime: 30_000, retry: 1, networkMode: "always" },
          mutations: { networkMode: "always" },
        },
      }),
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
        <div className="md:flex">
          <Sidebar />
          <div className="relative mx-auto max-w-[1440px] min-w-0 flex-1 px-4 pb-6 md:px-6 lg:[--tools:33rem] min-[90rem]:[--tools:38.5rem]">
            <TopBar />
            {/* room for the buttons that stay at the bottom of the screen on phones */}
            <main id="main" tabIndex={-1} className="outline-none max-md:has-data-bottom-bar:pb-24">
              <Page>{children}</Page>
            </main>
          </div>
        </div>
      </NuqsAdapter>
    </QueryClientProvider>
  );
}
