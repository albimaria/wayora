"use client";

import { useState } from "react";
import { api, friendlyMessages } from "@/lib/api";
import { formatClock, formatDuration } from "@/lib/format";
import { FINISHED_STATUSES, type Journey } from "@/lib/types";
import { OwnerNotifications } from "./owner-notifications";
import { inputClass } from "./ui/field";

const BUFFERS = [0, 5, 10, 15, 20, 30];

interface LeavePlanCardProps {
  journey: Journey;
  now: number;
  onChange: (journey: Journey) => void;
  onEdit: () => void;
}

/** "Time to leave": when the owner should set off to reach the pickup point in time. */
export function LeavePlanCard({ journey, now, onChange, onEdit }: LeavePlanCardProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (FINISHED_STATUSES.includes(journey.status)) return null;

  async function setBuffer(minutes: number) {
    setSaving(true);
    setError(null);
    try {
      const { journey: updated } = await api<{ journey: Journey }>(`/journeys/${journey.id}`, {
        method: "PATCH",
        body: { leaveBufferMin: minutes },
      });
      onChange(updated);
    } catch (err) {
      setError(friendlyMessages(err)[0]);
    } finally {
      setSaving(false);
    }
  }

  const leaveAt = journey.leaveAt ? new Date(journey.leaveAt).getTime() : null;
  const leaveNow = leaveAt !== null && leaveAt <= now;

  return (
    <section
      className={`rounded-2xl border p-5 ${leaveNow ? "border-brand-teal bg-brand-teal/10" : "border-border bg-surface"}`}
    >
      <h2 className="text-sm font-semibold">Time to leave</h2>

      {!journey.origin ? (
        <p className="mt-1 text-sm text-muted">
          Add where you&apos;re starting from to get a &ldquo;time to leave&rdquo; reminder.{" "}
          <button type="button" onClick={onEdit} className="font-medium text-accent hover:underline">
            Add it
          </button>
        </p>
      ) : leaveAt === null ? (
        <p className="mt-1 text-sm text-muted">
          Shown once the traveller starts sharing their location.
        </p>
      ) : leaveNow ? (
        <>
          <p className="mt-1 text-2xl font-semibold text-accent">Leave now</p>
          <p className="mt-1 text-sm text-muted">
            You planned to leave at {formatClock(journey.leaveAt!)} to be there {journey.leaveBufferMin} min early.
          </p>
        </>
      ) : (
        <>
          <p className="mt-1 text-2xl font-semibold">Leave by {formatClock(journey.leaveAt!)}</p>
          <p className="mt-1 text-sm text-muted">in {formatDuration((leaveAt - now) / 1000)}</p>
        </>
      )}

      {journey.origin && journey.ownerTravelSeconds !== null && (
        <p className="mt-3 text-xs text-muted">
          Your trip from {journey.origin.label}: about {formatDuration(journey.ownerTravelSeconds)}
          {journey.ownerTravelSource === "ESTIMATE" ? " (estimate)" : " by road"}.
        </p>
      )}

      {journey.origin && (
        <label className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">Be there early by</span>
          <select
            className={`${inputClass} w-28 py-1.5`}
            value={journey.leaveBufferMin}
            disabled={saving}
            onChange={(e) => void setBuffer(Number(e.target.value))}
          >
            {BUFFERS.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? "On time" : `${m} min`}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{error}</p>}

      {journey.origin && (
        <div className="mt-4 space-y-1">
          <OwnerNotifications />
          <p className="text-xs text-muted">We&apos;ll notify you when it&apos;s time to leave and when they pass a checkpoint.</p>
        </div>
      )}
    </section>
  );
}
