import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth.guard.js';
import { SocialService } from './social.service.js';

@Controller('api/social')
@UseGuards(AuthGuard)
export class SocialController {
  constructor(private readonly social: SocialService) {}
  @Get('people')
  people(
    @Req() req: AuthRequest,
    @Query('q') q = '',
    @Query('tab') tab = 'search',
    @Query('cursor') cursor?: string,
  ) {
    return this.social.people(req.user.id, q, tab, cursor);
  }
  @Get('people/:id')
  profile(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.social.profile(req.user.id, id);
  }
  @Get('entries/:id')
  entryLink(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.social.entryLink(req.user.id, id);
  }
  @Post('friends/:id')
  @HttpCode(204)
  request(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.social.friendship(req.user.id, id, 'request');
  }
  @Post('friends/:id/accept')
  @HttpCode(204)
  accept(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.social.friendship(req.user.id, id, 'accept');
  }
  @Delete('friends/:id')
  @HttpCode(204)
  remove(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.social.friendship(req.user.id, id, 'remove');
  }
  @Put('following/:id')
  @HttpCode(204)
  follow(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.social.follow(req.user.id, id, true);
  }
  @Delete('following/:id')
  @HttpCode(204)
  unfollow(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.social.follow(req.user.id, id, false);
  }
  @Post('people/:id/entries/:entryId/plan')
  plan(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Body() body: unknown,
  ) {
    return this.social.addPlan(req.user.id, id, entryId, body);
  }
  @Post('people/:id/entries/:entryId/known')
  known(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Body() body: unknown,
  ) {
    return this.social.addKnown(req.user.id, id, entryId, body);
  }
  @Get('recommendations')
  recommendations(@Req() req: AuthRequest) {
    return this.social.recommendations(req.user.id);
  }
  @Post('recommendations')
  recommend(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.social.recommend(req.user.id, body);
  }
  @Post('recommendations/:id/accept')
  acceptRecommendation(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.social.handleRecommendation(req.user.id, id, true, body);
  }
  @Post('recommendations/:id/known')
  knownRecommendation(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.social.knownRecommendation(req.user.id, id, body);
  }
  @Delete('recommendations/:id')
  @HttpCode(204)
  async dismiss(@Req() req: AuthRequest, @Param('id') id: string) {
    await this.social.handleRecommendation(req.user.id, id, false);
  }
  @Get('notifications')
  notifications(@Req() req: AuthRequest) {
    return this.social.notifications(req.user.id);
  }
  @Post('notifications/seen')
  @HttpCode(204)
  async seen(@Req() req: AuthRequest, @Body() body: unknown) {
    await this.social.markSeen(req.user.id, body);
  }
  @Get('companion-invitations')
  companionInvitations(@Req() req: AuthRequest) {
    return this.social.companionInvitations(req.user.id);
  }
  @Post('companion-invitations/:id/accept')
  acceptCompanionInvitation(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.social.handleCompanionInvitation(req.user.id, id, body);
  }
  @Delete('companion-invitations/:id')
  @HttpCode(204)
  async dismissCompanionInvitation(
    @Req() req: AuthRequest,
    @Param('id') id: string,
  ) {
    await this.social.handleCompanionInvitation(req.user.id, id);
  }
  @Get('entries/:id/reactions')
  reactions(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.social.reactions(req.user.id, id);
  }
  @Put('entries/:id/reaction')
  react(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.social.react(req.user.id, id, body);
  }
  @Delete('entries/:id/reaction')
  @HttpCode(204)
  async unreact(@Req() req: AuthRequest, @Param('id') id: string) {
    await this.social.unreact(req.user.id, id);
  }
  @Put('entries/:id/companions')
  companions(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.social.companions(req.user.id, id, body);
  }
}
