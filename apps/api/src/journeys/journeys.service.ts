import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { JourneyStatus, type Journey, type Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateJourneyInput, ListJourneysQuery, UpdateJourneyInput } from './journeys.schemas.js';

const ACTIVE_STATUSES: JourneyStatus[] = [
  JourneyStatus.WAITING_FOR_TRAVELLER,
  JourneyStatus.ACTIVE,
  JourneyStatus.PAUSED,
];
const FINISHED_STATUSES: JourneyStatus[] = [JourneyStatus.ARRIVED, JourneyStatus.ENDED];

export interface JourneyView {
  id: string;
  title: string;
  travellerName: string;
  status: JourneyStatus;
  destination: { label: string; lat: number; lng: number };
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

@Injectable()
export class JourneysService {
  constructor(private readonly prisma: PrismaService) {}

  async create(ownerId: string, input: CreateJourneyInput): Promise<JourneyView> {
    const { destination } = input;
    const journey = await this.prisma.$transaction(async (tx) => {
      if (input.saveDestination) {
        await tx.destination.create({
          data: { userId: ownerId, label: destination.label, lat: destination.lat, lng: destination.lng },
        });
      }
      return tx.journey.create({
        data: {
          ownerId,
          title: input.title,
          travellerName: input.travellerName,
          destinationLabel: destination.label,
          destinationLat: destination.lat,
          destinationLng: destination.lng,
          arrivalRadiusM: input.arrivalRadiusM,
        },
      });
    });
    return toJourneyView(journey);
  }

  async list(ownerId: string, { scope }: ListJourneysQuery): Promise<JourneyView[]> {
    const where: Prisma.JourneyWhereInput = { ownerId };
    if (scope === 'active') where.status = { in: ACTIVE_STATUSES };
    if (scope === 'past') where.status = { in: FINISHED_STATUSES };
    const rows = await this.prisma.journey.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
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
    const updated = await this.prisma.journey.update({
      where: { id },
      data: {
        title: input.title,
        travellerName: input.travellerName,
        arrivalRadiusM: input.arrivalRadiusM,
        ...(input.destination && {
          destinationLabel: input.destination.label,
          destinationLat: input.destination.lat,
          destinationLng: input.destination.lng,
        }),
      },
    });
    return toJourneyView(updated);
  }

  async end(ownerId: string, id: string): Promise<JourneyView> {
    const journey = await this.findOwned(ownerId, id);
    if (journey.status === JourneyStatus.ENDED) return toJourneyView(journey);
    const updated = await this.prisma.journey.update({
      where: { id },
      data: { status: JourneyStatus.ENDED, endedAt: new Date() },
    });
    return toJourneyView(updated);
  }

  /** Deletes the journey with its links and location history. */
  async remove(ownerId: string, id: string): Promise<void> {
    const { count } = await this.prisma.journey.deleteMany({ where: { id, ownerId } });
    if (count === 0) throw new NotFoundException('Journey not found');
  }

  private async findOwned(ownerId: string, id: string): Promise<Journey> {
    // Another user's journey looks exactly like a missing one.
    const journey = await this.prisma.journey.findFirst({ where: { id, ownerId } });
    if (!journey) throw new NotFoundException('Journey not found');
    return journey;
  }
}
