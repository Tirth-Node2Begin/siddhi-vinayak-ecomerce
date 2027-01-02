import { AccountFrame } from "@/components/account-frame";
import { LoggedIn } from "@/components/logged-in";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <LoggedIn>
      <AccountFrame>{children}</AccountFrame>
    </LoggedIn>
  );
}
