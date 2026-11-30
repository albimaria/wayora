"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "./brand/logo";
import { useSession } from "./session-provider";
import { Button } from "./ui/button";

const NAV = [
  { href: "/dashboard", label: "Journeys", match: ["/dashboard", "/journeys"] },
  { href: "/places", label: "Places", match: ["/places"] },
  { href: "/account", label: "Account", match: ["/account"] },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, signOut } = useSession();

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" aria-label="WAYORA dashboard">
              <Logo size={30} />
            </Link>
            <nav className="flex gap-1">
              {NAV.map((item) => {
                const active = item.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-lg px-3 py-2 text-sm font-medium ${
                      active ? "bg-surface-muted text-foreground" : "text-muted hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-muted sm:inline">{user.name}</span>
            <Button variant="ghost" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </>
  );
}
