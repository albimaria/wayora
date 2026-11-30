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

/** A place search suggestion. */
export interface PlaceResult extends Place {
  id: string;
  description: string;
  kind: string;
}

export interface Checkpoint extends Place {
  id: string;
  radiusM: number;
  reachedAt: string | null;
}

export type JourneyStatus = "WAITING_FOR_TRAVELLER" | "ACTIVE" | "PAUSED" | "ARRIVED" | "ENDED";

export interface Journey {
  id: string;
  title: string;
  travellerName: string | null;
  status: JourneyStatus;
  /** Pickup point. */
  destination: Place;
  /** Where the owner starts from. */
  origin: Place | null;
  arrivalRadiusM: number;
  lastPosition: { lat: number; lng: number; accuracyM: number | null; seenAt: string } | null;
  distanceRemainingM: number | null;
  etaSeconds: number | null;
  etaUpdatedAt: string | null;
  /** "ROUTE" = road routing service, "ESTIMATE" = distance and recent speed. */
  etaSource: "ROUTE" | "ESTIMATE" | null;
  expectedArrivalAt: string | null;
  ownerTravelSeconds: number | null;
  ownerTravelSource: "ROUTE" | "ESTIMATE" | null;
  leaveBufferMin: number;
  /** When the owner should leave to be at the pickup point leaveBufferMin early. */
  leaveAt: string | null;
  leaveReminderSentAt: string | null;
  checkpoints: Checkpoint[];
  startedAt: string | null;
  arrivedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

/** What the traveller's page receives. */
export interface TravellerJourney {
  status: JourneyStatus;
  ownerName: string;
  pickup: Place;
  arrivalRadiusM: number;
  lastSentAt: string | null;
  locationRequested: boolean;
  vapidPublicKey: string;
}

export const FINISHED_STATUSES: JourneyStatus[] = ["ARRIVED", "ENDED"];

export function travellerLabel(journey: Pick<Journey, "travellerName">): string {
  return journey.travellerName ?? "your traveller";
}
