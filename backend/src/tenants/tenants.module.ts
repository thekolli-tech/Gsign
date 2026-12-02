import { Module } from '@nestjs/common';
import { TenantsController } from './tenants.controller';
import { PlatformAnalyticsService } from './platform-analytics.service';
import { SalesInquiriesService } from './sales-inquiries.service';
import { CustomDomainsService } from './custom-domains.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [TenantsController],
  providers: [PlatformAnalyticsService, SalesInquiriesService, CustomDomainsService],
  exports: [CustomDomainsService],
})
export class TenantsModule {}
