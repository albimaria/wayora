"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { JourneyStatusBadge } from "@/components/journey-status";
import { useSession } from "@/components/session-provider";
import { ButtonLink } from "@/components/ui/button";
import { FormErrors } from "@/components/ui/field";
import { api, friendlyMessages } from "@/lib/api";
import { formatClock, formatDistance, formatDuration, timeAgo } from "@/lib/format";
import { FINISHED_STATUSES, type Journey } from "@/lib/types";
import { useNow } from "@/lib/use-now";

export default function DashboardPage() {
  const { user } = useSession();
  const [journeys, setJourneys] = useState<Journey[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    api<{ journeys: Journey[] }>("/journeys")
      .then(({ journeys }) => setJourneys(journeys))
      .catch((error: unknown) => setErrors(friendlyMessages(error)));
  }, []);

  const active = journeys?.filter((j) => !FINISHED_STATUSES.includes(j.status)) ?? [];
  const past = journeys?.filter((j) => FINISHED_STATUSES.includes(j.status)) ?? [];

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hi {user.name.split(" ")[0]}</h1>
          <p className="mt-1 text-sm text-muted">Your journeys, all in one place.</p>
        </div>
        <ButtonLink href="/journeys/new">New journey</ButtonLink>
      </div>

      <FormErrors messages={errors} />

      {journeys === null && errors.length === 0 && (
        <div className="space-y-3" aria-busy>
          {[0, 1].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      )}

      {journeys?.length === 0 && <EmptyState />}

      {active.length > 0 && <JourneyList title="Active" journeys={active} />}
      {past.length > 0 && <JourneyList title="Past" journeys={past} />}
    </div>
  );
}

function JourneyList({ title, journeys }: { title: string; journeys: Journey[] }) {
  const now = useNow(30_000);
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {journeys.map((journey) => (
          <li key={journey.id}>
            <Link
              href={`/journeys/${journey.id}`}
              className="block rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-brand-teal/50"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 truncate font-semibold">{journey.title}</p>
                <JourneyStatusBadge status={journey.status} />
              </div>
              {journey.distanceRemainingM !== null && !FINISHED_STATUSES.includes(journey.status) && (
                <p className="mt-4 text-sm">
                  {journey.expectedArrivalAt ? (
                    <>
                      <span className="text-muted">Arrives in about </span>
                      <span className="text-2xl font-semibold">
                        {formatDuration(Math.max(0, (new Date(journey.expectedArrivalAt).getTime() - now) / 1000))}
                      </span>
                      <span className="text-muted"> · {formatDistance(journey.distanceRemainingM)} away</span>
                    </>
                  ) : (
                    <>
                      <span className="text-2xl font-semibold">{formatDistance(journey.distanceRemainingM)}</span>
                      <span className="text-muted"> from the pickup point</span>
                    </>
                  )}
                </p>
              )}
              {journey.leaveAt && !FINISHED_STATUSES.includes(journey.status) && (
                <p className="mt-1 text-sm font-medium text-accent">
                  {new Date(journey.leaveAt).getTime() <= now ? "Time to leave" : `Leave by ${formatClock(journey.leaveAt)}`}
                </p>
              )}
              <p className="mt-3 text-xs text-muted">
                {journey.lastPosition
                  ? `Last location ${timeAgo(journey.lastPosition.seenAt)}`
                  : `Created ${timeAgo(journey.createdAt)}`}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EmptyState() {
  return (
    <div className="rounded-3xl border border-dashed border-border bg-surface p-10 text-center">
      <h2 className="text-lg font-semibold">No journeys yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">
        Create a journey for someone travelling to you. Choose where you&apos;ll meet them, and WAYORA will help you
        know when to leave.
      </p>
      <ButtonLink href="/journeys/new" className="mt-6">
        Create your first journey
      </ButtonLink>
    </div>
  );
}
