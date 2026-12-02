import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentTenant, CurrentUser } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import {
  CreateWebhookEndpointDto,
  UpdateWebhookEndpointDto,
  WebhooksService,
} from './webhooks.service';

@ApiTags('webhooks')
@ApiBearerAuth('bearer')
@UseGuards(AuthGuard, SubscriptionGuard)
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  private requireTenant(tenantId: string | null): string {
    if (!tenantId) {
      throw new BadRequestException('Workspace tenant context is required for webhook operations.');
    }
    return tenantId;
  }

  @Get('events')
  @ApiOperation({ summary: 'List supported webhook event types and signature verification guide' })
  getEventsAndDocs() {
    return this.webhooksService.getEventCatalogAndDocs();
  }

  @Get('endpoints')
  @ApiOperation({ summary: 'List outbound webhook endpoints for the current tenant' })
  async listEndpoints(@CurrentTenant() tenantId: string | null) {
    return this.webhooksService.listEndpoints(this.requireTenant(tenantId));
  }

  @Post('endpoints')
  @ApiOperation({ summary: 'Register a new outbound webhook endpoint' })
  async createEndpoint(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Body() dto: CreateWebhookEndpointDto,
  ) {
    return this.webhooksService.createEndpoint(
      this.requireTenant(tenantId),
      user?.id || null,
      dto,
    );
  }

  @Patch('endpoints/:id')
  @ApiOperation({ summary: 'Update webhook endpoint URL, events, or enabled status' })
  async updateEndpoint(
    @CurrentTenant() tenantId: string | null,
    @Param('id') id: string,
    @Body() dto: UpdateWebhookEndpointDto,
  ) {
    return this.webhooksService.updateEndpoint(this.requireTenant(tenantId), id, dto);
  }

  @Delete('endpoints/:id')
  @ApiOperation({ summary: 'Delete a webhook endpoint' })
  async deleteEndpoint(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.webhooksService.deleteEndpoint(this.requireTenant(tenantId), id);
  }

  @Post('endpoints/:id/rotate-secret')
  @ApiOperation({ summary: 'Rotate webhook signing secret and return new secret once' })
  async rotateSecret(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.webhooksService.rotateSecret(this.requireTenant(tenantId), id);
  }

  @Post('endpoints/:id/test')
  @ApiOperation({ summary: 'Send a signed test webhook to the endpoint' })
  async sendTest(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.webhooksService.sendTestWebhook(this.requireTenant(tenantId), id);
  }

  @Get('deliveries')
  @ApiOperation({ summary: 'List webhook delivery history for the current tenant' })
  async listDeliveries(
    @CurrentTenant() tenantId: string | null,
    @Query('endpoint_id') endpointId?: string,
    @Query('status') status?: string,
    @Query('event_type') eventType?: string,
    @Query('limit') limit?: string,
  ) {
    return this.webhooksService.listDeliveries(this.requireTenant(tenantId), {
      endpoint_id: endpointId,
      status,
      event_type: eventType,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('deliveries/:id')
  @ApiOperation({ summary: 'Inspect an individual webhook delivery attempt and response' })
  async getDelivery(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.webhooksService.getDelivery(this.requireTenant(tenantId), id);
  }

  @Post('deliveries/:id/retry')
  @ApiOperation({ summary: 'Manually retry a failed webhook delivery' })
  async retryDelivery(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.webhooksService.retryDelivery(this.requireTenant(tenantId), id);
  }
}
