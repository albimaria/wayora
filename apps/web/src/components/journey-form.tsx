"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, friendlyMessages } from "@/lib/api";
import type { Destination, Place } from "@/lib/types";
import { LocationPicker } from "./map/location-picker";
import { Button } from "./ui/button";
import { FormErrors } from "./ui/field";

export interface JourneyFormValues {
  destination: Place;
  origin: Place;
  arrivalRadiusM: number;
  saveDestination: boolean;
}

interface JourneyFormProps {
  initial?: { destination?: Place; origin?: Place | null; arrivalRadiusM?: number };
  submitLabel: string;
  /** Offer "save this place" (only when creating). */
  allowSaveDestination?: boolean;
  onSubmit: (values: JourneyFormValues) => Promise<void>;
  onCancel?: () => void;
}

const isPlace = (p: Partial<Place>): p is Place =>
  typeof p.lat === "number" && typeof p.lng === "number" && !!p.label?.trim();

export function JourneyForm({ initial, submitLabel, allowSaveDestination, onSubmit, onCancel }: JourneyFormProps) {
  const [pickup, setPickup] = useState<Partial<Place>>(initial?.destination ?? {});
  const [origin, setOrigin] = useState<Partial<Place>>(initial?.origin ?? {});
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

  const pickupIsSaved = savedPlaces.some((p) => p.lat === pickup.lat && p.lng === pickup.lng);
  const originPoint = isPlace(origin) ? { lat: origin.lat, lng: origin.lng } : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problems: string[] = [];
    if (!isPlace(pickup)) problems.push("Choose where they're arriving.");
    if (!isPlace(origin)) problems.push("Tell WAYORA where you are now.");
    setErrors(problems);
    if (!isPlace(pickup) || !isPlace(origin)) return;

    setSubmitting(true);
    try {
      await onSubmit({
        destination: { label: pickup.label.trim(), lat: pickup.lat, lng: pickup.lng },
        origin: { label: origin.label.trim(), lat: origin.lat, lng: origin.lng },
        arrivalRadiusM: radius,
        saveDestination: allowSaveDestination === true && saveDestination && !pickupIsSaved,
      });
    } catch (error) {
      setErrors(friendlyMessages(error));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-10" noValidate>
      <FormErrors messages={errors} />

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">1. Where are they arriving?</h2>
          <p className="text-sm text-muted">The place they get down, where you&apos;ll pick them up.</p>
        </div>
        <LocationPicker
          value={pickup}
          onChange={setPickup}
          searchLabel="Pickup point"
          searchPlaceholder="e.g. Puducherry New Bus Stand"
          savedPlaces={savedPlaces}
          radiusM={radius}
          near={originPoint}
          markerKind="pickup"
          currentLocationLabel="Pickup point"
        />
        {allowSaveDestination && isPlace(pickup) && !pickupIsSaved && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={saveDestination}
              onChange={(e) => setSaveDestination(e.target.checked)}
              className="h-4 w-4 accent-brand-teal"
            />
            Save this place for next time
          </label>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">2. Where are you now?</h2>
          <p className="text-sm text-muted">
            Only you can see this. WAYORA uses it to work out when you should leave.
          </p>
        </div>
        <LocationPicker
          value={origin}
          onChange={setOrigin}
          searchLabel="Or search for where you'll start from"
          searchPlaceholder="e.g. your home area"
          near={isPlace(pickup) ? { lat: pickup.lat, lng: pickup.lng } : null}
          markerKind="origin"
          currentLocationLabel="My location"
          preferCurrentLocation
        />
      </section>

      <details className="rounded-2xl border border-border bg-surface p-4">
        <summary className="cursor-pointer text-sm font-medium">
          Arrival zone: {radius >= 1000 ? `${(radius / 1000).toFixed(1)} km` : `${radius} m`}
        </summary>
        <p className="mt-3 mb-3 text-sm text-muted">They count as arrived once they&apos;re this close to the pickup point.</p>
        <input
          type="range"
          min={50}
          max={2000}
          step={50}
          value={radius}
          onChange={(e) => setRadius(Number(e.target.value))}
          className="w-full accent-brand-teal"
          aria-label="Arrival zone radius"
        />
      </details>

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
