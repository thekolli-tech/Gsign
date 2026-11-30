import { Global, Module } from '@nestjs/common';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { EntitlementService } from './entitlement.service';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { PlatformOwnerGuard } from '../common/guards/platform-owner.guard';

@Global()
@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, EntitlementService, PlatformOwnerGuard],
  exports: [SubscriptionsService, EntitlementService],
})
export class SubscriptionsModule {}
