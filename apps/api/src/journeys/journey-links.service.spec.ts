import { NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';
import { JourneyLinksService, TRAVELLER_TOKEN_PATTERN } from './journey-links.service.js';

interface LinkRow {
  id: string;
  journeyId: string;
  role: 'TRAVELLER' | 'VIEWER';
  tokenHash: string;
  revokedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
}

function setup(secret = 's'.repeat(40)) {
  const links: LinkRow[] = [];
  const prisma = {
    journeyLink: {
      create: async ({ data }: { data: Omit<LinkRow, 'revokedAt' | 'expiresAt' | 'createdAt'> }) => {
        const row = { ...data, revokedAt: null, expiresAt: null, createdAt: new Date() };
        links.push(row);
        return row;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = links.find((l) => l.id === where.id);
        return row ? { ...row, journey: { id: row.journeyId, owner: { name: 'Albi' } } } : null;
      },
    },
  } as unknown as PrismaService;
  const config = { get: () => secret } as unknown as ConfigService<never, true>;
  return { service: new JourneyLinksService(prisma, config as never), links };
}

describe('JourneyLinksService', () => {
  it('creates a token in the expected format and stores only its hash', async () => {
    const { service, links } = setup();
    const token = await service.createTravellerLink('journey1');
    expect(token).toMatch(TRAVELLER_TOKEN_PATTERN);
    expect(links[0].tokenHash).toHaveLength(64);
    expect(links[0].tokenHash).not.toContain(token.split('.')[1]);
  });

  it('can rebuild the same token from the link id', async () => {
    const { service, links } = setup();
    const token = await service.createTravellerLink('journey1');
    expect(service.tokenFor(links[0].id)).toBe(token);
  });

  it('resolves a valid token to its journey', async () => {
    const { service } = setup();
    const token = await service.createTravellerLink('journey1');
    const link = await service.resolveTraveller(token);
    expect(link.journeyId).toBe('journey1');
  });

  it('rejects a tampered signature, a malformed token and a revoked link', async () => {
    const { service, links } = setup();
    const token = await service.createTravellerLink('journey1');
    const [id, sig] = token.split('.');
    const tampered = `${id}.${sig.startsWith('A') ? 'B' : 'A'}${sig.slice(1)}`;
    await expect(service.resolveTraveller(tampered)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.resolveTraveller('not-a-token')).rejects.toBeInstanceOf(NotFoundException);
    links[0].revokedAt = new Date();
    await expect(service.resolveTraveller(token)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects tokens signed with a different secret', async () => {
    const a = setup('a'.repeat(40));
    const token = await a.service.createTravellerLink('journey1');
    const b = setup('b'.repeat(40));
    b.links.push(...a.links);
    await expect(b.service.resolveTraveller(token)).rejects.toBeInstanceOf(NotFoundException);
  });
});
