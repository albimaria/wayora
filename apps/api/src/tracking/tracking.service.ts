import { GoneException, Injectable } from '@nestjs/common';
import { haversineMeters, type Point } from '../common/geo.js';
import { JourneyStatus, type Prisma } from '../generated/prisma/client.js';
import {
  averageSpeedMps,
  checkpointReached,
  DEFAULT_TRAVELLER_SPEED_MPS,
  estimateTravelSeconds,
  leavePlan,
} from '../journeys/eta.js';
import { JourneyEventsService } from '../journeys/journey-events.service.js';
import { JourneyLinksService } from '../journeys/journey-links.service.js';
import {
  FINISHED_STATUSES,
  journeyInclude,
  toJourneyView,
  type JourneyWithCheckpoints,
} from '../journeys/journeys.service.js';
import { LeaveReminderService } from '../journeys/leave-reminder.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import { RoutingService } from '../routing/routing.service.js';
import type { LocationPointInput, PushSubscriptionInput } from './tracking.schemas.js';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 2 * 60 * 1000;
/** A fix less accurate than this cannot mark the traveller as arrived. */
const ARRIVAL_MIN_ACCURACY_M = 150;
/** Ask the routing service for a fresh road ETA at most this often per journey (free-tier friendly). */
const ROUTE_EVERY_MS = 2 * 60 * 1000;
/** Window of recent positions used to work out the traveller's average speed. */
const SPEED_WINDOW_MS = 10 * 60 * 1000;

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

interface ValidPoint extends LocationPointInput {
  at: Date;
}

type EtaUpdate = Pick<Prisma.JourneyUpdateInput, 'etaSeconds' | 'etaUpdatedAt' | 'etaSource' | 'routeCheckedAt'>;

@Injectable()
export class TrackingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: JourneyLinksService,
    private readonly events: JourneyEventsService,
    private readonly push: PushService,
    private readonly routing: RoutingService,
    private readonly reminders: LeaveReminderService,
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
   * distance and travel time to the pickup point, checkpoints, arrival, and the
   * owner's "time to leave" reminder.
   */
  async ingest(token: string, points: LocationPointInput[]): Promise<IngestResult> {
    const link = await this.links.resolveTraveller(token);
    const journey = await this.prisma.journey.findUniqueOrThrow({
      where: { id: link.journeyId },
      include: journeyInclude,
    });
    if (journey.status === JourneyStatus.ENDED) throw new GoneException('This journey has ended.');
    if (journey.status === JourneyStatus.ARRIVED) {
      return { status: journey.status, distanceRemainingM: journey.distanceRemainingM };
    }

    const now = Date.now();
    const valid: ValidPoint[] = points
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

    // Network calls (routing) happen before the transaction.
    const eta = isNewer ? await this.computeEta(journey, latest, pickup, distance, arrived, valid) : {};
    const newlyReached = isNewer
      ? journey.checkpoints.filter(
          (c) => !c.reachedAt && checkpointReached({ checkpoint: c, position: latest, accuracyM: accuracy, pickup }),
        )
      : [];

    const updated = await this.prisma.$transaction(async (tx): Promise<JourneyWithCheckpoints> => {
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
      if (newlyReached.length > 0) {
        await tx.checkpoint.updateMany({
          where: { id: { in: newlyReached.map((c) => c.id) }, reachedAt: null },
          data: { reachedAt: latest.at },
        });
      }
      return tx.journey.update({
        where: { id: journey.id },
        data: {
          lastLat: latest.lat,
          lastLng: latest.lng,
          lastAccuracyM: accuracy,
          lastSeenAt: latest.at,
          distanceRemainingM: distance,
          ...eta,
          staleAlertSentAt: null, // a fresh location re-arms the "no update" alert
          status: arrived ? JourneyStatus.ARRIVED : JourneyStatus.ACTIVE,
          startedAt: journey.startedAt ?? new Date(),
          ...(arrived && { arrivedAt: new Date() }),
        },
        include: journeyInclude,
      });
    });

    if (isNewer) {
      this.events.publish(toJourneyView(updated));
      await this.notifyCheckpoints(updated, newlyReached.map((c) => c.label));
      if (arrived) await this.notifyArrived(updated);
      await this.reminders.check(updated);
    }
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
      include: journeyInclude,
    });
    this.events.publish(toJourneyView(updated));
    if (journey.status !== JourneyStatus.PAUSED) {
      await this.push.sendToUser(updated.ownerId, {
        title: `${updated.travellerName ?? 'Your traveller'} stopped sharing their location`,
        body: `Last seen ${updated.distanceRemainingM !== null ? `about ${Math.round(updated.distanceRemainingM / 1000)} km` : 'some distance'} from ${updated.destinationLabel}. Tap to ask for an update.`,
        url: `/journeys/${updated.id}`,
        tag: `wayora-paused-${updated.id}`,
        ttlSeconds: 30 * 60,
      });
    }
    return { status: updated.status };
  }

  async subscribePush(token: string, input: PushSubscriptionInput): Promise<void> {
    const { journey } = await this.links.resolveTraveller(token);
    if (journey.status === JourneyStatus.ENDED) throw new GoneException('This journey has ended.');
    await this.push.subscribeTraveller(journey.id, input);
  }

  /**
   * Travel time to the pickup point. With a routing key: a road ETA at most
   * every 2 minutes (kept in between, so the expected arrival time stays put).
   * Otherwise: straight-line distance x 1.3 at the traveller's recent average speed.
   */
  private async computeEta(
    journey: JourneyWithCheckpoints,
    latest: ValidPoint,
    pickup: Point,
    straightLineM: number,
    arrived: boolean,
    batch: ValidPoint[],
  ): Promise<EtaUpdate> {
    if (arrived) return { etaSeconds: 0, etaUpdatedAt: latest.at, etaSource: journey.etaSource ?? 'ESTIMATE' };

    let routeCheckedAt: Date | undefined;
    if (this.routing.enabled) {
      const due = !journey.routeCheckedAt || latest.at.getTime() - journey.routeCheckedAt.getTime() >= ROUTE_EVERY_MS;
      if (!due && journey.etaSource === 'ROUTE') return {};
      if (due) {
        routeCheckedAt = latest.at; // also on failure, so a broken service isn't hammered
        const route = await this.routing.route(latest, pickup);
        if (route) {
          return { etaSeconds: route.seconds, etaUpdatedAt: latest.at, etaSource: 'ROUTE', routeCheckedAt };
        }
      }
    }

    const recent = await this.prisma.locationPoint.findMany({
      where: { journeyId: journey.id, recordedAt: { gte: new Date(latest.at.getTime() - SPEED_WINDOW_MS) } },
      select: { lat: true, lng: true, recordedAt: true },
      orderBy: { recordedAt: 'asc' },
      take: 200,
    });
    const speed =
      averageSpeedMps([...recent.map((p) => ({ lat: p.lat, lng: p.lng, at: p.recordedAt })), ...batch]) ??
      DEFAULT_TRAVELLER_SPEED_MPS;
    return {
      etaSeconds: estimateTravelSeconds(straightLineM, speed),
      etaUpdatedAt: latest.at,
      etaSource: 'ESTIMATE',
      ...(routeCheckedAt && { routeCheckedAt }),
    };
  }

  /** Arrival Alert: the traveller reached the pickup point. */
  private async notifyArrived(journey: JourneyWithCheckpoints): Promise<void> {
    await this.push.sendToUser(journey.ownerId, {
      title: `${journey.travellerName ?? 'Your traveller'} has arrived`,
      body: `They reached ${journey.destinationLabel}. Location sharing has stopped.`,
      url: `/journeys/${journey.id}`,
      tag: `wayora-arrived-${journey.id}`,
      ttlSeconds: 60 * 60,
    });
  }

  private async notifyCheckpoints(journey: JourneyWithCheckpoints, labels: string[]): Promise<void> {
    if (labels.length === 0) return;
    const who = journey.travellerName ?? 'Your traveller';
    const { expectedArrivalAt } = leavePlan(journey);
    const arrival = expectedArrivalAt
      ? ` Expected at ${journey.destinationLabel} in about ${Math.max(1, Math.round((expectedArrivalAt.getTime() - Date.now()) / 60_000))} min.`
      : '';
    await this.push.sendToUser(journey.ownerId, {
      title: `${who} passed ${labels.join(', ')}`,
      body: `Checkpoint reached.${arrival}`,
      url: `/journeys/${journey.id}`,
      tag: `wayora-checkpoint-${journey.id}`,
      ttlSeconds: 30 * 60,
    });
  }
}
