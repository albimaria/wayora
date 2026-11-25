"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface LeafletMapProps {
  /** The selected point, shown as a teal marker. */
  marker?: LatLng | null;
  /** Draws a circle of this radius (metres) around the marker, e.g. the arrival zone. */
  radiusM?: number;
  /** When set, clicking the map picks a point. */
  onPick?: (point: LatLng) => void;
  className?: string;
}

const DEFAULT_CENTER: L.LatLngTuple = [20.59, 78.96]; // India
const DEFAULT_ZOOM = 5;
const MARKER_ZOOM = 15;
const TEAL = "#14B8A6";

/**
 * Map built on Leaflet with OpenStreetMap tiles (free, no API key).
 * Client-only: load it through `@/components/map` which disables SSR.
 */
export default function LeafletMap({ marker, radiusM, onPick, className }: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    map.on("click", (event: L.LeafletMouseEvent) => {
      onPickRef.current?.({ lat: event.latlng.lat, lng: event.latlng.lng });
    });
    mapRef.current = map;

    // The container can change size after layout (e.g. in a grid); keep tiles aligned.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  // Keep the marker and arrival circle in sync with props.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!marker) {
      markerRef.current?.remove();
      circleRef.current?.remove();
      markerRef.current = null;
      circleRef.current = null;
      return;
    }

    const position: L.LatLngTuple = [marker.lat, marker.lng];
    if (markerRef.current) {
      markerRef.current.setLatLng(position);
    } else {
      markerRef.current = L.circleMarker(position, {
        radius: 9,
        color: "#ffffff",
        weight: 3,
        fillColor: TEAL,
        fillOpacity: 1,
      }).addTo(map);
    }

    if (radiusM) {
      if (circleRef.current) {
        circleRef.current.setLatLng(position).setRadius(radiusM);
      } else {
        circleRef.current = L.circle(position, {
          radius: radiusM,
          color: TEAL,
          weight: 1.5,
          fillColor: TEAL,
          fillOpacity: 0.12,
        }).addTo(map);
      }
    } else {
      circleRef.current?.remove();
      circleRef.current = null;
    }

    map.setView(position, Math.max(map.getZoom(), MARKER_ZOOM));
  }, [marker?.lat, marker?.lng, radiusM]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={containerRef}
      className={`z-0 overflow-hidden rounded-2xl border border-border ${onPick ? "cursor-crosshair" : ""} ${className ?? "h-72"}`}
    />
  );
}
