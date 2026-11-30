"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

export interface LatLng {
  lat: number;
  lng: number;
}

export type MarkerKind = "pickup" | "origin" | "traveller" | "checkpoint";

export interface MapMarker extends LatLng {
  id: string;
  kind: MarkerKind;
  label?: string;
}

export interface LeafletMapProps {
  markers?: MapMarker[];
  /** A shaded circle, e.g. the arrival zone around the pickup point. */
  circle?: (LatLng & { radiusM: number }) | null;
  /** When set, clicking the map picks a point. */
  onPick?: (point: LatLng) => void;
  /** Change this value to re-fit the view to all markers (e.g. when a new marker appears). */
  fitKey?: string;
  className?: string;
}

/**
 * Map tiles. Defaults to OpenStreetMap's public servers, which are for light use
 * only; set NEXT_PUBLIC_MAP_TILE_URL / NEXT_PUBLIC_MAP_ATTRIBUTION to a tile
 * provider's free tier before a public launch.
 */
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const DEFAULT_CENTER: L.LatLngTuple = [20.59, 78.96]; // India
const DEFAULT_ZOOM = 5;
const SINGLE_MARKER_ZOOM = 15;

const STYLES: Record<MarkerKind, L.CircleMarkerOptions> = {
  pickup: { radius: 9, color: "#ffffff", weight: 3, fillColor: "#14B8A6", fillOpacity: 1 },
  origin: { radius: 7, color: "#ffffff", weight: 3, fillColor: "#102D35", fillOpacity: 1 },
  traveller: { radius: 10, color: "#102D35", weight: 3, fillColor: "#5EEAD4", fillOpacity: 1 },
  checkpoint: { radius: 6, color: "#102D35", weight: 2, fillColor: "#ffffff", fillOpacity: 1 },
};

/**
 * Map built on Leaflet with OpenStreetMap tiles (free, no API key).
 * Client-only: import it from `@/components/map`, which disables SSR.
 */
export default function LeafletMap({ markers = [], circle, onPick, fitKey, className }: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayers = useRef(new Map<string, L.CircleMarker>());
  const circleRef = useRef<L.Circle | null>(null);
  const lastFitKey = useRef<string | undefined>(undefined);
  const onPickRef = useRef(onPick);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current);
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    map.on("click", (event: L.LeafletMouseEvent) => {
      onPickRef.current?.({ lat: event.latlng.lat, lng: event.latlng.lng });
    });
    mapRef.current = map;

    const layers = markerLayers.current;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      layers.clear();
      circleRef.current = null;
      lastFitKey.current = undefined;
    };
  }, []);

  const markersKey = markers.map((m) => `${m.id}:${m.lat}:${m.lng}:${m.label ?? ""}`).join("|");

  // Sync markers, circle and view with props.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = markerLayers.current;

    const wanted = new Set(markers.map((m) => m.id));
    for (const [id, layer] of layers) {
      if (!wanted.has(id)) {
        layer.remove();
        layers.delete(id);
      }
    }
    for (const marker of markers) {
      const position: L.LatLngTuple = [marker.lat, marker.lng];
      let layer = layers.get(marker.id);
      if (layer) {
        layer.setLatLng(position);
      } else {
        layer = L.circleMarker(position, STYLES[marker.kind]).addTo(map);
        layers.set(marker.id, layer);
      }
      if (marker.label) layer.bindTooltip(marker.label, { direction: "top", offset: [0, -8] });
      if (marker.kind === "traveller") layer.bringToFront();
    }

    if (circle) {
      if (circleRef.current) {
        circleRef.current.setLatLng([circle.lat, circle.lng]).setRadius(circle.radiusM);
      } else {
        circleRef.current = L.circle([circle.lat, circle.lng], {
          radius: circle.radiusM,
          color: "#14B8A6",
          weight: 1.5,
          fillColor: "#14B8A6",
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(map);
      }
    } else {
      circleRef.current?.remove();
      circleRef.current = null;
    }

    const key = fitKey ?? markersKey;
    if (markers.length > 0 && key !== lastFitKey.current) {
      lastFitKey.current = key;
      if (markers.length === 1) {
        map.setView([markers[0].lat, markers[0].lng], Math.max(map.getZoom(), SINGLE_MARKER_ZOOM));
      } else {
        map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng] as L.LatLngTuple)), {
          padding: [40, 40],
          maxZoom: SINGLE_MARKER_ZOOM,
        });
      }
    }
  }, [markersKey, circle?.lat, circle?.lng, circle?.radiusM, fitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={containerRef}
      className={`z-0 overflow-hidden rounded-2xl border border-border ${onPick ? "cursor-crosshair" : ""} ${className ?? "h-72"}`}
    />
  );
}
