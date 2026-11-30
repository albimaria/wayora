"use client";

import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { PlaceResult } from "@/lib/types";
import { inputClass } from "../ui/field";

interface PlaceSearchProps {
  label: string;
  placeholder?: string;
  /** Rank results near this point higher (rounded to ~10 km by the API). */
  near?: { lat: number; lng: number } | null;
  onSelect: (place: PlaceResult) => void;
  autoFocus?: boolean;
}

const MIN_CHARS = 3;
const DEBOUNCE_MS = 350;

/** Type a place name, pick a suggestion. Searches OpenStreetMap through the WAYORA API. */
export function PlaceSearch({ label, placeholder, near, onSelect, autoFocus }: PlaceSearchProps) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState<"idle" | "loading" | "empty" | "error">("idle");
  const [error, setError] = useState("");
  const skipNext = useRef(false);

  const nearLat = near?.lat;
  const nearLng = near?.lng;

  useEffect(() => {
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    const q = query.trim();
    if (q.length < MIN_CHARS) return; // results are cleared in onChange
    let cancelled = false;
    const timer = setTimeout(() => {
      setStatus("loading");
      const params = new URLSearchParams({ q });
      if (nearLat !== undefined && nearLng !== undefined) {
        params.set("lat", String(nearLat));
        params.set("lng", String(nearLng));
      }
      api<{ results: PlaceResult[] }>(`/geo/search?${params}`)
        .then(({ results }) => {
          if (cancelled) return;
          setResults(results);
          setActive(results.length > 0 ? 0 : -1);
          setStatus(results.length > 0 ? "idle" : "empty");
          setOpen(true);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setResults([]);
          setStatus("error");
          setError(err instanceof ApiError ? err.message : "Search failed.");
          setOpen(true);
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, nearLat, nearLng]);

  function choose(place: PlaceResult) {
    skipNext.current = true; // don't search again for the text we just filled in
    setQuery(place.label);
    setOpen(false);
    setResults([]);
    onSelect(place);
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="search"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          autoComplete="off"
          autoFocus={autoFocus}
          className={`${inputClass} pr-10`}
          placeholder={placeholder ?? "Search for a place, e.g. Puducherry New Bus Stand"}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            if (e.target.value.trim().length < MIN_CHARS) {
              setResults([]);
              setStatus("idle");
            }
          }}
          onFocus={() => results.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!open || results.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => (i + 1) % results.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => (i - 1 + results.length) % results.length);
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              choose(results[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {status === "loading" && (
          <span
            className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-brand-teal border-t-transparent"
            aria-hidden
          />
        )}
      </div>

      {open && (results.length > 0 || status === "empty" || status === "error") && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-border bg-surface py-1 shadow-lg"
        >
          {results.map((place, index) => (
            <li
              key={`${place.id}-${index}`}
              role="option"
              aria-selected={index === active}
              className={`cursor-pointer px-3.5 py-2.5 ${index === active ? "bg-surface-muted" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(place);
              }}
              onMouseEnter={() => setActive(index)}
            >
              <p className="text-sm font-medium">{place.label}</p>
              {place.description && <p className="truncate text-xs text-muted">{place.description}</p>}
            </li>
          ))}
          {status === "empty" && (
            <li className="px-3.5 py-2.5 text-sm text-muted">No places found. Try another name, or tap the map.</li>
          )}
          {status === "error" && <li className="px-3.5 py-2.5 text-sm text-red-700 dark:text-red-400">{error}</li>}
        </ul>
      )}
    </div>
  );
}
