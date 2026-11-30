"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";

interface SessionContextValue {
  user: User;
  setUser: (user: User) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside <SessionProvider>");
  return value;
}

/** Loads the signed-in user, or sends the visitor to the login page. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ user: User }>("/me")
      .then(({ user }) => !cancelled && setUser(user))
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        } else {
          setError(err instanceof ApiError ? err.message : "Couldn't load your account.");
        }
      });
    return () => {
      cancelled = true;
    };
    // Only on first load; navigation inside the app keeps the session.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
    }
  }, [router]);

  if (error) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="font-semibold">Something went wrong</p>
        <p className="mt-2 text-sm text-muted">{error}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-1 items-center justify-center p-10" role="status">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-teal border-t-transparent" />
        <span className="sr-only">Loading your account…</span>
      </div>
    );
  }

  return <SessionContext.Provider value={{ user, setUser, signOut }}>{children}</SessionContext.Provider>;
}
