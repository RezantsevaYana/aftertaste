import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { readFeedback } from './feedback.js';

const HOURLY_LIMIT = 10;

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    data: Awaited<ReturnType<typeof readFeedback>>,
  ) {
    // The client repeats the request with the same id when the connection drops.
    if (await this.isSaved(userId, data.id)) return;
    const recent = await this.prisma.feedback.count({
      where: { userId, createdAt: { gte: new Date(Date.now() - 3_600_000) } },
    });
    if (recent >= HOURLY_LIMIT)
      throw new HttpException(
        'Слишком много сообщений подряд. Попробуй через час.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const { count } = await this.prisma.feedback.createMany({
      data: [{ ...data, userId }],
      skipDuplicates: true,
    });
    if (!count) await this.isSaved(userId, data.id);
  }

  private async isSaved(userId: string, id: string) {
    const saved = await this.prisma.feedback.findUnique({
      where: { id },
      select: { userId: true },
    });
    if (saved && saved.userId !== userId)
      throw new ConflictException('Не удалось отправить. Попробуй ещё раз.');
    return !!saved;
  }
}
