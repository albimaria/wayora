import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Destination } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  MAX_DESTINATIONS_PER_USER,
  type CreateDestinationInput,
  type UpdateDestinationInput,
} from './destinations.schemas.js';

export interface DestinationView {
  id: string;
  label: string;
  address: string | null;
  lat: number;
  lng: number;
  createdAt: Date;
}

const toView = (d: Destination): DestinationView => ({
  id: d.id,
  label: d.label,
  address: d.address,
  lat: d.lat,
  lng: d.lng,
  createdAt: d.createdAt,
});

@Injectable()
export class DestinationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<DestinationView[]> {
    const rows = await this.prisma.destination.findMany({
      where: { userId },
      orderBy: { label: 'asc' },
    });
    return rows.map(toView);
  }

  async create(userId: string, input: CreateDestinationInput): Promise<DestinationView> {
    const count = await this.prisma.destination.count({ where: { userId } });
    if (count >= MAX_DESTINATIONS_PER_USER) {
      throw new BadRequestException(
        `You can save up to ${MAX_DESTINATIONS_PER_USER} places. Delete one to add another.`,
      );
    }
    return toView(await this.prisma.destination.create({ data: { ...input, userId } }));
  }

  async update(userId: string, id: string, input: UpdateDestinationInput): Promise<DestinationView> {
    const { count } = await this.prisma.destination.updateMany({ where: { id, userId }, data: input });
    if (count === 0) throw new NotFoundException('Place not found');
    return toView(await this.prisma.destination.findUniqueOrThrow({ where: { id } }));
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.destination.deleteMany({ where: { id, userId } });
    if (count === 0) throw new NotFoundException('Place not found');
  }
}
