"use client";

import { useState } from "react";
import { api, friendlyMessages } from "@/lib/api";
import { formatClock, formatDistance } from "@/lib/format";
import { FINISHED_STATUSES, type Journey, type PlaceResult } from "@/lib/types";
import { PlaceSearch } from "./map/place-search";
import { Button } from "./ui/button";
import { inputClass } from "./ui/field";

const RADII = [500, 1000, 1500, 3000, 5000];

interface CheckpointsCardProps {
  journey: Journey;
  onChange: (journey: Journey) => void;
}

/** Places along the route the owner wants to be told about, e.g. "Cuddalore". */
export function CheckpointsCard({ journey, onChange }: CheckpointsCardProps) {
  const [adding, setAdding] = useState(false);
  const [place, setPlace] = useState<PlaceResult | null>(null);
  const [radius, setRadius] = useState(1500);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finished = FINISHED_STATUSES.includes(journey.status);

  if (finished && journey.checkpoints.length === 0) return null;

  async function add() {
    if (!place) return;
    setBusy(true);
    setError(null);
    try {
      const { journey: updated } = await api<{ journey: Journey }>(`/journeys/${journey.id}/checkpoints`, {
        method: "POST",
        body: { label: place.label, lat: place.lat, lng: place.lng, radiusM: radius },
      });
      onChange(updated);
      setAdding(false);
      setPlace(null);
    } catch (err) {
      setError(friendlyMessages(err)[0]);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, label: string) {
    if (!confirm(`Remove the checkpoint "${label}"?`)) return;
    setError(null);
    try {
      const { journey: updated } = await api<{ journey: Journey }>(`/journeys/${journey.id}/checkpoints/${id}`, {
        method: "DELETE",
      });
      onChange(updated);
    } catch (err) {
      setError(friendlyMessages(err)[0]);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-sm font-semibold">Checkpoints</h2>
      <p className="mt-1 text-sm text-muted">Get told when they reach a town on the way.</p>

      {journey.checkpoints.length > 0 && (
        <ul className="mt-3 space-y-2">
          {journey.checkpoints.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-muted px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {c.reachedAt ? "✅ " : "◌ "}
                  {c.label}
                </p>
                <p className="text-xs text-muted">
                  {c.reachedAt ? `Reached at ${formatClock(c.reachedAt)}` : `Within ${formatDistance(c.radiusM)}`}
                </p>
              </div>
              {!finished && (
                <button
                  type="button"
                  onClick={() => void remove(c.id, c.label)}
                  className="text-xs text-muted hover:text-foreground"
                  aria-label={`Remove ${c.label}`}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!finished &&
        (adding ? (
          <div className="mt-4 space-y-3">
            <PlaceSearch
              label="Town or place on the route"
              placeholder="e.g. Cuddalore"
              near={journey.destination}
              onSelect={setPlace}
              autoFocus
            />
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted">Counts as reached within</span>
              <select className={`${inputClass} w-28 py-1.5`} value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
                {RADII.map((r) => (
                  <option key={r} value={r}>
                    {formatDistance(r)}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2">
              <Button onClick={() => void add()} disabled={!place} loading={busy}>
                Add checkpoint
              </Button>
              <Button variant="secondary" onClick={() => setAdding(false)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="secondary" className="mt-4 w-full" onClick={() => setAdding(true)}>
            Add a checkpoint
          </Button>
        ))}
      {error && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{error}</p>}
    </section>
  );
}
