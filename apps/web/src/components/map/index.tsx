"use client";

import dynamic from "next/dynamic";

export type { LatLng, LeafletMapProps, MapMarker, MarkerKind } from "./leaflet-map";

/** The map, loaded only in the browser (Leaflet needs `window`). */
export const Map = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-2xl border border-border bg-surface-muted" />,
});
