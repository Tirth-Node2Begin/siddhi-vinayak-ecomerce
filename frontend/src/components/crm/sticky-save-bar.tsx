"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/** Asks before links, the Back button or closing the tab throw away what was typed. */
export function LeaveQuestion({ onLeave }: { onLeave?: () => void }) {
  const router = useRouter();
  const [leave, setLeave] = useState<{ go: () => void }>();
  const leaving = useRef(false);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const link = (event.target as Element).closest("a");
      const sameTab = event.button === 0 && !(event.ctrlKey || event.metaKey || event.shiftKey);
      if (leaving.current || !sameTab || !link || link.target === "_blank" || link.origin !== location.origin) return;
      if (link.pathname === location.pathname && link.search === location.search) return;
      event.preventDefault();
      event.stopPropagation(); // Next.js would open the page all the same
      // the menu or drawer that the link is in would stay open behind the question
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      // and the link is gone when its menu has closed
      setLeave({ go: () => (link.isConnected ? link.click() : router.push(link.pathname + link.search)) });
    }
    // Back and Forward. A browser without the Navigation API leaves without asking.
    function onNavigate(event: NavigateEvent) {
      // prevented: a form behind this dialog asks already
      if (leaving.current || event.defaultPrevented || event.navigationType !== "traverse" || !event.cancelable) return;
      event.preventDefault();
      const { key } = event.destination;
      setLeave({ go: () => void window.navigation.traverseTo(key) });
    }
    function onUnload(event: BeforeUnloadEvent) {
      if (!leaving.current) event.preventDefault();
    }
    const { navigation } = window as Partial<Window>;
    window.addEventListener("click", onClick, true);
    navigation?.addEventListener("navigate", onNavigate);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("click", onClick, true);
      navigation?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [router]);

  return (
    <Dialog
      open={leave !== undefined}
      onOpenChange={() => setLeave(undefined)}
      title="Leave without saving?"
      description="What you typed on this page will be lost."
      footer={
        <>
          <Button onClick={() => setLeave(undefined)}>Stay here</Button>
          <Button
            variant="danger"
            onClick={() => {
              leaving.current = true;
              setLeave(undefined);
              onLeave?.(); // a dialog stays when only the filters in the address change
              leave?.go();
            }}
          >
            Leave page
          </Button>
        </>
      }
    />
  );
}

/** The last thing inside a form, only while something in it changed. */
export function StickySaveBar(props: { saveLabel: string; saving: boolean; onDiscard: () => void }) {
  const { saveLabel, saving, onDiscard } = props;
  return (
    <>
      <div
        data-bottom-bar
        className="inverse sticky bottom-4 z-10 flex animate-float items-center gap-1 on-card rounded-card py-3 pr-3 pl-4 shadow-float sm:gap-3 sm:pr-4 sm:pl-5"
      >
        <p role="status" className="mr-auto text-sm font-semibold">
          Unsaved changes
        </p>
        <Button variant="ghost" className="max-sm:px-3" onClick={onDiscard} disabled={saving}>
          Discard
        </Button>
        <Button type="submit" variant="crm-action" loading={saving}>
          {saveLabel}
        </Button>
      </div>
      <LeaveQuestion />
    </>
  );
}
