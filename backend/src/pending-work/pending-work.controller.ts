import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentTenant, CurrentUser, Permissions, SkipSubscription } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { PlatformOwnerGuard } from '../common/guards/platform-owner.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { PendingWorkService } from './pending-work.service';

@ApiTags('pending-work')
@ApiBearerAuth('bearer')
@Controller('pending-work')
export class PendingWorkController {
  constructor(private readonly pendingWorkService: PendingWorkService) {}

  private requireTenant(tenantId: string | null): string {
    if (!tenantId) {
      throw new BadRequestException('Tenant context is required.');
    }
    return tenantId;
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @Get('summary')
  @ApiOperation({ summary: 'Get live pending work tasks and reminder status for current tenant' })
  async getSummary(@CurrentTenant() tenantId: string | null) {
    return this.pendingWorkService.getPendingWorkSummary(this.requireTenant(tenantId));
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @Get('preferences')
  @ApiOperation({ summary: 'Get company and user notification reminder preferences' })
  async getPreferences(@CurrentTenant() tenantId: string | null, @CurrentUser() user: any) {
    return this.pendingWorkService.getPreferences(this.requireTenant(tenantId), user?.id || null);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:manage')
  @Patch('preferences/company')
  @ApiOperation({ summary: 'Update company-wide default notification reminder preferences' })
  async updateCompanyPreferences(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Body() body: any,
  ) {
    return this.pendingWorkService.updateTenantPreferences(
      this.requireTenant(tenantId),
      user?.id || null,
      body || {},
    );
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @Patch('preferences/user')
  @ApiOperation({ summary: 'Update personal notification reminder preferences' })
  async updateUserPreferences(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Body() body: any,
  ) {
    return this.pendingWorkService.updateUserPreferences(
      this.requireTenant(tenantId),
      user?.id,
      body || {},
    );
  }

  @SkipSubscription()
  @UseGuards(AuthGuard, PlatformOwnerGuard)
  @Post('run')
  @ApiOperation({ summary: 'Manually trigger pending work reminder sweep (Platform Owner only)' })
  async runSweep() {
    return this.pendingWorkService.processDueReminders(25);
  }
}
