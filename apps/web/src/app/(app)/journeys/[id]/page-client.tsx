"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CheckpointsCard } from "@/components/checkpoints-card";
import { inviteUrl, InviteCard, whatsappUrl } from "@/components/invite-card";
import { JourneyForm } from "@/components/journey-form";
import { JourneyStatusBadge } from "@/components/journey-status";
import { LeavePlanCard } from "@/components/leave-plan-card";
import { Map, type MapMarker } from "@/components/map";
import { Button, buttonClass } from "@/components/ui/button";
import { FormErrors } from "@/components/ui/field";
import { api, ApiError, friendlyMessages } from "@/lib/api";
import { formatClock, formatDateTime, formatDistance, formatDuration, timeAgo } from "@/lib/format";
import { FINISHED_STATUSES, type Journey } from "@/lib/types";
import { useJourneyStream } from "@/lib/use-journey-stream";
import { useNow } from "@/lib/use-now";

/** No update for this long: the traveller's phone has probably stopped sharing. */
const STALE_AFTER_MS = 3 * 60_000;

export default function JourneyPage() {
  const { id } = useParams<{ id: string }>();
  const justCreated = useSearchParams().get("created") === "1";
  const router = useRouter();
  const [journey, setJourney] = useState<Journey | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<"end" | "delete" | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    api<{ journey: Journey }>(`/journeys/${id}`)
      .then(({ journey }) => setJourney(journey))
      .catch((error: unknown) => {
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) setNotFound(true);
        else setErrors(friendlyMessages(error));
      });
  }, [id]);

  const onLiveUpdate = useCallback((update: Journey) => setJourney(update), []);
  const finished = journey ? FINISHED_STATUSES.includes(journey.status) : false;

  async function endJourney() {
    if (!confirm("End this journey? The traveller's link will stop sharing.")) return;
    setBusy("end");
    setErrors([]);
    try {
      const { journey } = await api<{ journey: Journey }>(`/journeys/${id}/end`, { method: "POST" });
      setJourney(journey);
    } catch (error) {
      setErrors(friendlyMessages(error));
    } finally {
      setBusy(null);
    }
  }

  async function deleteJourney() {
    if (!confirm("Delete this journey and its location history permanently?")) return;
    setBusy("delete");
    setErrors([]);
    try {
      await api(`/journeys/${id}`, { method: "DELETE" });
      router.replace("/dashboard");
    } catch (error) {
      setErrors(friendlyMessages(error));
      setBusy(null);
    }
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-semibold">Journey not found</h1>
        <p className="mt-2 text-sm text-muted">It may have been deleted.</p>
        <Link href="/dashboard" className="mt-6 inline-block text-sm font-medium text-accent hover:underline">
          Back to journeys
        </Link>
      </div>
    );
  }

  if (!journey) {
    return errors.length > 0 ? (
      <FormErrors messages={errors} />
    ) : (
      <div className="h-96 animate-pulse rounded-3xl border border-border bg-surface" aria-busy />
    );
  }

  if (editing) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-8 text-2xl font-semibold tracking-tight">Edit journey</h1>
        <JourneyForm
          initial={journey}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async ({ destination, origin, arrivalRadiusM }) => {
            const { journey: updated } = await api<{ journey: Journey }>(`/journeys/${id}`, {
              method: "PATCH",
              body: { destination, origin, arrivalRadiusM },
            });
            setJourney(updated);
            setEditing(false);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
        ← Journeys
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{journey.title}</h1>
          <JourneyStatusBadge status={journey.status} />
        </div>
        {!finished && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button variant="secondary" onClick={() => void endJourney()} loading={busy === "end"}>
              End journey
            </Button>
          </div>
        )}
      </div>

      <FormErrors messages={errors} />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {!finished && <LiveConnection journeyId={journey.id} onUpdate={onLiveUpdate} />}
          <JourneyMap journey={journey} />
        </div>

        <div className="space-y-4">
          <LivePanel journey={journey} />
          <LeavePlanSection journey={journey} onChange={setJourney} onEdit={() => setEditing(true)} />
          <CheckpointsCard journey={journey} onChange={setJourney} />
          {!finished && (
            <InviteCard
              journeyId={journey.id}
              pickupLabel={journey.destination.label}
              highlight={justCreated || journey.status === "WAITING_FOR_TRAVELLER"}
            />
          )}

          <section className="rounded-2xl border border-border bg-surface p-5 text-sm">
            <dl className="space-y-2">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Pickup point</dt>
                <dd className="text-right">{journey.destination.label}</dd>
              </div>
              {journey.origin && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">You start from</dt>
                  <dd className="text-right">{journey.origin.label}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Arrival zone</dt>
                <dd>{formatDistance(journey.arrivalRadiusM)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Created</dt>
                <dd>{formatDateTime(journey.createdAt)}</dd>
              </div>
            </dl>
          </section>

          <Button variant="danger" className="w-full" onClick={() => void deleteJourney()} loading={busy === "delete"}>
            Delete journey
          </Button>
        </div>
      </div>
    </div>
  );
}

function LeavePlanSection(props: { journey: Journey; onChange: (journey: Journey) => void; onEdit: () => void }) {
  const now = useNow(15_000);
  return <LeavePlanCard {...props} now={now} />;
}

function LiveConnection({ journeyId, onUpdate }: { journeyId: string; onUpdate: (journey: Journey) => void }) {
  const state = useJourneyStream(journeyId, onUpdate);
  if (state === "live" || state === "closed") return null;
  return (
    <p className="rounded-xl bg-surface-muted px-3 py-2 text-xs text-muted" role="status">
      {state === "connecting" ? "Connecting to live updates…" : "Live updates interrupted. Reconnecting…"}
    </p>
  );
}

function JourneyMap({ journey }: { journey: Journey }) {
  const markers: MapMarker[] = [
    { id: "pickup", kind: "pickup", ...journey.destination, label: `Pickup: ${journey.destination.label}` },
  ];
  if (journey.origin) markers.push({ id: "origin", kind: "origin", ...journey.origin, label: "You" });
  for (const c of journey.checkpoints) {
    markers.push({ id: `cp-${c.id}`, kind: "checkpoint", lat: c.lat, lng: c.lng, label: `${c.reachedAt ? "✓ " : ""}${c.label}` });
  }
  if (journey.lastPosition) {
    markers.push({ id: "traveller", kind: "traveller", ...journey.lastPosition, label: "Traveller" });
  }
  return (
    <Map
      markers={markers}
      circle={{ ...journey.destination, radiusM: journey.arrivalRadiusM }}
      // Re-fit when the traveller first appears; afterwards let the user pan freely.
      fitKey={`${journey.id}:${journey.lastPosition ? "t" : ""}:${journey.origin ? "o" : ""}`}
      className="h-[28rem]"
    />
  );
}

function LivePanel({ journey }: { journey: Journey }) {
  const now = useNow(15_000);
  const seenAt = journey.lastPosition ? new Date(journey.lastPosition.seenAt).getTime() : null;
  const stale = seenAt !== null && now - seenAt > STALE_AFTER_MS;

  let headline: string;
  let detail: string | null = null;
  switch (journey.status) {
    case "WAITING_FOR_TRAVELLER":
      headline = "Waiting for the traveller";
      detail = "Send them the link below. You'll see them here as soon as they share their location.";
      break;
    case "PAUSED":
      headline = "They stopped sharing";
      detail = "Ask for their location to get an update.";
      break;
    case "ARRIVED":
      headline = "Arrived ✓";
      detail = journey.arrivedAt ? `Reached the pickup point at ${formatDateTime(journey.arrivedAt)}.` : null;
      break;
    case "ENDED":
      headline = "Journey ended";
      break;
    default:
      headline = stale ? "No recent update" : "Sharing live";
      detail = stale
        ? "Their phone may be locked or the page closed. Ask for their location to get an update."
        : null;
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <p className="font-semibold">{headline}</p>
      {detail && <p className="mt-1 text-sm text-muted">{detail}</p>}

      {journey.distanceRemainingM !== null && journey.status !== "ARRIVED" && (
        <div className="mt-4 rounded-xl bg-surface-muted p-4">
          {journey.expectedArrivalAt ? (
            <>
              <p className="text-xs text-muted">Arrives at the pickup point in about</p>
              <p className="mt-1 text-3xl font-semibold">
                {formatDuration(Math.max(0, (new Date(journey.expectedArrivalAt).getTime() - now) / 1000))}
              </p>
              <p className="mt-1 text-sm text-muted">
                around {formatClock(journey.expectedArrivalAt)} · {formatDistance(journey.distanceRemainingM)} away
              </p>
              <p className="mt-2 text-xs text-muted">
                {journey.etaSource === "ROUTE"
                  ? "Travel time by road (OpenRouteService). Stops and traffic can change it."
                  : "Estimate from distance and their recent speed. It gets more accurate as they get closer."}
              </p>
            </>
          ) : (
            <>
              <p className="text-xs text-muted">Distance to pickup (straight line)</p>
              <p className="mt-1 text-3xl font-semibold">{formatDistance(journey.distanceRemainingM)}</p>
            </>
          )}
        </div>
      )}

      {journey.lastPosition && (
        <p className={`mt-3 text-sm ${stale ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted"}`}>
          Last location {timeAgo(journey.lastPosition.seenAt, now)}
          {journey.lastPosition.accuracyM !== null && ` · accurate to ~${formatDistance(journey.lastPosition.accuracyM)}`}
        </p>
      )}

      {!FINISHED_STATUSES.includes(journey.status) && journey.status !== "WAITING_FOR_TRAVELLER" && (
        <RequestLocation journey={journey} />
      )}
    </section>
  );
}

function RequestLocation({ journey }: { journey: Journey }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "fallback">("idle");
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function request() {
    setState("sending");
    setError(null);
    try {
      const { pushDelivered } = await api<{ pushDelivered: number }>(`/journeys/${journey.id}/location-requests`, {
        method: "POST",
      });
      if (pushDelivered > 0) {
        setState("sent");
        return;
      }
      const { inviteToken } = await api<{ inviteToken: string }>(`/journeys/${journey.id}/invite`);
      setFallbackUrl(
        whatsappUrl(
          `Can you share your current location? Please open this link and tap "Share my location": ${inviteUrl(inviteToken)}`,
        ),
      );
      setState("fallback");
    } catch (err) {
      setError(friendlyMessages(err)[0]);
      setState("idle");
    }
  }

  return (
    <div className="mt-4 space-y-2">
      <Button className="w-full" onClick={() => void request()} loading={state === "sending"}>
        Request location
      </Button>
      {state === "sent" && (
        <p className="text-sm text-muted">Notification sent. Their location will appear here as soon as they tap it.</p>
      )}
      {state === "fallback" && fallbackUrl && (
        <div className="space-y-2 text-sm">
          <p className="text-muted">They haven&apos;t turned on notifications. Ask them on WhatsApp instead:</p>
          <a href={fallbackUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "w-full")}>
            Send WhatsApp message
          </a>
        </div>
      )}
      {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}
