import { GoneException, Injectable } from '@nestjs/common';
import { haversineMeters } from '../common/geo.js';
import { JourneyStatus, type Journey } from '../generated/prisma/client.js';
import { JourneyEventsService } from '../journeys/journey-events.service.js';
import { JourneyLinksService } from '../journeys/journey-links.service.js';
import { FINISHED_STATUSES, toJourneyView } from '../journeys/journeys.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import type { LocationPointInput, PushSubscriptionInput } from './tracking.schemas.js';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 2 * 60 * 1000;
/** A fix less accurate than this cannot mark the traveller as arrived. */
const ARRIVAL_MIN_ACCURACY_M = 150;

/** What the traveller's page may know. Never includes the owner's own location. */
export interface TravellerJourneyView {
  status: JourneyStatus;
  ownerName: string;
  pickup: { label: string; lat: number; lng: number };
  arrivalRadiusM: number;
  lastSentAt: Date | null;
  locationRequested: boolean;
  vapidPublicKey: string;
}

export interface IngestResult {
  status: JourneyStatus;
  distanceRemainingM: number | null;
}

@Injectable()
export class TrackingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: JourneyLinksService,
    private readonly events: JourneyEventsService,
    private readonly push: PushService,
  ) {}

  async view(token: string): Promise<TravellerJourneyView> {
    const { journey } = await this.links.resolveTraveller(token);
    const pending = await this.prisma.locationRequest.count({
      where: { journeyId: journey.id, fulfilledAt: null, createdAt: { gte: new Date(Date.now() - 30 * 60_000) } },
    });
    return {
      status: journey.status,
      ownerName: journey.owner.name.split(' ')[0],
      pickup: { label: journey.destinationLabel, lat: journey.destinationLat, lng: journey.destinationLng },
      arrivalRadiusM: journey.arrivalRadiusM,
      lastSentAt: journey.lastSeenAt,
      locationRequested: pending > 0,
      vapidPublicKey: this.push.publicKey,
    };
  }

  /**
   * Stores positions from the traveller and updates the journey: last position,
   * straight-line distance to the pickup point, and arrival.
   */
  async ingest(token: string, points: LocationPointInput[]): Promise<IngestResult> {
    const link = await this.links.resolveTraveller(token);
    const journey = link.journey;
    if (journey.status === JourneyStatus.ENDED) throw new GoneException('This journey has ended.');
    if (journey.status === JourneyStatus.ARRIVED) {
      return { status: journey.status, distanceRemainingM: journey.distanceRemainingM };
    }

    const now = Date.now();
    const valid = points
      .map((p) => ({ ...p, at: new Date(p.recordedAt) }))
      .filter((p) => p.at.getTime() <= now + MAX_CLOCK_SKEW_MS && p.at.getTime() >= now - MAX_AGE_MS)
      .sort((a, b) => a.at.getTime() - b.at.getTime());
    if (valid.length === 0) {
      return { status: journey.status, distanceRemainingM: journey.distanceRemainingM };
    }

    const latest = valid[valid.length - 1];
    const isNewer = !journey.lastSeenAt || latest.at > journey.lastSeenAt;
    const pickup = { lat: journey.destinationLat, lng: journey.destinationLng };
    const distance = Math.round(haversineMeters(latest, pickup));
    const accuracy = latest.accuracyM ?? null;
    const arrived =
      isNewer &&
      distance <= journey.arrivalRadiusM &&
      (accuracy === null || accuracy <= Math.max(journey.arrivalRadiusM, ARRIVAL_MIN_ACCURACY_M));

    const updated: Journey = await this.prisma.$transaction(async (tx) => {
      await tx.locationPoint.createMany({
        data: valid.map((p) => ({
          journeyId: journey.id,
          lat: p.lat,
          lng: p.lng,
          accuracyM: p.accuracyM ?? null,
          speedMps: p.speedMps ?? null,
          heading: p.heading ?? null,
          recordedAt: p.at,
        })),
      });
      await tx.journeyLink.update({ where: { id: link.id }, data: { lastUsedAt: new Date() } });
      await tx.locationRequest.updateMany({
        where: { journeyId: journey.id, fulfilledAt: null },
        data: { fulfilledAt: new Date() },
      });
      if (!isNewer) return journey; // an old batch arrived late; keep the newer position
      return tx.journey.update({
        where: { id: journey.id },
        data: {
          lastLat: latest.lat,
          lastLng: latest.lng,
          lastAccuracyM: accuracy,
          lastSeenAt: latest.at,
          distanceRemainingM: distance,
          status: arrived ? JourneyStatus.ARRIVED : JourneyStatus.ACTIVE,
          startedAt: journey.startedAt ?? new Date(),
          ...(arrived && { arrivedAt: new Date() }),
        },
      });
    });

    if (isNewer) this.events.publish(toJourneyView(updated));
    return { status: updated.status, distanceRemainingM: updated.distanceRemainingM };
  }

  /** The traveller tapped "Stop sharing". */
  async pause(token: string): Promise<{ status: JourneyStatus }> {
    const { journey } = await this.links.resolveTraveller(token);
    if (FINISHED_STATUSES.includes(journey.status) || journey.status === JourneyStatus.WAITING_FOR_TRAVELLER) {
      return { status: journey.status };
    }
    const updated = await this.prisma.journey.update({
      where: { id: journey.id },
      data: { status: JourneyStatus.PAUSED },
    });
    this.events.publish(toJourneyView(updated));
    return { status: updated.status };
  }

  async subscribePush(token: string, input: PushSubscriptionInput): Promise<void> {
    const { journey } = await this.links.resolveTraveller(token);
    if (journey.status === JourneyStatus.ENDED) throw new GoneException('This journey has ended.');
    await this.push.subscribeTraveller(journey.id, input);
  }
}
