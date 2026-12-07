import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CreditsModule } from '../credits/credits.module';
import { DocumentsModule } from '../documents/documents.module';
import { TenantsModule } from '../tenants/tenants.module';
import { AgreementsController } from './agreements.controller';
import { AgreementsService } from './agreements.service';
import { ModificationRequestsService } from './modification-requests.service';
import { DraftReviewService } from './draft-review.service';
import { DynamicBuilderService } from './dynamic-builder.service';

@Module({
  imports: [AuthModule, CreditsModule, DocumentsModule, TenantsModule],
  controllers: [AgreementsController],
  providers: [AgreementsService, ModificationRequestsService, DraftReviewService, DynamicBuilderService],
  exports: [AgreementsService, ModificationRequestsService, DraftReviewService, DynamicBuilderService],
})
export class AgreementsModule {}
