import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { haversineMeters } from '../common/geo.js';
import {
  JourneyStatus,
  LocationRequestChannel,
  type Checkpoint,
  type Journey,
  type Prisma,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import { RoutingService } from '../routing/routing.service.js';
import { DEFAULT_OWNER_SPEED_MPS, estimateTravelSeconds, leavePlan } from './eta.js';
import { JourneyEventsService } from './journey-events.service.js';
import { JourneyLinksService } from './journey-links.service.js';
import {
  titleForPickup,
  type CreateCheckpointInput,
  type CreateJourneyInput,
  type ListJourneysQuery,
  type UpdateJourneyInput,
} from './journeys.schemas.js';

export const ACTIVE_STATUSES: JourneyStatus[] = [
  JourneyStatus.WAITING_FOR_TRAVELLER,
  JourneyStatus.ACTIVE,
  JourneyStatus.PAUSED,
];
export const FINISHED_STATUSES: JourneyStatus[] = [JourneyStatus.ARRIVED, JourneyStatus.ENDED];
export const MAX_CHECKPOINTS = 10;

/** Load checkpoints with every journey that is turned into a view. */
export const journeyInclude = { checkpoints: { orderBy: { createdAt: 'asc' } } } as const;
export type JourneyWithCheckpoints = Journey & { checkpoints: Checkpoint[] };

export interface CheckpointView {
  id: string;
  label: string;
  lat: number;
  lng: number;
  radiusM: number;
  reachedAt: Date | null;
}

export interface JourneyView {
  id: string;
  title: string;
  travellerName: string | null;
  status: JourneyStatus;
  destination: { label: string; lat: number; lng: number };
  origin: { label: string; lat: number; lng: number } | null;
  arrivalRadiusM: number;
  lastPosition: { lat: number; lng: number; accuracyM: number | null; seenAt: Date } | null;
  distanceRemainingM: number | null;
  etaSeconds: number | null;
  etaUpdatedAt: Date | null;
  /** "ROUTE": road routing service; "ESTIMATE": WAYORA's distance/speed estimate. */
  etaSource: string | null;
  expectedArrivalAt: Date | null;
  ownerTravelSeconds: number | null;
  ownerTravelSource: string | null;
  leaveBufferMin: number;
  leaveAt: Date | null;
  leaveReminderSentAt: Date | null;
  checkpoints: CheckpointView[];
  startedAt: Date | null;
  arrivedAt: Date | null;
  endedAt: Date | null;
  createdAt: Date;
}

export function toJourneyView(j: JourneyWithCheckpoints): JourneyView {
  const plan = leavePlan(j);
  return {
    id: j.id,
    title: j.title,
    travellerName: j.travellerName,
    status: j.status,
    destination: { label: j.destinationLabel, lat: j.destinationLat, lng: j.destinationLng },
    origin:
      j.originLat !== null && j.originLng !== null
        ? { label: j.originLabel ?? 'Your location', lat: j.originLat, lng: j.originLng }
        : null,
    arrivalRadiusM: j.arrivalRadiusM,
    lastPosition:
      j.lastLat !== null && j.lastLng !== null && j.lastSeenAt
        ? { lat: j.lastLat, lng: j.lastLng, accuracyM: j.lastAccuracyM, seenAt: j.lastSeenAt }
        : null,
    distanceRemainingM: j.distanceRemainingM,
    etaSeconds: j.etaSeconds,
    etaUpdatedAt: j.etaUpdatedAt,
    etaSource: j.etaSource,
    expectedArrivalAt: j.status === JourneyStatus.ARRIVED ? j.arrivedAt : plan.expectedArrivalAt,
    ownerTravelSeconds: j.ownerTravelSeconds,
    ownerTravelSource: j.ownerTravelSource,
    leaveBufferMin: j.leaveBufferMin,
    leaveAt: FINISHED_STATUSES.includes(j.status) ? null : plan.leaveAt,
    leaveReminderSentAt: j.leaveReminderSentAt,
    checkpoints: j.checkpoints.map((c) => ({
      id: c.id,
      label: c.label,
      lat: c.lat,
      lng: c.lng,
      radiusM: c.radiusM,
      reachedAt: c.reachedAt,
    })),
    startedAt: j.startedAt,
    arrivedAt: j.arrivedAt,
    endedAt: j.endedAt,
    createdAt: j.createdAt,
  };
}

export interface LocationRequestResult {
  /** Browsers that accepted the notification. 0 means: fall back to WhatsApp. */
  pushDelivered: number;
}

@Injectable()
export class JourneysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: JourneyLinksService,
    private readonly events: JourneyEventsService,
    private readonly push: PushService,
    private readonly routing: RoutingService,
  ) {}

  async create(ownerId: string, input: CreateJourneyInput): Promise<{ journey: JourneyView; inviteToken: string }> {
    const { destination, origin } = input;
    const ownerTravel = origin ? await this.ownerTravel(origin, destination) : null;
    return this.prisma.$transaction(async (tx) => {
      if (input.saveDestination) {
        await tx.destination.create({
          data: { userId: ownerId, label: destination.label, lat: destination.lat, lng: destination.lng },
        });
      }
      const journey = await tx.journey.create({
        data: {
          ownerId,
          title: titleForPickup(destination.label),
          travellerName: input.travellerName ?? null,
          destinationLabel: destination.label,
          destinationLat: destination.lat,
          destinationLng: destination.lng,
          originLabel: origin?.label ?? null,
          originLat: origin?.lat ?? null,
          originLng: origin?.lng ?? null,
          ownerTravelSeconds: ownerTravel?.seconds ?? null,
          ownerTravelSource: ownerTravel?.source ?? null,
          arrivalRadiusM: input.arrivalRadiusM,
          leaveBufferMin: input.leaveBufferMin,
        },
        include: journeyInclude,
      });
      const inviteToken = await this.links.createTravellerLink(journey.id, tx);
      return { journey: toJourneyView(journey), inviteToken };
    });
  }

  async list(ownerId: string, { scope }: ListJourneysQuery): Promise<JourneyView[]> {
    const where: Prisma.JourneyWhereInput = { ownerId };
    if (scope === 'active') where.status = { in: ACTIVE_STATUSES };
    if (scope === 'past') where.status = { in: FINISHED_STATUSES };
    const rows = await this.prisma.journey.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: journeyInclude,
    });
    return rows.map(toJourneyView);
  }

  async get(ownerId: string, id: string): Promise<JourneyView> {
    return toJourneyView(await this.findOwned(ownerId, id));
  }

  async update(ownerId: string, id: string, input: UpdateJourneyInput): Promise<JourneyView> {
    const journey = await this.findOwned(ownerId, id);
    if (FINISHED_STATUSES.includes(journey.status)) {
      throw new ConflictException('This journey has finished and can no longer be edited');
    }
    const data: Prisma.JourneyUpdateInput = {
      title: input.title,
      travellerName: input.travellerName,
      arrivalRadiusM: input.arrivalRadiusM,
      leaveBufferMin: input.leaveBufferMin,
    };
    if (input.destination) {
      data.destinationLabel = input.destination.label;
      data.destinationLat = input.destination.lat;
      data.destinationLng = input.destination.lng;
      if (!input.title && journey.title === titleForPickup(journey.destinationLabel)) {
        data.title = titleForPickup(input.destination.label); // keep the automatic name in sync
      }
      // The traveller's ETA was for the old pickup point; recalculate on their next update.
      data.etaSeconds = null;
      data.etaUpdatedAt = null;
      data.etaSource = null;
      data.routeCheckedAt = null;
    }
    if (input.origin !== undefined) {
      data.originLabel = input.origin?.label ?? null;
      data.originLat = input.origin?.lat ?? null;
      data.originLng = input.origin?.lng ?? null;
    }
    const newOrigin = input.origin === undefined ? this.originOf(journey) : input.origin;
    if (input.origin !== undefined || input.destination) {
      const pickup = input.destination ?? { lat: journey.destinationLat, lng: journey.destinationLng };
      const travel = newOrigin ? await this.ownerTravel(newOrigin, pickup) : null;
      data.ownerTravelSeconds = travel?.seconds ?? null;
      data.ownerTravelSource = travel?.source ?? null;
    }
    // A changed plan deserves a fresh "time to leave" reminder.
    if (input.origin !== undefined || input.destination || input.leaveBufferMin !== undefined) {
      data.leaveReminderSentAt = null;
    }
    const updated = toJourneyView(
      await this.prisma.journey.update({ where: { id }, data, include: journeyInclude }),
    );
    this.events.publish(updated);
    return updated;
  }

  async end(ownerId: string, id: string): Promise<JourneyView> {
    const journey = await this.findOwned(ownerId, id);
    if (journey.status === JourneyStatus.ENDED) return toJourneyView(journey);
    const updated = toJourneyView(
      await this.prisma.journey.update({
        where: { id },
        data: { status: JourneyStatus.ENDED, endedAt: new Date() },
        include: journeyInclude,
      }),
    );
    this.events.publish(updated);
    return updated;
  }

  /** Deletes the journey with its links, checkpoints, location history and subscriptions. */
  async remove(ownerId: string, id: string): Promise<void> {
    const { count } = await this.prisma.journey.deleteMany({ where: { id, ownerId } });
    if (count === 0) throw new NotFoundException('Journey not found');
  }

  async addCheckpoint(ownerId: string, id: string, input: CreateCheckpointInput): Promise<JourneyView> {
    const journey = await this.findOwned(ownerId, id);
    if (FINISHED_STATUSES.includes(journey.status)) throw new ConflictException('This journey has finished');
    if (journey.checkpoints.length >= MAX_CHECKPOINTS) {
      throw new BadRequestException(`A journey can have up to ${MAX_CHECKPOINTS} checkpoints.`);
    }
    const pickup = { lat: journey.destinationLat, lng: journey.destinationLng };
    if (haversineMeters(input, pickup) <= journey.arrivalRadiusM) {
      throw new BadRequestException('That spot is inside the arrival zone. Choose a place along the way.');
    }
    await this.prisma.checkpoint.create({ data: { journeyId: id, ...input } });
    const updated = toJourneyView(await this.findOwned(ownerId, id));
    this.events.publish(updated);
    return updated;
  }

  async removeCheckpoint(ownerId: string, id: string, checkpointId: string): Promise<JourneyView> {
    await this.findOwned(ownerId, id);
    const { count } = await this.prisma.checkpoint.deleteMany({ where: { id: checkpointId, journeyId: id } });
    if (count === 0) throw new NotFoundException('Checkpoint not found');
    const updated = toJourneyView(await this.findOwned(ownerId, id));
    this.events.publish(updated);
    return updated;
  }

  async inviteToken(ownerId: string, id: string, regenerate = false): Promise<string> {
    const journey = await this.findOwned(ownerId, id);
    if (FINISHED_STATUSES.includes(journey.status)) {
      throw new ConflictException('This journey has finished');
    }
    return regenerate
      ? this.links.regenerateTravellerToken(id)
      : this.links.getOrCreateTravellerToken(id);
  }

  /** "Request location": notify the traveller's browser, or tell the caller to use WhatsApp. */
  async requestLocation(ownerId: string, id: string): Promise<LocationRequestResult> {
    const journey = await this.prisma.journey.findFirst({
      where: { id, ownerId },
      include: { owner: { select: { name: true } } },
    });
    if (!journey) throw new NotFoundException('Journey not found');
    if (FINISHED_STATUSES.includes(journey.status)) throw new ConflictException('This journey has finished');

    const token = await this.links.getOrCreateTravellerToken(id);
    const ownerFirstName = journey.owner.name.split(' ')[0];
    const pushDelivered = await this.push.sendToTraveller(id, {
      title: `${ownerFirstName} wants your location`,
      body: `Tap to share where you are now, so ${ownerFirstName} knows when to leave for ${journey.destinationLabel}.`,
      url: `/t/${token}?request=1`,
      tag: `wayora-location-${id}`,
    });
    await this.prisma.locationRequest.create({
      data: {
        journeyId: id,
        channel: pushDelivered > 0 ? LocationRequestChannel.PUSH : LocationRequestChannel.WHATSAPP,
      },
    });
    return { pushDelivered };
  }

  async assertOwned(ownerId: string, id: string): Promise<JourneyView> {
    return toJourneyView(await this.findOwned(ownerId, id));
  }

  /** The owner's own trip to the pickup point: by road if available, otherwise estimated. */
  private async ownerTravel(
    from: { lat: number; lng: number },
    to: { lat: number; lng: number },
  ): Promise<{ seconds: number; source: 'ROUTE' | 'ESTIMATE' }> {
    const route = await this.routing.route(from, to);
    if (route) return { seconds: route.seconds, source: 'ROUTE' };
    return { seconds: estimateTravelSeconds(haversineMeters(from, to), DEFAULT_OWNER_SPEED_MPS), source: 'ESTIMATE' };
  }

  private originOf(journey: Journey): { lat: number; lng: number } | null {
    return journey.originLat !== null && journey.originLng !== null
      ? { lat: journey.originLat, lng: journey.originLng }
      : null;
  }

  private async findOwned(ownerId: string, id: string): Promise<JourneyWithCheckpoints> {
    // Another user's journey looks exactly like a missing one.
    const journey = await this.prisma.journey.findFirst({ where: { id, ownerId }, include: journeyInclude });
    if (!journey) throw new NotFoundException('Journey not found');
    return journey;
  }
}
