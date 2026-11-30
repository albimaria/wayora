import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  JourneyStatus,
  LocationRequestChannel,
  type Journey,
  type Prisma,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import { JourneyEventsService } from './journey-events.service.js';
import { JourneyLinksService } from './journey-links.service.js';
import {
  titleForPickup,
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
  startedAt: Date | null;
  arrivedAt: Date | null;
  endedAt: Date | null;
  createdAt: Date;
}

export function toJourneyView(j: Journey): JourneyView {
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
  ) {}

  async create(ownerId: string, input: CreateJourneyInput): Promise<{ journey: JourneyView; inviteToken: string }> {
    const { destination, origin } = input;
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
          arrivalRadiusM: input.arrivalRadiusM,
        },
      });
      const inviteToken = await this.links.createTravellerLink(journey.id, tx);
      return { journey: toJourneyView(journey), inviteToken };
    });
  }

  async list(ownerId: string, { scope }: ListJourneysQuery): Promise<JourneyView[]> {
    const where: Prisma.JourneyWhereInput = { ownerId };
    if (scope === 'active') where.status = { in: ACTIVE_STATUSES };
    if (scope === 'past') where.status = { in: FINISHED_STATUSES };
    const rows = await this.prisma.journey.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 });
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
    };
    if (input.destination) {
      data.destinationLabel = input.destination.label;
      data.destinationLat = input.destination.lat;
      data.destinationLng = input.destination.lng;
      if (!input.title && journey.title === titleForPickup(journey.destinationLabel)) {
        data.title = titleForPickup(input.destination.label); // keep the automatic name in sync
      }
    }
    if (input.origin !== undefined) {
      data.originLabel = input.origin?.label ?? null;
      data.originLat = input.origin?.lat ?? null;
      data.originLng = input.origin?.lng ?? null;
    }
    const updated = toJourneyView(await this.prisma.journey.update({ where: { id }, data }));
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
      }),
    );
    this.events.publish(updated);
    return updated;
  }

  /** Deletes the journey with its links, location history and subscriptions. */
  async remove(ownerId: string, id: string): Promise<void> {
    const { count } = await this.prisma.journey.deleteMany({ where: { id, ownerId } });
    if (count === 0) throw new NotFoundException('Journey not found');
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

  private async findOwned(ownerId: string, id: string): Promise<Journey> {
    // Another user's journey looks exactly like a missing one.
    const journey = await this.prisma.journey.findFirst({ where: { id, ownerId } });
    if (!journey) throw new NotFoundException('Journey not found');
    return journey;
  }
}
