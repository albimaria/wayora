"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Map } from "@/components/map";
import { LocationPicker } from "@/components/map/location-picker";
import { Button } from "@/components/ui/button";
import { FormErrors } from "@/components/ui/field";
import { api, friendlyMessages } from "@/lib/api";
import { formatCoords } from "@/lib/format";
import type { Destination, Place } from "@/lib/types";

export default function PlacesPage() {
  const [places, setPlaces] = useState<Destination[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Partial<Place>>({});
  const [selected, setSelected] = useState<Destination | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ destinations: Destination[] }>("/destinations")
      .then(({ destinations }) => setPlaces(destinations))
      .catch((error: unknown) => setErrors(friendlyMessages(error)));
  }, []);

  async function addPlace(event: FormEvent) {
    event.preventDefault();
    if (!draft.label?.trim() || typeof draft.lat !== "number" || typeof draft.lng !== "number") {
      setErrors(["Give the place a name and choose it on the map."]);
      return;
    }
    setSaving(true);
    setErrors([]);
    try {
      const { destination } = await api<{ destination: Destination }>("/destinations", {
        method: "POST",
        body: { label: draft.label.trim(), lat: draft.lat, lng: draft.lng },
      });
      setPlaces((current) =>
        [...(current ?? []), destination].sort((a, b) => a.label.localeCompare(b.label)),
      );
      setDraft({});
      setAdding(false);
    } catch (error) {
      setErrors(friendlyMessages(error));
    } finally {
      setSaving(false);
    }
  }

  async function removePlace(place: Destination) {
    if (!confirm(`Delete "${place.label}"? Journeys that already use it are not affected.`)) return;
    try {
      await api(`/destinations/${place.id}`, { method: "DELETE" });
      setPlaces((current) => current?.filter((p) => p.id !== place.id) ?? null);
      if (selected?.id === place.id) setSelected(null);
    } catch (error) {
      setErrors(friendlyMessages(error));
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Places</h1>
          <p className="mt-1 text-sm text-muted">Bus stands, stations and other spots you use often.</p>
        </div>
        {!adding && <Button onClick={() => setAdding(true)}>Add place</Button>}
      </div>

      <FormErrors messages={errors} />

      {adding && (
        <form onSubmit={addPlace} className="space-y-4 rounded-3xl border border-border bg-surface p-6">
          <h2 className="font-semibold">New place</h2>
          <LocationPicker
            value={draft}
            onChange={setDraft}
            searchLabel="Search for the place"
            searchPlaceholder="e.g. Puducherry New Bus Stand"
          />
          <div className="flex gap-3">
            <Button type="submit" loading={saving}>
              Save place
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setAdding(false);
                setDraft({});
                setErrors([]);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {places === null && errors.length === 0 && (
        <div className="h-32 animate-pulse rounded-2xl border border-border bg-surface" aria-busy />
      )}

      {places?.length === 0 && !adding && (
        <div className="rounded-3xl border border-dashed border-border bg-surface p-10 text-center text-sm text-muted">
          No saved places yet. Add the spots you meet people at, like your nearest bus stand.
        </div>
      )}

      {places && places.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <ul className="space-y-2">
            {places.map((place) => (
              <li
                key={place.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border bg-surface p-4 ${
                  selected?.id === place.id ? "border-brand-teal" : "border-border"
                }`}
              >
                <button type="button" className="min-w-0 text-left" onClick={() => setSelected(place)}>
                  <p className="truncate font-medium">{place.label}</p>
                  <p className="font-mono text-xs text-muted">{formatCoords(place.lat, place.lng)}</p>
                </button>
                <Button variant="ghost" onClick={() => void removePlace(place)} aria-label={`Delete ${place.label}`}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
          <Map
            markers={[
              {
                id: "place",
                kind: "pickup",
                lat: (selected ?? places[0]).lat,
                lng: (selected ?? places[0]).lng,
                label: (selected ?? places[0]).label,
              },
            ]}
            className="h-96"
          />
        </div>
      )}
    </div>
  );
}
