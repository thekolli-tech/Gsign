import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Headers,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { CurrentTenant, CurrentUser, Permissions, Public } from '../common/decorators/auth.decorators';
import { AiService, ChatMessagePayload } from './ai.service';
import { AiTrainerService, CreateKnowledgeDto } from './ai-trainer.service';
import { ScanAgreementService, ScanDocumentDto } from './scan-agreement.service';
import { WhatsAppService, UpdateWhatsAppConfigDto } from './whatsapp.service';

@ApiTags('AI Ecosystem')
@Controller('ai')
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly aiTrainerService: AiTrainerService,
    private readonly scanAgreementService: ScanAgreementService,
    private readonly whatsappService: WhatsAppService,
  ) {}

  // 1. AI Assistant Chat
  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Post('chat')
  @ApiOperation({ summary: 'Send message to GSIGN AI Assistant' })
  async chat(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() payload: ChatMessagePayload,
  ) {
    return this.aiService.processChatMessage(tenantId, user, payload);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Get('conversations')
  @ApiOperation({ summary: 'List user AI conversations' })
  async listConversations(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
  ) {
    return this.aiService.listConversations(tenantId, user);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Get('conversations/:id')
  @ApiOperation({ summary: 'Get messages for an AI conversation' })
  async getConversationMessages(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.aiService.getConversationMessages(tenantId, id);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Delete('conversations/:id')
  @ApiOperation({ summary: 'Delete an AI conversation' })
  async deleteConversation(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.aiService.deleteConversation(tenantId, id);
  }

  // 2. AI Trainer (Private Knowledge Base)
  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Get('knowledge')
  @ApiOperation({ summary: 'List tenant approved knowledge base entries' })
  async listKnowledge(
    @CurrentTenant() tenantId: string,
    @Query('category') category?: string,
  ) {
    return this.aiTrainerService.listKnowledge(tenantId, category);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Post('knowledge')
  @ApiOperation({ summary: 'Add approved company policy, template, or clause to AI knowledge base' })
  async addKnowledge(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateKnowledgeDto,
  ) {
    return this.aiTrainerService.addKnowledge(tenantId, dto);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Patch('knowledge/:id/toggle')
  @ApiOperation({ summary: 'Toggle active status of knowledge base entry' })
  async toggleKnowledge(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Body('is_active') isActive: boolean,
  ) {
    return this.aiTrainerService.toggleKnowledgeActive(tenantId, id, isActive);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Delete('knowledge/:id')
  @ApiOperation({ summary: 'Delete knowledge base entry' })
  async deleteKnowledge(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.aiTrainerService.deleteKnowledge(tenantId, id);
  }

  // 3. Scan-to-Agreement
  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Post('scan')
  @ApiOperation({ summary: 'Process scanned document or text and extract structured agreement fields' })
  async scanDocument(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() dto: ScanDocumentDto,
  ) {
    return this.scanAgreementService.processScannedDocument(tenantId, user, dto);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Get('scan')
  @ApiOperation({ summary: 'List previously scanned documents' })
  async listScannedDocs(@CurrentTenant() tenantId: string) {
    return this.scanAgreementService.listScannedDocuments(tenantId);
  }

  // 4. WhatsApp Business Integration
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:read')
  @ApiBearerAuth()
  @Get('whatsapp/config')
  @ApiOperation({ summary: 'Get WhatsApp Business service configuration' })
  async getWhatsAppConfig(@CurrentTenant() tenantId: string) {
    return this.whatsappService.getConfig(tenantId);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('tenant:manage')
  @ApiBearerAuth()
  @Post('whatsapp/config')
  @ApiOperation({ summary: 'Update WhatsApp Business service configuration' })
  async updateWhatsAppConfig(
    @CurrentTenant() tenantId: string,
    @Body() dto: UpdateWhatsAppConfigDto,
  ) {
    return this.whatsappService.updateConfig(tenantId, dto);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('tenant:manage')
  @ApiBearerAuth()
  @Post('whatsapp/test')
  @ApiOperation({ summary: 'Dispatch test WhatsApp notification with secure agreement link' })
  async testWhatsAppNotification(
    @CurrentTenant() tenantId: string,
    @Body('phone') phone: string,
  ) {
    return this.whatsappService.sendTestNotification(tenantId, phone);
  }

  // Public webhook verification for Meta / WhatsApp Business API
  @Public()
  @Get('whatsapp/webhook')
  async verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ) {
    return this.whatsappService.verifyWebhookChallenge(mode, token, challenge);
  }

  @Public()
  @Post('whatsapp/webhook')
  async receiveWebhook(
    @Req() req: any,
    @Headers('x-hub-signature-256') signature: string,
    @Body() body: any,
  ) {
    const rawBody = req.rawBody || JSON.stringify(body || {});
    this.whatsappService.verifyWebhookSignature(rawBody, signature);
    return this.whatsappService.processWebhookPayload(body);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Get('whatsapp/templates')
  @ApiOperation({ summary: 'List approved and pending WhatsApp message templates' })
  async listWhatsAppTemplates(@CurrentTenant() tenantId: string) {
    return this.whatsappService.listTemplates(tenantId);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('tenant:manage')
  @ApiBearerAuth()
  @Post('whatsapp/templates')
  @ApiOperation({ summary: 'Configure or update a WhatsApp message template' })
  async upsertWhatsAppTemplate(
    @CurrentTenant() tenantId: string,
    @Body() body: any,
  ) {
    return this.whatsappService.upsertTemplate(tenantId, body);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Get('whatsapp/messages')
  @ApiOperation({ summary: 'List WhatsApp message delivery history' })
  async listWhatsAppMessages(
    @CurrentTenant() tenantId: string,
    @Query('agreementId') agreementId?: string,
  ) {
    return this.whatsappService.listMessages(tenantId, agreementId);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:update')
  @ApiBearerAuth()
  @Post('whatsapp/messages/:id/retry')
  @ApiOperation({ summary: 'Retry a failed WhatsApp message' })
  async retryWhatsAppMessage(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.whatsappService.retryMessage(tenantId, id);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:update')
  @ApiBearerAuth()
  @Post('whatsapp/send')
  @ApiOperation({ summary: 'Send an agreement invitation or reminder via WhatsApp Business Cloud API' })
  async sendWhatsAppAgreementMessage(
    @CurrentTenant() tenantId: string,
    @Body()
    body: {
      templateKey: 'agreement_invitation' | 'agreement_reminder' | 'agreement_completed' | 'agreement_rejected' | 'agreement_expired';
      recipientPhone: string;
      variables: Record<string, string>;
      agreementId?: string;
      recipientId?: string;
      idempotencyKey?: string;
    },
  ) {
    return this.whatsappService.sendTemplateMessage(tenantId, body);
  }
}
