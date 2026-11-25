import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Patch,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { clearAuthCookies } from '../auth/auth.cookies.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { PasswordService } from '../auth/password.service.js';
import type { WayoraEnv } from '../config/env.validation.js';
import { toPublicUser, type PublicUser } from '../common/public-user.js';
import { PrismaService } from '../prisma/prisma.service.js';

const timezones = new Set(Intl.supportedValuesOf('timeZone'));

const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    timezone: z
      .string()
      .refine((tz) => timezones.has(tz), 'Unknown time zone')
      .optional(),
  })
  .strict();

const deleteMeSchema = z.object({ password: z.string().min(1, 'Enter your password').max(128) });

@ApiTags('Account')
@ApiCookieAuth()
@Controller('me')
export class UsersController {
  private readonly secureCookies: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    config: ConfigService<WayoraEnv, true>,
  ) {
    this.secureCookies = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  @Get()
  async me(@CurrentUser() auth: AuthUser): Promise<{ user: PublicUser }> {
    const user = await this.prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user) throw new NotFoundException();
    return { user: toPublicUser(user) };
  }

  @Patch()
  async update(
    @CurrentUser() auth: AuthUser,
    @Body({ schema: updateMeSchema }) body: z.infer<typeof updateMeSchema>,
  ): Promise<{ user: PublicUser }> {
    const user = await this.prisma.user.update({ where: { id: auth.userId }, data: body });
    return { user: toPublicUser(user) };
  }

  /** Permanently deletes the account and all its journeys, places and location history. */
  @Delete()
  @HttpCode(204)
  async remove(
    @CurrentUser() auth: AuthUser,
    @Body({ schema: deleteMeSchema }) body: z.infer<typeof deleteMeSchema>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user) throw new NotFoundException();
    if (!(await this.passwords.verify(user.passwordHash, body.password))) {
      throw new UnauthorizedException('Password is incorrect');
    }
    await this.prisma.user.delete({ where: { id: user.id } });
    clearAuthCookies(res, this.secureCookies);
  }
}
