import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth.guard.js';
import { AdminGuard } from './admin.guard.js';
import { AdminService } from './admin.service.js';

@Controller('api/admin')
@UseGuards(AuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}
  @Get('me') me(@Req() request: AuthRequest) {
    return request.user;
  }
  @Get('summary') summary() {
    return this.admin.summary();
  }
  @Get('users') users(@Query() query: Record<string, unknown>) {
    return this.admin.users(query);
  }
  @Patch('users/:id/status') status(
    @Req() request: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.admin.setBlocked(request.user.id, id, body);
  }
  @Delete('users/:id') deleteUser(
    @Req() request: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.admin.deleteUser(request.user.id, id, body);
  }
  @Get('entries') entries(@Query() query: Record<string, unknown>) {
    return this.admin.entries(query);
  }
  @Get('entries/:id') entry(@Param('id') id: string) {
    return this.admin.entry(id);
  }
  @Get('categories') categories(@Query() query: Record<string, unknown>) {
    return this.admin.categories(query);
  }
  @Patch('categories/:key') category(
    @Req() request: AuthRequest,
    @Param('key') key: string,
    @Body() body: unknown,
  ) {
    return this.admin.updateCategory(request.user.id, key, body);
  }
  @Get('feedback') feedback(@Query() query: Record<string, unknown>) {
    return this.admin.feedback(query);
  }
  @Get('feedback/:id') feedbackItem(@Param('id') id: string) {
    return this.admin.feedbackItem(id);
  }
  @Patch('feedback/:id/status') resolveFeedback(
    @Req() request: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.admin.resolveFeedback(request.user.id, id, body);
  }
  @Delete('feedback/:id') deleteFeedback(
    @Req() request: AuthRequest,
    @Param('id') id: string,
  ) {
    return this.admin.deleteFeedback(request.user.id, id);
  }
  @Get('audit') audit(@Query() query: Record<string, unknown>) {
    return this.admin.audit(query);
  }
}
