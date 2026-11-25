import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { SessionProvider } from "@/components/session-provider";

function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center p-10" role="status">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-teal border-t-transparent" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/**
 * Signed-in area. Everything here depends on the session and the URL, so it
 * renders in the browser; the static shell shows a spinner until then.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <SessionProvider>
        <AppShell>{children}</AppShell>
      </SessionProvider>
    </Suspense>
  );
}
