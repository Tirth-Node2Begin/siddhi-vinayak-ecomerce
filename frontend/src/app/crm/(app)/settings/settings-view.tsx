"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Card } from "@/components/ui/card";
import { LoadError } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { getSettings } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import type { SettingsKey } from "@/shared/schemas/settings";
import { Section, SECTIONS } from "./sections";

const KEYS = Object.keys(SECTIONS) as SettingsKey[];
const LAYOUT = "grid items-start gap-4 lg:grid-cols-[13rem_minmax(0,45rem)]";

export function SettingsSkeleton() {
  return (
    <>
      <PageHeader title="Settings" />
      <div aria-busy className={LAYOUT}>
        <Skeleton className="h-11 lg:h-96" />
        <Card className="h-96">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}

export function SettingsView() {
  const asked = useSearchParams().get("section");
  const section = KEYS.find((key) => key === asked) ?? "company";
  const { data: me } = useMe();
  const { can } = usePermissions();
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: qk.crm.settings(),
    queryFn: getSettings,
    enabled: !!me && can("settings.manage"),
  });

  if (!me) return <SettingsSkeleton />;
  if (!can("settings.manage") || (error instanceof ApiError && error.code === "FORBIDDEN")) {
    return <NotAllowed title="Settings" />;
  }
  if (!data && !error) return <SettingsSkeleton />;
  return (
    <>
      <PageHeader title="Settings" />
      {data ? (
        <div className={LAYOUT}>
          <Select
            aria-label="Section"
            className="lg:hidden"
            value={section}
            // through the link of the list, so the question about unsaved changes comes here too
            onValueChange={(key) => document.getElementById(`section-${key}`)?.click()}
            options={KEYS.map((value) => ({ value, label: SECTIONS[value] }))}
          />
          <nav aria-label="Settings sections" className="max-lg:hidden">
            <Card asChild>
              <ul className="flex flex-col gap-1 p-2 md:p-2">
                {KEYS.map((key) => (
                  <li key={key}>
                    <Link
                      id={`section-${key}`}
                      href={`/crm/settings/?section=${key}`}
                      aria-current={key === section ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center rounded-field px-3 text-sm transition hover:bg-bg-muted",
                        key === section && "bg-bg-selected font-semibold hover:bg-bg-selected",
                      )}
                    >
                      {SECTIONS[key]}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </nav>
          <Section key={section} name={section} settings={data} />
        </div>
      ) : (
        <Card>
          <LoadError
            title="Couldn't load the settings."
            reference={error instanceof ApiError ? error.requestId : undefined}
            onRetry={refetch}
            retrying={isFetching}
          />
        </Card>
      )}
    </>
  );
}
