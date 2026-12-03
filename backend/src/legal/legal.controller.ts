import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  legalDocuments,
  registrationDocuments,
  validateLegalAcceptance,
} from './documents.js';
import { Param } from '@nestjs/common';

@Controller('api/legal')
export class LegalController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() documents() {
    return {
      documents: legalDocuments.map(
        ({ text: _text, sections: _sections, ...metadata }) => metadata,
      ),
    };
  }
  @Get('acceptance')
  @UseGuards(AuthGuard)
  async acceptance(@Req() request: AuthRequest) {
    const records = await this.prisma.legalAcceptance.findMany({
      where: { userId: request.user.id },
      select: {
        documentKey: true,
        documentHash: true,
        documentVersion: true,
        acceptedAt: true,
      },
    });
    const accepted = registrationDocuments().every((document) =>
      records.some(
        (record) =>
          record.documentKey === document.key &&
          record.documentHash === document.hash,
      ),
    );
    return { accepted, records };
  }
  @Post('acceptance')
  @UseGuards(AuthGuard)
  async accept(@Req() request: AuthRequest, @Body() body: unknown) {
    const records = validateLegalAcceptance(body);
    await this.prisma.legalAcceptance.createMany({
      data: records.map((record) => ({
        ...record,
        userId: request.user.id,
        source: 'existing-account',
      })),
      skipDuplicates: true,
    });
    return { accepted: true };
  }
  @Get(':key') document(@Param('key') key: string) {
    const document = legalDocuments.find((item) => item.key === key);
    if (!document) throw new NotFoundException('Документ не найден');
    return document;
  }
}
