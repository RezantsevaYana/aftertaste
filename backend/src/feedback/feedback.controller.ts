import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth.guard.js';
import { readFeedback } from './feedback.js';
import { FeedbackService } from './feedback.service.js';

@Controller('api/feedback')
@UseGuards(AuthGuard)
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post()
  @HttpCode(204)
  async create(@Req() request: AuthRequest, @Body() body: unknown) {
    await this.feedback.create(request.user.id, await readFeedback(body));
  }
}
