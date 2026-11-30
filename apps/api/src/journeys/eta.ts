import { haversineMeters, type Point } from '../common/geo.js';

/** Roads are longer than a straight line; ~1.3x is a common rule of thumb. */
export const ROAD_FACTOR = 1.3;
/** Assumed traveller speed when the recent speed is unknown (a bus on a highway with stops). */
export const DEFAULT_TRAVELLER_SPEED_MPS = 40 / 3.6;
/** Assumed speed for the owner's local trip to the pickup point (city traffic). */
export const DEFAULT_OWNER_SPEED_MPS = 25 / 3.6;
/** Slower than ~9 km/h is treated as a temporary stop, not the trend. */
const MIN_SPEED_MPS = 9 / 3.6;
const MAX_SPEED_MPS = 110 / 3.6;

/** Travel time from a straight-line distance, assuming roads ~30% longer. */
export function estimateTravelSeconds(straightLineM: number, speedMps: number): number {
  const speed = Math.min(Math.max(speedMps, MIN_SPEED_MPS), MAX_SPEED_MPS);
  return Math.round((straightLineM * ROAD_FACTOR) / speed);
}

export interface TimedPoint extends Point {
  at: Date;
}

/**
 * Average speed over recent positions (path length / time). Smooths out stops
 * at signals and short bursts of speed. Returns null if there isn't enough
 * movement or time to judge.
 */
export function averageSpeedMps(points: TimedPoint[]): number | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.at.getTime() - b.at.getTime());
  let path = 0;
  for (let i = 1; i < sorted.length; i++) path += haversineMeters(sorted[i - 1], sorted[i]);
  const seconds = (sorted[sorted.length - 1].at.getTime() - sorted[0].at.getTime()) / 1000;
  if (seconds < 60 || path < 100) return null;
  return Math.min(path / seconds, MAX_SPEED_MPS);
}

export interface LeavePlanInput {
  etaSeconds: number | null;
  etaUpdatedAt: Date | null;
  ownerTravelSeconds: number | null;
  leaveBufferMin: number;
}

export interface LeavePlan {
  /** When the traveller is expected at the pickup point. */
  expectedArrivalAt: Date | null;
  /** When the owner should leave to be there `leaveBufferMin` minutes early. */
  leaveAt: Date | null;
}

export function leavePlan(input: LeavePlanInput): LeavePlan {
  if (input.etaSeconds === null || !input.etaUpdatedAt) return { expectedArrivalAt: null, leaveAt: null };
  const expectedArrivalAt = new Date(input.etaUpdatedAt.getTime() + input.etaSeconds * 1000);
  if (input.ownerTravelSeconds === null) return { expectedArrivalAt, leaveAt: null };
  const leaveAt = new Date(
    expectedArrivalAt.getTime() - input.ownerTravelSeconds * 1000 - input.leaveBufferMin * 60_000,
  );
  return { expectedArrivalAt, leaveAt };
}

export interface CheckpointCheck {
  checkpoint: Point & { radiusM: number };
  position: Point;
  accuracyM: number | null;
  pickup: Point;
}

/**
 * A checkpoint counts as reached when the traveller is inside its radius, or
 * as passed when they are already clearly closer to the pickup point than the
 * checkpoint is (e.g. the phone was locked while going through the town).
 */
export function checkpointReached({ checkpoint, position, accuracyM, pickup }: CheckpointCheck): boolean {
  if (accuracyM !== null && accuracyM > Math.max(checkpoint.radiusM, 1000)) return false;
  if (haversineMeters(position, checkpoint) <= checkpoint.radiusM) return true;
  const checkpointToPickup = haversineMeters(checkpoint, pickup);
  const travellerToPickup = haversineMeters(position, pickup);
  return travellerToPickup + checkpoint.radiusM < checkpointToPickup;
}
