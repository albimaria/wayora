export interface User {
  id: string;
  email: string;
  name: string;
  timezone: string;
  createdAt: string;
}

export interface Place {
  label: string;
  lat: number;
  lng: number;
}

export interface Destination extends Place {
  id: string;
  address: string | null;
  createdAt: string;
}

export type JourneyStatus = "WAITING_FOR_TRAVELLER" | "ACTIVE" | "PAUSED" | "ARRIVED" | "ENDED";

export interface Journey {
  id: string;
  title: string;
  travellerName: string;
  status: JourneyStatus;
  destination: Place;
  arrivalRadiusM: number;
  lastPosition: { lat: number; lng: number; accuracyM: number | null; seenAt: string } | null;
  distanceRemainingM: number | null;
  etaSeconds: number | null;
  startedAt: string | null;
  arrivedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

export const FINISHED_STATUSES: JourneyStatus[] = ["ARRIVED", "ENDED"];
