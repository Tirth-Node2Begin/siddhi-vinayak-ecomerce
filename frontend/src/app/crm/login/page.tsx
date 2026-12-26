import type { Metadata } from "next";
import { Logo } from "@/components/crm/logo";
import { Card } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="grid w-full max-w-md overflow-hidden p-0 md:max-w-4xl md:grid-cols-2 md:p-0">
        <div className="inverse hidden flex-col justify-between gap-16 p-10 md:flex">
          <Logo />
          <p className="text-text-secondary">Forgot your password? Ask the owner to reset it.</p>
        </div>
        <div className="p-6 md:p-10">
          <div className="mb-8 md:hidden">
            <Logo />
          </div>
          <h1 className="mb-6 text-2xl/7.5 font-semibold md:text-[28px]/8.5">Log in</h1>
          <LoginForm />
          <p className="mt-4 text-sm text-text-secondary md:hidden">Forgot your password? Ask the owner to reset it.</p>
        </div>
      </Card>
    </main>
  );
}
