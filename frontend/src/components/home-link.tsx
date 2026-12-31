"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** On the 404 page, which is one built file for every wrong address of the store and the CRM. */
export function HomeLink() {
  const inCrm = useSyncExternalStore(
    subscribe,
    () => location.pathname.startsWith("/crm"),
    () => false,
  );
  return (
    // a plain link: the store and the CRM are separate documents
    <a href={inCrm ? "/crm/" : "/"} className={inCrm ? "font-semibold hover:opacity-80" : "font-semibold underline"}>
      {inCrm ? "Go to the dashboard" : "Go to the home page"}
    </a>
  );
}
