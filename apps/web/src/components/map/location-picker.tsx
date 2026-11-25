"use client";

import { useState } from "react";
import { formatCoords } from "@/lib/format";
import type { Destination, Place } from "@/lib/types";
import { Button } from "../ui/button";
import { inputClass, TextField } from "../ui/field";
import { Map } from "./index";

interface LocationPickerProps {
  value: Partial<Place>;
  onChange: (value: Partial<Place>) => void;
  /** Saved places the user can pick from. */
  savedPlaces?: Destination[];
  radiusM?: number;
  labelPlaceholder?: string;
}

/**
 * Choose a place by tapping the map, using the device's current location,
 * or picking a saved place. Address search arrives with the routing phase.
 */
export function LocationPicker({ value, onChange, savedPlaces = [], radiusM, labelPlaceholder }: LocationPickerProps) {
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const hasPoint = typeof value.lat === "number" && typeof value.lng === "number";

  function useCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setLocateError("This browser can't share its location.");
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onChange({ ...value, lat: position.coords.latitude, lng: position.coords.longitude });
      },
      (error) => {
        setLocating(false);
        setLocateError(
          error.code === error.PERMISSION_DENIED
            ? "Location permission was denied. Allow it in your browser settings, or tap the map instead."
            : "Couldn't get your location. Tap the map instead.",
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  }

  function pickSaved(id: string) {
    const place = savedPlaces.find((p) => p.id === id);
    if (place) onChange({ label: place.label, lat: place.lat, lng: place.lng });
  }

  return (
    <div className="space-y-3">
      {savedPlaces.length > 0 && (
        <div>
          <label htmlFor="saved-place" className="mb-1.5 block text-sm font-medium">
            Saved places
          </label>
          <select
            id="saved-place"
            className={inputClass}
            defaultValue=""
            onChange={(event) => pickSaved(event.target.value)}
          >
            <option value="" disabled>
              Choose a saved place…
            </option>
            {savedPlaces.map((place) => (
              <option key={place.id} value={place.id}>
                {place.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <TextField
        label="Place name"
        placeholder={labelPlaceholder ?? "e.g. Pondy new bus stand"}
        value={value.label ?? ""}
        onChange={(event) => onChange({ ...value, label: event.target.value })}
        maxLength={120}
        required
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          {hasPoint ? (
            <>
              Selected: <span className="font-mono text-foreground">{formatCoords(value.lat!, value.lng!)}</span>
            </>
          ) : (
            "Tap the map to choose the exact spot."
          )}
        </p>
        <Button type="button" variant="secondary" onClick={useCurrentLocation} loading={locating}>
          Use my current location
        </Button>
      </div>
      {locateError && <p className="text-sm text-red-700 dark:text-red-400">{locateError}</p>}

      <Map
        marker={hasPoint ? { lat: value.lat!, lng: value.lng! } : null}
        radiusM={radiusM}
        onPick={(point) => onChange({ ...value, ...point })}
        className="h-80"
      />
    </div>
  );
}
