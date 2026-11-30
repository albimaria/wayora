import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { WayoraEnv } from '../config/env.validation.js';
import { JourneyLinkRole, type Journey, type JourneyLink, type Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Token format: `<link id: 32 hex>.<HMAC-SHA256 signature: 43 base64url>` */
export const TRAVELLER_TOKEN_PATTERN = /^[a-f0-9]{32}\.[A-Za-z0-9_-]{43}$/;

export type ResolvedTravellerLink = JourneyLink & { journey: Journey & { owner: { name: string } } };

type Tx = Prisma.TransactionClient | PrismaService;

/**
 * Traveller invite links. The token is the link's id plus an HMAC signature
 * made with LINK_SECRET, so the owner can see the same link again without the
 * token being stored, and a database leak alone cannot forge links.
 */
@Injectable()
export class JourneyLinksService {
  private readonly secret: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<WayoraEnv, true>,
  ) {
    this.secret = config.get('LINK_SECRET', { infer: true });
  }

  tokenFor(linkId: string): string {
    return `${linkId}.${this.sign(linkId)}`;
  }

  async createTravellerLink(journeyId: string, tx: Tx = this.prisma): Promise<string> {
    const id = randomBytes(16).toString('hex');
    const token = this.tokenFor(id);
    await tx.journeyLink.create({
      data: { id, journeyId, role: JourneyLinkRole.TRAVELLER, tokenHash: sha256(token) },
    });
    return token;
  }

  /** The journey's active traveller link, created if it has none yet. */
  async getOrCreateTravellerToken(journeyId: string): Promise<string> {
    const link = await this.prisma.journeyLink.findFirst({
      where: { journeyId, role: JourneyLinkRole.TRAVELLER, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return link ? this.tokenFor(link.id) : this.createTravellerLink(journeyId);
  }

  /** Revokes current traveller links (the old link stops working) and issues a new one. */
  async regenerateTravellerToken(journeyId: string): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      await tx.journeyLink.updateMany({
        where: { journeyId, role: JourneyLinkRole.TRAVELLER, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return this.createTravellerLink(journeyId, tx);
    });
  }

  /** Validates a traveller token. Any problem looks the same: "link not found". */
  async resolveTraveller(token: string): Promise<ResolvedTravellerLink> {
    const invalid = new NotFoundException('This link is not valid or has been replaced.');
    if (!TRAVELLER_TOKEN_PATTERN.test(token)) throw invalid;
    const [id, signature] = token.split('.');
    const expected = Buffer.from(this.sign(id));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw invalid;

    const link = await this.prisma.journeyLink.findUnique({
      where: { id },
      include: { journey: { include: { owner: { select: { name: true } } } } },
    });
    if (!link || link.role !== JourneyLinkRole.TRAVELLER || link.revokedAt) throw invalid;
    if (link.expiresAt && link.expiresAt <= new Date()) throw invalid;
    return link;
  }

  private sign(linkId: string): string {
    return createHmac('sha256', this.secret).update(`traveller:${linkId}`).digest('base64url');
  }
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
