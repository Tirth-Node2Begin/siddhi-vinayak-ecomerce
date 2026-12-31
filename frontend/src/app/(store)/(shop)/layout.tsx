import { StoreShell } from "@/components/store/store-shell";

/** For the page.dev.tsx pages next to it. The build has none of them (docs/frontend.md §3). */
export default function StoreLayout({ children }: LayoutProps<"/">) {
  return <StoreShell>{children}</StoreShell>;
}
