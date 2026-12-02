import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import {
  CurrentTenant,
  CurrentUser,
  Permissions,
  Public,
  SkipSubscription,
} from '../common/decorators/auth.decorators';
import { OnboardingService } from './onboarding.service';

@ApiTags('Employee Onboarding')
@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  // --- PUBLIC EMPLOYEE ONBOARDING PORTAL (NO LOGIN / SUBSCRIPTION) ---

  @Public()
  @SkipSubscription()
  @Get('portal/:token')
  async getPortal(@Param('token') token: string) {
    return this.onboardingService.getPortalByToken(token);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/documents')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async portalUpload(
    @Param('token') token: string,
    @UploadedFile() file: any,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.onboardingService.portalUploadDocument(token, file, body, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/tasks/:taskId/complete')
  async portalCompleteTask(
    @Param('token') token: string,
    @Param('taskId') taskId: string,
    @Req() req: any,
  ) {
    return this.onboardingService.portalCompleteTask(token, taskId, req.ip);
  }

  // --- AUTHENTICATED HR / ADMIN ENDPOINTS ---

  @ApiBearerAuth()
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:read')
  @Get()
  async listOnboardings(
    @CurrentTenant() tenantId: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.onboardingService.listOnboardings(tenantId, { status, search });
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:manage')
  @Post()
  async createOnboarding(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: any,
    @Req() req: any,
  ) {
    const origin = (req.headers.origin as string) || `${req.protocol}://${req.get('host')}`;
    return this.onboardingService.createOnboarding(tenantId, user, body, origin, req.ip);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:read')
  @Get(':id')
  async getOnboarding(@CurrentTenant() tenantId: string, @Param('id') id: string) {
    return this.onboardingService.getOnboarding(tenantId, id);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:manage')
  @Patch(':id')
  async updateOnboarding(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.onboardingService.updateOnboarding(tenantId, user, id, body, req.ip);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:manage')
  @Patch(':id/tasks/:taskId')
  async updateTask(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Param('taskId') taskId: string,
    @Body() body: { status: 'pending' | 'submitted' | 'completed' | 'skipped' },
    @Req() req: any,
  ) {
    return this.onboardingService.completeTask(tenantId, user, id, taskId, body.status, req.ip);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:manage')
  @Post(':id/revoke-token')
  async revokeToken(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.onboardingService.revokePortalToken(tenantId, user, id, req.ip);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:manage')
  @Post(':id/regenerate-token')
  async regenerateToken(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const origin = (req.headers.origin as string) || `${req.protocol}://${req.get('host')}`;
    return this.onboardingService.regeneratePortalToken(tenantId, user, id, origin);
  }
}
