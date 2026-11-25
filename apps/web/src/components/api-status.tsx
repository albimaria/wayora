"use client";

import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/config";

type Status = "checking" | "ok" | "degraded" | "offline";

const LABELS: Record<Status, string> = {
  checking: "Checking WAYORA services…",
  ok: "All systems operational",
  degraded: "API running · database unreachable",
  offline: "API offline",
};

const DOT: Record<Status, string> = {
  checking: "bg-muted",
  ok: "bg-brand-teal",
  degraded: "bg-amber-500",
  offline: "bg-red-500",
};

/** Calls GET /health on the API and shows the real result. */
export function ApiStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/health`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (res.ok) return setStatus("ok");
        setStatus(res.status === 503 ? "degraded" : "offline");
      })
      .catch((error: unknown) => {
        if ((error as Error).name !== "AbortError") setStatus("offline");
      });
    return () => controller.abort();
  }, []);

  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted" role="status">
      <span className={`h-2 w-2 rounded-full ${DOT[status]}`} aria-hidden />
      {LABELS[status]}
    </span>
  );
}
