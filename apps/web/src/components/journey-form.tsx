"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, friendlyMessages } from "@/lib/api";
import type { Destination, Place } from "@/lib/types";
import { LocationPicker } from "./map/location-picker";
import { Button } from "./ui/button";
import { FormErrors, TextField } from "./ui/field";

export interface JourneyFormValues {
  title: string;
  travellerName: string;
  destination: Place;
  arrivalRadiusM: number;
  saveDestination: boolean;
}

interface JourneyFormProps {
  initial?: Partial<Omit<JourneyFormValues, "saveDestination">>;
  submitLabel: string;
  /** Offer "save this place" (only when creating). */
  allowSaveDestination?: boolean;
  onSubmit: (values: JourneyFormValues) => Promise<void>;
  onCancel?: () => void;
}

export function JourneyForm({ initial, submitLabel, allowSaveDestination, onSubmit, onCancel }: JourneyFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [travellerName, setTravellerName] = useState(initial?.travellerName ?? "");
  const [destination, setDestination] = useState<Partial<Place>>(initial?.destination ?? {});
  const [radius, setRadius] = useState(initial?.arrivalRadiusM ?? 300);
  const [saveDestination, setSaveDestination] = useState(false);
  const [savedPlaces, setSavedPlaces] = useState<Destination[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api<{ destinations: Destination[] }>("/destinations")
      .then(({ destinations }) => setSavedPlaces(destinations))
      .catch(() => setSavedPlaces([]));
  }, []);

  const pickedSaved = savedPlaces.some(
    (p) => p.lat === destination.lat && p.lng === destination.lng && p.label === destination.label,
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problems: string[] = [];
    if (!title.trim()) problems.push("Give the journey a name.");
    if (!travellerName.trim()) problems.push("Enter the traveller's name.");
    if (!destination.label?.trim()) problems.push("Give the destination a name.");
    if (typeof destination.lat !== "number" || typeof destination.lng !== "number") {
      problems.push("Choose the destination on the map.");
    }
    setErrors(problems);
    if (problems.length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        travellerName: travellerName.trim(),
        destination: { label: destination.label!.trim(), lat: destination.lat!, lng: destination.lng! },
        arrivalRadiusM: radius,
        saveDestination: allowSaveDestination === true && saveDestination && !pickedSaved,
      });
    } catch (error) {
      setErrors(friendlyMessages(error));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8" noValidate>
      <FormErrors messages={errors} />

      <section className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Journey name"
          placeholder="e.g. Relatives arriving from KK"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
        />
        <TextField
          label="Who is travelling?"
          placeholder="e.g. Aunt & Uncle"
          value={travellerName}
          onChange={(e) => setTravellerName(e.target.value)}
          maxLength={100}
          required
        />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">Where will they arrive?</h2>
          <p className="text-sm text-muted">
            The place you&apos;ll meet them, like a bus stand, not necessarily your home.
          </p>
        </div>
        <LocationPicker value={destination} onChange={setDestination} savedPlaces={savedPlaces} radiusM={radius} />
        {allowSaveDestination && !pickedSaved && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={saveDestination}
              onChange={(e) => setSaveDestination(e.target.checked)}
              className="h-4 w-4 accent-brand-teal"
            />
            Save this place for future journeys
          </label>
        )}
      </section>

      <section>
        <label htmlFor="radius" className="mb-1.5 block font-semibold">
          Arrival zone: {radius >= 1000 ? `${(radius / 1000).toFixed(1)} km` : `${radius} m`}
        </label>
        <p className="mb-3 text-sm text-muted">They count as arrived once they&apos;re this close to the destination.</p>
        <input
          id="radius"
          type="range"
          min={50}
          max={2000}
          step={50}
          value={radius}
          onChange={(e) => setRadius(Number(e.target.value))}
          className="w-full accent-brand-teal"
        />
      </section>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
