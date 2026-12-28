import { BadRequestException, Controller, Get, HttpException, HttpStatus, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth.guard.js';
import { LookupService } from './lookup.service.js';
import { lookupTypes, type LookupField, type LookupType } from './lookup.js';

const fields: readonly LookupField[] = ['title', 'director', 'author', 'artist'];
// Typing with a 300 ms pause is a few requests per field; this only stops scripts and runaway loops.
const LIMIT_PER_MINUTE = 90;

@Controller('api/lookup')
@UseGuards(AuthGuard)
export class LookupController {
  private readonly usage = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly lookup: LookupService) {}

  @Get('search')
  search(@Req() request: AuthRequest, @Query('type') type: unknown, @Query('field') field: unknown, @Query('q') q: unknown) {
    if (!lookupTypes.includes(type as LookupType) || !fields.includes(field as LookupField) || typeof q !== 'string') {
      throw new BadRequestException('Некорректный запрос подсказок');
    }
    const query = q.replace(/\s+/g, ' ').trim();
    if (query.length < 2 || query.length > 100) throw new BadRequestException('Некорректный запрос подсказок');
    this.throttle(request.user.id);
    return this.lookup.search(type as LookupType, field as LookupField, query);
  }

  @Get('details')
  async details(@Req() request: AuthRequest, @Query('ref') ref: unknown) {
    if (typeof ref !== 'string' || ref.length > 64) throw new BadRequestException('Некорректный запрос подсказок');
    this.throttle(request.user.id);
    return { fill: (await this.lookup.details(ref)) ?? {} };
  }

  @Get('poster')
  async poster(@Req() request: AuthRequest, @Query('ref') ref: unknown) {
    if (typeof ref !== 'string' || ref.length > 64) throw new BadRequestException('Некорректный запрос подсказок');
    this.throttle(request.user.id);
    return { poster: await this.lookup.poster(ref) };
  }

  private throttle(userId: string) {
    const now = Date.now();
    for (const [key, value] of this.usage) if (value.resetAt <= now) this.usage.delete(key);
    const value = this.usage.get(userId) ?? { count: 0, resetAt: now + 60_000 };
    this.usage.set(userId, value);
    if (++value.count > LIMIT_PER_MINUTE) throw new HttpException('Слишком много запросов подсказок. Подожди минуту.', HttpStatus.TOO_MANY_REQUESTS);
  }
}
