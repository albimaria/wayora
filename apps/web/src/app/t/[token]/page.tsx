"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { formatDistance } from "@/lib/format";
import { geolocationErrorMessage } from "@/lib/geolocation";
import { getPushSubscription, pushSupport, type PushSupport } from "@/lib/push";
import type { JourneyStatus, TravellerJourney } from "@/lib/types";

type Phase = "loading" | "invalid" | "intro" | "starting" | "sharing" | "paused" | "arrived" | "ended" | "error";
type NotifyState = "off" | "on" | "denied" | "working" | PushSupport;

interface QueuedPoint {
  lat: number;
  lng: number;
  accuracyM: number | null;
  speedMps: number | null;
  heading: number | null;
  recordedAt: string;
}

const SEND_EVERY_MS = 10_000;
const SEND_AFTER_MOVING_M = 25;
const HEARTBEAT_MS = 30_000;
const MAX_QUEUE = 50;

function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function toPoint(position: GeolocationPosition): QueuedPoint {
  const { latitude, longitude, accuracy, speed, heading } = position.coords;
  return {
    lat: latitude,
    lng: longitude,
    accuracyM: Number.isFinite(accuracy) ? accuracy : null,
    speedMps: speed !== null && Number.isFinite(speed) && speed >= 0 ? speed : null,
    heading: heading !== null && Number.isFinite(heading) && heading >= 0 ? heading : null,
    recordedAt: new Date(position.timestamp).toISOString(),
  };
}

function TravellerPage() {
  const { token } = useParams<{ token: string }>();
  const requested = useSearchParams().get("request") === "1";

  const [journey, setJourney] = useState<TravellerJourney | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [distanceM, setDistanceM] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const [screenAwake, setScreenAwake] = useState<boolean | null>(null);
  const [notify, setNotify] = useState<NotifyState>("off");
  const [now, setNow] = useState(() => Date.now());

  const queue = useRef<QueuedPoint[]>([]);
  const lastSent = useRef<{ at: number; lat: number; lng: number } | null>(null);
  const sending = useRef(false);
  const watchId = useRef<number | null>(null);
  const heartbeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const autoStarted = useRef(false);

  const base = `/t/${token}`;

  // ---------- stopping ----------
  const stopWatching = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    if (heartbeat.current) clearInterval(heartbeat.current);
    heartbeat.current = null;
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
    setScreenAwake(null);
  }, []);

  const finish = useCallback(
    (status: JourneyStatus) => {
      stopWatching();
      setPhase(status === "ARRIVED" ? "arrived" : "ended");
    },
    [stopWatching],
  );

  // ---------- sending ----------
  const flush = useCallback(async () => {
    if (sending.current || queue.current.length === 0) return;
    sending.current = true;
    const batch = queue.current.slice();
    try {
      const result = await api<{ status: JourneyStatus; distanceRemainingM: number | null }>(`${base}/locations`, {
        method: "POST",
        body: { points: batch },
      });
      queue.current = queue.current.slice(batch.length);
      const latest = batch[batch.length - 1];
      lastSent.current = { at: Date.now(), lat: latest.lat, lng: latest.lng };
      setLastSentAt(Date.now());
      setDistanceM(result.distanceRemainingM);
      setOffline(false);
      if (result.status === "ARRIVED" || result.status === "ENDED") finish(result.status);
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) finish("ENDED");
      else if (err instanceof ApiError && err.status === 404) {
        stopWatching();
        setPhase("invalid");
      } else setOffline(true); // keep the queue and retry with the next position
    } finally {
      sending.current = false;
    }
  }, [base, finish, stopWatching]);

  const onPosition = useCallback(
    (position: GeolocationPosition) => {
      const point = toPoint(position);
      queue.current = [...queue.current, point].slice(-MAX_QUEUE);
      setPhase((p) => (p === "starting" ? "sharing" : p));
      const previous = lastSent.current;
      if (
        !previous ||
        Date.now() - previous.at >= SEND_EVERY_MS ||
        metresBetween(previous, point) >= SEND_AFTER_MOVING_M
      ) {
        void flush();
      }
    },
    [flush],
  );

  const requestWakeLock = useCallback(async () => {
    if (!("wakeLock" in navigator)) {
      setScreenAwake(false);
      return;
    }
    try {
      wakeLock.current = await navigator.wakeLock.request("screen");
      setScreenAwake(true);
      wakeLock.current.addEventListener("release", () => setScreenAwake(false));
    } catch {
      setScreenAwake(false);
    }
  }, []);

  // ---------- starting ----------
  const start = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setError("This browser can't share its location.");
      return;
    }
    setError(null);
    setPhase("starting");
    stopWatching();
    watchId.current = navigator.geolocation.watchPosition(
      onPosition,
      (geoError) => {
        if (geoError.code === geoError.PERMISSION_DENIED) {
          stopWatching();
          setPhase("intro");
        }
        setError(geolocationErrorMessage(geoError));
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
    // Some phones only report when moving: ask for a fresh fix regularly.
    heartbeat.current = setInterval(() => {
      navigator.geolocation.getCurrentPosition(onPosition, () => undefined, {
        enableHighAccuracy: true,
        maximumAge: 15_000,
        timeout: 20_000,
      });
    }, HEARTBEAT_MS);
    void requestWakeLock();
  }, [onPosition, requestWakeLock, stopWatching]);

  async function stop() {
    stopWatching();
    setPhase("paused");
    await api(`${base}/pause`, { method: "POST" }).catch(() => undefined);
  }

  // ---------- notifications ----------
  const subscribe = useCallback(
    async (key: string) => {
      const subscription = await getPushSubscription(key);
      await api(`${base}/push-subscription`, { method: "POST", body: subscription });
    },
    [base],
  );

  async function enableNotifications() {
    if (!journey) return;
    setNotify("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setNotify(permission === "denied" ? "denied" : "off");
        return;
      }
      await subscribe(journey.vapidPublicKey);
      setNotify("on");
    } catch {
      setNotify("off");
      setError("Couldn't turn on notifications. You can still share your location.");
    }
  }

  // ---------- load ----------
  useEffect(() => {
    api<TravellerJourney>(base)
      .then((data) => {
        setJourney(data);
        setLastSentAt(data.lastSentAt ? new Date(data.lastSentAt).getTime() : null);
        if (data.status === "ARRIVED") setPhase("arrived");
        else if (data.status === "ENDED") setPhase("ended");
        else setPhase("intro");

        const support = pushSupport();
        if (support !== "supported") setNotify(support);
        else if (Notification.permission === "denied") setNotify("denied");
        else if (Notification.permission === "granted") {
          // Already allowed earlier: make sure the server has this browser's subscription.
          subscribe(data.vapidPublicKey)
            .then(() => setNotify("on"))
            .catch(() => setNotify("off"));
        }
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) setPhase("invalid");
        else {
          setPhase("error");
          setError(err instanceof ApiError ? err.message : "Couldn't load this page.");
        }
      });
  }, [base, subscribe]);

  // Auto-start when the owner asked for the location and permission was already given.
  useEffect(() => {
    if (phase !== "intro" || autoStarted.current || !journey) return;
    if (!(requested || journey.locationRequested)) return;
    autoStarted.current = true;
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((status) => {
        if (status.state === "granted") start();
      })
      .catch(() => undefined);
  }, [phase, journey, requested, start]);

  // Coming back to the page: send a fresh position and keep the screen awake again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible" || watchId.current === null) return;
      void requestWakeLock();
      navigator.geolocation.getCurrentPosition(onPosition, () => undefined, {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20_000,
      });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [onPosition, requestWakeLock]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => stopWatching, [stopWatching]);

  // ---------- render ----------
  if (phase === "loading") {
    return (
      <Shell>
        <div className="flex justify-center py-16" role="status">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-teal border-t-transparent" />
        </div>
      </Shell>
    );
  }

  if (phase === "invalid") {
    return (
      <Shell>
        <Card>
          <h1 className="text-xl font-semibold">This link isn&apos;t working</h1>
          <p className="mt-2 text-muted">
            It may have been replaced with a new one. Ask the person who sent it for a new link.
          </p>
        </Card>
      </Shell>
    );
  }

  if (phase === "error" || !journey) {
    return (
      <Shell>
        <Card>
          <h1 className="text-xl font-semibold">Something went wrong</h1>
          <p className="mt-2 text-muted">{error}</p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </Card>
      </Shell>
    );
  }

  const owner = journey.ownerName;
  const pickup = journey.pickup.label;

  if (phase === "arrived") {
    return (
      <Shell>
        <Card>
          <p className="text-4xl">🎉</p>
          <h1 className="mt-3 text-xl font-semibold">You&apos;ve arrived at {pickup}</h1>
          <p className="mt-2 text-muted">{owner} can see you&apos;ve arrived. Location sharing has stopped.</p>
        </Card>
      </Shell>
    );
  }

  if (phase === "ended") {
    return (
      <Shell>
        <Card>
          <h1 className="text-xl font-semibold">This journey has ended</h1>
          <p className="mt-2 text-muted">Location sharing is off. Thanks for travelling with WAYORA!</p>
        </Card>
      </Shell>
    );
  }

  if (phase === "sharing" || phase === "starting") {
    const secondsAgo = lastSentAt ? Math.max(0, Math.round((now - lastSentAt) / 1000)) : null;
    return (
      <main className="flex min-h-full flex-1 flex-col bg-brand-deep px-6 py-8 text-white">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
          <Logo size={28} className="[&>span:last-child]:text-white" />
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <span className="relative flex h-5 w-5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-mint opacity-60" />
              <span className="relative inline-flex h-5 w-5 rounded-full bg-brand-mint" />
            </span>
            <h1 className="mt-6 text-2xl font-semibold">
              {phase === "starting" ? "Finding your location…" : `Sharing your location with ${owner}`}
            </h1>
            {distanceM !== null && (
              <p className="mt-3 text-lg text-white/80">
                {formatDistance(distanceM)} from {pickup}
              </p>
            )}
            <p className="mt-2 text-sm text-white/60">
              {offline
                ? "No internet right now. WAYORA will send your location when you're back online."
                : secondsAgo !== null
                  ? `Last sent ${secondsAgo < 10 ? "just now" : `${secondsAgo}s ago`}`
                  : "Sending…"}
            </p>
            {error && <p className="mt-4 rounded-xl bg-white/10 px-4 py-3 text-sm">{error}</p>}
          </div>

          <div className="space-y-3 text-center">
            <p className="text-sm text-white/70">
              {screenAwake
                ? "Keep this page open. Your screen will stay on while sharing."
                : "Keep this page open. If you lock your phone, sharing pauses until you come back."}
            </p>
            <NotifyPrompt state={notify} owner={owner} onEnable={() => void enableNotifications()} dark />
            <Button
              variant="secondary"
              className="w-full border-white/20 bg-white/10 text-white hover:bg-white/20"
              onClick={() => void stop()}
            >
              Stop sharing
            </Button>
          </div>
        </div>
      </main>
    );
  }

  // intro / paused
  return (
    <Shell>
      <Card>
        {(requested || journey.locationRequested) && (
          <p className="mb-4 rounded-xl bg-brand-teal/10 px-4 py-3 text-sm font-medium text-accent">
            {owner} asked for your current location.
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">
          {phase === "paused" ? "Sharing is paused" : `${owner} is waiting for you`}
        </h1>
        <p className="mt-2 text-muted">
          {owner} will pick you up at <span className="font-medium text-foreground">{pickup}</span>. Share your
          location so they know when to leave.
        </p>

        <ul className="mt-6 space-y-2 text-sm text-muted">
          <li>• Only {owner} can see your location, and only for this journey.</li>
          <li>• It stops automatically when you arrive. You can stop any time.</li>
          <li>• No app or account needed. Keep this page open while travelling.</li>
        </ul>
        <p className="mt-3 text-xs text-muted">
          <a href="/privacy" target="_blank" rel="noopener" className="underline hover:text-foreground">
            How WAYORA handles your location
          </a>
        </p>

        {error && (
          <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        <Button className="mt-6 w-full py-3 text-base" onClick={start}>
          {phase === "paused" ? "Resume sharing" : "Share my location"}
        </Button>
        <div className="mt-4">
          <NotifyPrompt state={notify} owner={owner} onEnable={() => void enableNotifications()} />
        </div>
      </Card>
    </Shell>
  );
}

function NotifyPrompt({
  state,
  owner,
  onEnable,
  dark,
}: {
  state: NotifyState;
  owner: string;
  onEnable: () => void;
  dark?: boolean;
}) {
  const muted = dark ? "text-white/60" : "text-muted";
  switch (state) {
    case "on":
      return <p className={`text-sm ${muted}`}>🔔 Notifications on: {owner} can ask for your location.</p>;
    case "denied":
      return <p className={`text-sm ${muted}`}>Notifications are blocked in your browser settings.</p>;
    case "ios-needs-install":
      return (
        <p className={`text-sm ${muted}`}>
          On iPhone, tap Share → &ldquo;Add to Home Screen&rdquo; and open WAYORA from there to get notifications.
        </p>
      );
    case "unsupported":
      return null;
    default:
      return (
        <Button
          variant="secondary"
          className={`w-full ${dark ? "border-white/20 bg-transparent text-white hover:bg-white/10" : ""}`}
          onClick={onEnable}
          loading={state === "working"}
        >
          🔔 Turn on notifications so {owner} can ask for your location
        </Button>
      );
  }
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center px-5 py-10">
      <div className="mb-8">
        <Logo size={32} />
      </div>
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-3xl border border-border bg-surface p-7 shadow-sm">{children}</div>;
}

export default function Page() {
  return (
    <Suspense>
      <TravellerPage />
    </Suspense>
  );
}
