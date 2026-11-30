"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getPushSubscription, pushSupport } from "@/lib/push";
import { Button } from "./ui/button";

type State = "checking" | "off" | "on" | "working" | "denied" | "ios-needs-install" | "unsupported";

/** Turns on browser notifications on this device for the signed-in owner. */
function initialState(): State {
  const support = pushSupport();
  if (support !== "supported") return support;
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" ? "checking" : "off";
}

// Rendered only in the browser (inside the signed-in area), so reading browser APIs up front is safe.
export function OwnerNotifications() {
  const [state, setState] = useState<State>(initialState);

  useEffect(() => {
    if (state !== "checking") return;
    // Already allowed earlier: make sure the server has this device's subscription.
    api<{ vapidPublicKey: string }>("/push/public-key")
      .then(({ vapidPublicKey }) => getPushSubscription(vapidPublicKey))
      .then((subscription) => api("/push/subscription", { method: "POST", body: subscription }))
      .then(() => setState("on"))
      .catch(() => setState("off"));
  }, [state]);

  async function enable() {
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const { vapidPublicKey } = await api<{ vapidPublicKey: string }>("/push/public-key");
      const subscription = await getPushSubscription(vapidPublicKey);
      await api("/push/subscription", { method: "POST", body: subscription });
      setState("on");
    } catch {
      setState("off");
    }
  }

  switch (state) {
    case "checking":
      return null;
    case "on":
      return <p className="text-sm text-muted">🔔 Notifications are on for this device.</p>;
    case "denied":
      return <p className="text-sm text-muted">Notifications are blocked in this browser&apos;s settings.</p>;
    case "ios-needs-install":
      return (
        <p className="text-sm text-muted">
          On iPhone, add WAYORA to your Home Screen (Share → Add to Home Screen) to get notifications.
        </p>
      );
    case "unsupported":
      return <p className="text-sm text-muted">This browser can&apos;t show notifications. Keep this page open.</p>;
    default:
      return (
        <Button variant="secondary" className="w-full" onClick={() => void enable()} loading={state === "working"}>
          🔔 Notify me on this device
        </Button>
      );
  }
}
