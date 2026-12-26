import { LegalController } from './legal/legal.controller.js';
import { AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { AdminGuard } from './admin/admin.guard.js';
import { SocialController } from './social/social.controller.js';
import { SocialService } from './social/social.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { AuthGuard } from './auth/auth.guard.js';
import { Module } from '@nestjs/common';
import { CatalogController } from './catalog/catalog.controller.js';
import { CatalogService } from './catalog/catalog.service.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { FeedbackController } from './feedback/feedback.controller.js';
import { FeedbackService } from './feedback/feedback.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AccountController } from './account/account.controller.js';
import { AccountService } from './account/account.service.js';
import { MailerService } from './auth/mailer.service.js';
import { PasswordResetService } from './auth/password-reset.service.js';
import { LookupController } from './lookup/lookup.controller.js';
import { LookupService } from './lookup/lookup.service.js';
import { PushController } from './push/push.controller.js';
import { PushService } from './push/push.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [LegalController, AdminController, AppController, CatalogController, AuthController, AccountController, SocialController, FeedbackController, LookupController, PushController],
  providers: [AdminService, AdminGuard, AppService, CatalogService, AuthService, AuthGuard, AccountService, MailerService, PasswordResetService, SocialService, FeedbackService, PushService, { provide: LookupService, useFactory: () => new LookupService() }],
})
export class AppModule {}
