import { AuthGuard, type AuthRequest } from '../auth/auth.guard.js';
import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { CatalogService } from './catalog.service.js';
import { validateEntry, type Entry } from './entry.js';

@Controller('api/entries')
@UseGuards(AuthGuard)
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  findAll(@Req() request: AuthRequest, @Query() query: Record<string, unknown>) {
    return this.catalogService.list(request.user.id, query);
  }

  @Get('random/options')
  randomPlanOptions(@Req() request: AuthRequest) { return this.catalogService.randomPlanOptions(request.user.id); }

  @Get('random')
  randomPlan(@Req() request: AuthRequest, @Query() query: Record<string, unknown>) {
    return this.catalogService.randomPlan(request.user.id, query);
  }

  @Get('metadata')
  metadata(@Req() request: AuthRequest, @Query() query: Record<string, unknown>) { return this.catalogService.metadata(request.user.id, query); }

  @Get(':id')
  findOne(@Req() request: AuthRequest, @Param('id') id: string) { return this.catalogService.findOne(request.user.id, id); }

  @Post()
  create(@Req() request: AuthRequest, @Body() body: unknown): Promise<Entry> {
    if (!validateEntry(body)) throw new BadRequestException('Некорректные данные записи');
    return this.catalogService.create(body, request.user.id);
  }

  @Post('import')
  import(@Req() request: AuthRequest, @Body() body: unknown): Promise<Entry[]> {
    if (!Array.isArray(body) || !body.every(validateEntry)) {
      throw new BadRequestException('Некорректные данные каталога');
    }
    return this.catalogService.import(body, request.user.id);
  }

  @Put(':id')
  update(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown): Promise<Entry> {
    if (!validateEntry(body)) throw new BadRequestException('Некорректные данные записи');
    return this.catalogService.update(id, body, request.user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Req() request: AuthRequest, @Param('id') id: string): Promise<void> {
    return this.catalogService.remove(id, request.user.id);
  }
}
