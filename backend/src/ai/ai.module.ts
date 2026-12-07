import { Module, forwardRef } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { AgreementsModule } from '../agreements/agreements.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiTrainerService } from './ai-trainer.service';
import { ScanAgreementService } from './scan-agreement.service';
import { WhatsAppService } from './whatsapp.service';
import { AgreementReviewService } from './agreement-review.service';
import { AiMemoryService } from './ai-memory.service';

@Module({
  imports: [
    DatabaseModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AgreementsModule),
    forwardRef(() => SubscriptionsModule),
  ],
  controllers: [AiController],
  providers: [
    AiService,
    AiTrainerService,
    ScanAgreementService,
    WhatsAppService,
    AgreementReviewService,
    AiMemoryService,
  ],
  exports: [
    AiService,
    AiTrainerService,
    ScanAgreementService,
    WhatsAppService,
    AgreementReviewService,
    AiMemoryService,
  ],
})
export class AiModule {}
