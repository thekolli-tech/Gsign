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
  UseInterceptors,
  UploadedFile,
  Req,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { CurrentTenant, CurrentUser, Permissions, Public } from '../common/decorators/auth.decorators';
import { AiService, ChatMessagePayload } from './ai.service';
import { validateAndProcessAiAttachment } from './ai-attachments';
import { AiTrainerService, CreateKnowledgeDto } from './ai-trainer.service';
import { ScanAgreementService, ScanDocumentDto } from './scan-agreement.service';
import { WhatsAppService, UpdateWhatsAppConfigDto } from './whatsapp.service';
import { AgreementReviewService, AgreementReviewInput } from './agreement-review.service';
import { AiMemoryService } from './ai-memory.service';

@ApiTags('AI Ecosystem')
@Controller('ai')
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly aiTrainerService: AiTrainerService,
    private readonly scanAgreementService: ScanAgreementService,
    private readonly whatsappService: WhatsAppService,
    private readonly agreementReviewService: AgreementReviewService,
    private readonly aiMemoryService: AiMemoryService,
  ) {}

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Post('attachments')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Validate and prepare a file or image attachment for GSIGN AI Assistant' })
  async uploadAttachment(@UploadedFile() file: any) {
    return validateAndProcessAiAttachment(file);
  }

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
  @Post('chat/stream')
  @ApiOperation({ summary: 'Stream response from GSIGN AI Assistant via SSE' })
  async chatStream(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() payload: ChatMessagePayload,
    @Req() req: any,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    req?.on?.('close', () => {
      closed = true;
    });

    const sendEvent = (event: string, data: any) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const finalRes = await this.aiService.streamChatMessage(tenantId, user, payload, {
        onConversation: (conversationId) => sendEvent('meta', { conversationId }),
        onToolStatus: (tool, status) => sendEvent('tool', { tool, status }),
        onDelta: (delta) => sendEvent('delta', { delta }),
      });
      sendEvent('done', finalRes);
    } catch (err: any) {
      sendEvent('error', { message: err?.message || 'AI streaming failed.' });
    } finally {
      if (!res.writableEnded) res.end();
    }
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
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.aiService.getConversationMessages(tenantId, id, user?.id);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Delete('conversations/:id')
  @ApiOperation({ summary: 'Delete an AI conversation' })
  async deleteConversation(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.aiService.deleteConversation(tenantId, id, user?.id);
  }

  // 1b. Persistent User Memory (tenant + user isolated)
  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Get('memory')
  @ApiOperation({ summary: 'List current user persistent AI memories' })
  async listMemories(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
  ) {
    return this.aiMemoryService.listMemories(tenantId, user.id);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Post('memory')
  @ApiOperation({ summary: 'Save a persistent AI memory for current user' })
  async saveMemory(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: { category?: string; memoryKey?: string; content: string },
  ) {
    return this.aiMemoryService.saveMemory(tenantId, user.id, {
      ...body,
      source: 'user',
    });
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Patch('memory/:id')
  @ApiOperation({ summary: 'Update a persistent AI memory for current user' })
  async updateMemory(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { category?: string; content?: string },
  ) {
    return this.aiMemoryService.updateMemory(tenantId, user.id, id, body);
  }

  @UseGuards(AuthGuard, SubscriptionGuard)
  @ApiBearerAuth()
  @Delete('memory/:id')
  @ApiOperation({ summary: 'Delete a persistent AI memory for current user' })
  async deleteMemory(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.aiMemoryService.deleteMemory(tenantId, user.id, id);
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

  // 5. AI Agreement Understanding & Risk Review
  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:read')
  @ApiBearerAuth()
  @Post('agreement-review')
  @ApiOperation({ summary: 'Run AI understanding & risk review on an agreement or text' })
  async reviewAgreement(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: AgreementReviewInput,
  ) {
    return this.agreementReviewService.reviewAgreement(tenantId, user, body);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:read')
  @ApiBearerAuth()
  @Post('agreement-review/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: 'Upload an agreement file and run AI understanding & risk review' })
  async reviewUploadedAgreement(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @UploadedFile() file: any,
    @Body() body: AgreementReviewInput,
  ) {
    return this.agreementReviewService.reviewAgreement(tenantId, user, body, file);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:read')
  @ApiBearerAuth()
  @Get('agreement-reviews')
  @ApiOperation({ summary: 'List AI agreement risk reviews for the current tenant' })
  async listAgreementReviews(
    @CurrentTenant() tenantId: string,
    @Query('agreementId') agreementId?: string,
  ) {
    return this.agreementReviewService.listReviews(tenantId, agreementId);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('agreement:read')
  @ApiBearerAuth()
  @Get('agreement-reviews/:id')
  @ApiOperation({ summary: 'Get a specific AI agreement risk review' })
  async getAgreementReview(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.agreementReviewService.getReview(tenantId, id);
  }
}
