"use client";

import { useState } from "react";
import { getCurrentPosition } from "@/lib/geolocation";
import type { Destination, Place } from "@/lib/types";
import { Button } from "../ui/button";
import { inputClass, TextField } from "../ui/field";
import { Map, type MarkerKind } from "./index";
import { PlaceSearch } from "./place-search";

interface LocationPickerProps {
  value: Partial<Place>;
  onChange: (value: Partial<Place>) => void;
  searchLabel: string;
  searchPlaceholder?: string;
  savedPlaces?: Destination[];
  /** Arrival zone drawn around the selected point. */
  radiusM?: number;
  /** Bias search results towards this point. */
  near?: { lat: number; lng: number } | null;
  markerKind?: MarkerKind;
  /** Label used when the point comes from "Use my current location". */
  currentLocationLabel?: string;
  /** Show the "Use my current location" button prominently (for "where are you now"). */
  preferCurrentLocation?: boolean;
}

/**
 * Choose a place: search by name, use the device's location, pick a saved
 * place, or tap the map. After choosing, tapping the map fine-tunes the spot.
 */
export function LocationPicker({
  value,
  onChange,
  searchLabel,
  searchPlaceholder,
  savedPlaces = [],
  radiusM,
  near,
  markerKind = "pickup",
  currentLocationLabel = "My location",
  preferCurrentLocation = false,
}: LocationPickerProps) {
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const hasPoint = typeof value.lat === "number" && typeof value.lng === "number";

  async function locateMe() {
    setLocating(true);
    setLocateError(null);
    try {
      const { coords } = await getCurrentPosition();
      onChange({ label: value.label?.trim() ? value.label : currentLocationLabel, lat: coords.latitude, lng: coords.longitude });
    } catch (error) {
      setLocateError((error as Error).message);
    } finally {
      setLocating(false);
    }
  }

  const locationButton = (
    <Button
      type="button"
      variant={preferCurrentLocation ? "primary" : "secondary"}
      onClick={() => void locateMe()}
      loading={locating}
    >
      Use my current location
    </Button>
  );

  return (
    <div className="space-y-3">
      {preferCurrentLocation && <div>{locationButton}</div>}

      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <PlaceSearch
          label={searchLabel}
          placeholder={searchPlaceholder}
          near={near ?? (hasPoint ? { lat: value.lat!, lng: value.lng! } : null)}
          onSelect={(place) => onChange({ label: place.label, lat: place.lat, lng: place.lng })}
        />
        {savedPlaces.length > 0 && (
          <select
            aria-label="Saved places"
            className={`${inputClass} sm:w-48`}
            value=""
            onChange={(event) => {
              const place = savedPlaces.find((p) => p.id === event.target.value);
              if (place) onChange({ label: place.label, lat: place.lat, lng: place.lng });
            }}
          >
            <option value="" disabled>
              Saved places…
            </option>
            {savedPlaces.map((place) => (
              <option key={place.id} value={place.id}>
                {place.label}
              </option>
            ))}
          </select>
        )}
      </div>

      {!preferCurrentLocation && <div>{locationButton}</div>}
      {locateError && <p className="text-sm text-red-700 dark:text-red-400">{locateError}</p>}

      {hasPoint && (
        <TextField
          label="Name for this place"
          value={value.label ?? ""}
          onChange={(event) => onChange({ ...value, label: event.target.value })}
          maxLength={120}
        />
      )}

      <Map
        markers={hasPoint ? [{ id: "selected", kind: markerKind, lat: value.lat!, lng: value.lng!, label: value.label }] : []}
        circle={hasPoint && radiusM ? { lat: value.lat!, lng: value.lng!, radiusM } : null}
        onPick={(point) => onChange({ label: value.label?.trim() ? value.label : "Pinned location", ...point })}
        fitKey={hasPoint ? `${value.lat},${value.lng}` : undefined}
        className={hasPoint ? "h-64" : "h-48"}
      />
      <p className="text-xs text-muted">
        {hasPoint ? "Not quite right? Tap the map to move the pin." : "You can also tap the map to drop a pin."}
      </p>
    </div>
  );
}
