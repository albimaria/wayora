"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { JourneyForm } from "@/components/journey-form";
import { JourneyStatusBadge } from "@/components/journey-status";
import { Map } from "@/components/map";
import { Button } from "@/components/ui/button";
import { FormErrors } from "@/components/ui/field";
import { api, ApiError, friendlyMessages } from "@/lib/api";
import { formatDateTime, formatDistance } from "@/lib/format";
import { FINISHED_STATUSES, type Journey } from "@/lib/types";

export default function JourneyPage() {
  const { id } = useParams<{ id: string }>();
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

  async function endJourney() {
    if (!confirm("End this journey? It will move to your past journeys.")) return;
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
    if (!confirm("Delete this journey permanently? This can't be undone.")) return;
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

  const finished = FINISHED_STATUSES.includes(journey.status);

  if (editing) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-8 text-2xl font-semibold tracking-tight">Edit journey</h1>
        <JourneyForm
          initial={journey}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async ({ title, travellerName, destination, arrivalRadiusM }) => {
            const { journey: updated } = await api<{ journey: Journey }>(`/journeys/${id}`, {
              method: "PATCH",
              body: { title, travellerName, destination, arrivalRadiusM },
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
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{journey.title}</h1>
            <JourneyStatusBadge status={journey.status} />
          </div>
          <p className="mt-1 text-sm text-muted">Traveller: {journey.travellerName}</p>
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

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Map marker={journey.destination} radiusM={journey.arrivalRadiusM} className="h-96" />

        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold">Destination</h2>
            <p className="mt-1">{journey.destination.label}</p>
            <p className="mt-1 text-sm text-muted">Arrival zone: {formatDistance(journey.arrivalRadiusM)}</p>
          </section>

          <section className="rounded-2xl border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold">Live tracking</h2>
            {journey.status === "WAITING_FOR_TRAVELLER" ? (
              <p className="mt-1 text-sm text-muted">
                Not started yet. Sending {journey.travellerName} an invite link to share their location is the next
                feature being built.
              </p>
            ) : journey.lastPosition ? (
              <p className="mt-1 text-sm text-muted">Last update {formatDateTime(journey.lastPosition.seenAt)}</p>
            ) : (
              <p className="mt-1 text-sm text-muted">No location received.</p>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-surface p-5 text-sm">
            <dl className="space-y-2">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Created</dt>
                <dd>{formatDateTime(journey.createdAt)}</dd>
              </div>
              {journey.endedAt && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Ended</dt>
                  <dd>{formatDateTime(journey.endedAt)}</dd>
                </div>
              )}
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
