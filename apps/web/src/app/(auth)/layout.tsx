import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <Link href="/" aria-label="WAYORA home" className="mb-10">
        <Logo size={36} />
      </Link>
      <div className="w-full max-w-sm rounded-3xl border border-border bg-surface p-8 shadow-sm">{children}</div>
      <p className="mt-8 text-xs text-muted">Every journey. One step ahead.</p>
    </main>
  );
}
