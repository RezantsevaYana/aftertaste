import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth.guard.js';
import { PushService, type PushPreferences } from './push.service.js';
import { isPushEndpoint, readSubscription } from './push-subscription.js';

@Controller('api/push')
@UseGuards(AuthGuard)
export class PushController {
  constructor(private readonly push: PushService) {}

  /** The VAPID key (null — push is off on this server) and the kinds the user wants. */
  @Get()
  settings(@Req() req: AuthRequest) {
    return this.push.settings(req.user.id);
  }

  @Put('preferences')
  preferences(@Req() req: AuthRequest, @Body() body: unknown) {
    const value = (body ?? {}) as Record<string, unknown>;
    const keys = ['advice', 'companions', 'friends'] as const;
    const given = keys.filter((key) => value[key] !== undefined);
    if (!given.length || given.some((key) => typeof value[key] !== 'boolean'))
      throw new BadRequestException('Некорректные настройки уведомлений');
    return this.push.updatePreferences(
      req.user.id,
      Object.fromEntries(given.map((key) => [key, value[key]])) as Partial<PushPreferences>,
    );
  }

  @Put('subscription')
  @HttpCode(204)
  async subscribe(@Req() req: AuthRequest, @Body() body: unknown) {
    await this.push.subscribe(req.user.id, readSubscription(body));
  }

  /** Whether this browser's subscription belongs to the signed-in account (not the last one). */
  @Post('subscription/check')
  @HttpCode(200)
  async check(@Req() req: AuthRequest, @Body() body: unknown) {
    const endpoint = (body as Record<string, unknown> | null)?.endpoint;
    if (!isPushEndpoint(endpoint))
      throw new BadRequestException('Некорректная подписка на уведомления');
    return { subscribed: await this.push.isSubscribed(req.user.id, endpoint) };
  }

  @Delete('subscription')
  @HttpCode(204)
  async unsubscribe(@Req() req: AuthRequest, @Body() body: unknown) {
    const endpoint = (body as Record<string, unknown> | null)?.endpoint;
    if (!isPushEndpoint(endpoint))
      throw new BadRequestException('Некорректная подписка на уведомления');
    await this.push.unsubscribe(req.user.id, endpoint);
  }
}
