import { Shell } from "@/components/crm/shell";

export default function AppLayout({ children }: LayoutProps<"/crm">) {
  return <Shell>{children}</Shell>;
}
