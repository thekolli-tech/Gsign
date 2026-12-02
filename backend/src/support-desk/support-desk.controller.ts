import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CurrentTenant } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { SupportDeskService } from './support-desk.service';
import {
  FeatureRequestStatus,
  MAX_SUPPORT_ATTACHMENT_BYTES,
  SupportActor,
  SupportTicketPriority,
  SupportTicketStatus,
  UploadedSupportFile,
} from './support-desk.types';

@ApiTags('Support Desk')
@Controller('support-desk')
@UseGuards(AuthGuard, SubscriptionGuard)
export class SupportDeskController {
  constructor(private readonly supportDeskService: SupportDeskService) {}

  private extractActor(req: Request): SupportActor {
    const user = (req as any).user || {};
    const session = (req as any).session || {};
    return {
      userId: user.id || user.userId || session.userId,
      email: user.email || session.email || '',
      fullName: user.fullName || session.fullName || user.email || '',
      role: user.role || session.role || null,
      isSuperAdmin: Boolean(user.isSuperAdmin || session.isSuperAdmin),
      isPlatformOwner: Boolean(user.isPlatformOwner || session.isPlatformOwner),
      permissions: Array.isArray(session.permissions) ? session.permissions : [],
      tenantId: user.tenantId || session.tenantId || null,
    };
  }

  @Get('dashboard')
  async getDashboard(@Req() req: Request, @CurrentTenant() tenantId: string | null) {
    return this.supportDeskService.getDashboard(this.extractActor(req), tenantId);
  }

  @Get('reports')
  async getReports(@Req() req: Request, @CurrentTenant() tenantId: string | null) {
    return this.supportDeskService.getReports(this.extractActor(req), tenantId);
  }

  @Get('staff')
  async listAssignableStaff(@Req() req: Request, @CurrentTenant() tenantId: string | null) {
    return this.supportDeskService.listAssignableStaff(this.extractActor(req), tenantId);
  }

  @Get('tickets/my')
  async listMyTickets(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.supportDeskService.listMyTickets(this.extractActor(req), tenantId, {
      search,
      status,
    });
  }

  @Get('tickets')
  async listAllTickets(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('category') category?: string,
    @Query('assigned_to') assigned_to?: string,
    @Query('overdue') overdue?: string,
  ) {
    return this.supportDeskService.listAllTickets(this.extractActor(req), tenantId, {
      search,
      status,
      priority,
      category,
      assigned_to,
      overdue,
    });
  }

  @Post('tickets')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FilesInterceptor('attachments', 5, {
      limits: { fileSize: MAX_SUPPORT_ATTACHMENT_BYTES },
    }),
  )
  async createTicket(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Body() body: { subject: string; description: string; category?: string; priority?: string },
    @UploadedFiles() files?: UploadedSupportFile[],
  ) {
    return this.supportDeskService.createTicket(
      this.extractActor(req),
      tenantId,
      body,
      files || [],
    );
  }

  @Get('tickets/:id')
  async getTicketDetail(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Param('id') ticketId: string,
  ) {
    return this.supportDeskService.getTicketDetail(this.extractActor(req), tenantId, ticketId);
  }

  @Patch('tickets/:id')
  async updateTicket(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Param('id') ticketId: string,
    @Body()
    body: {
      status?: SupportTicketStatus;
      priority?: SupportTicketPriority;
      assigned_to_user_id?: string | null;
    },
  ) {
    return this.supportDeskService.updateTicket(this.extractActor(req), tenantId, ticketId, body);
  }

  @Post('tickets/:id/messages')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FilesInterceptor('attachments', 5, {
      limits: { fileSize: MAX_SUPPORT_ATTACHMENT_BYTES },
    }),
  )
  async addMessage(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Param('id') ticketId: string,
    @Body() body: { body: string; is_internal_note?: string | boolean },
    @UploadedFiles() files?: UploadedSupportFile[],
  ) {
    const isInternal =
      body.is_internal_note === true || body.is_internal_note === 'true';
    return this.supportDeskService.addMessage(
      this.extractActor(req),
      tenantId,
      ticketId,
      { body: body.body, is_internal_note: isInternal },
      files || [],
    );
  }

  @Get('tickets/:id/attachments/:attachmentId/download')
  async downloadAttachment(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Param('id') ticketId: string,
    @Param('attachmentId') attachmentId: string,
    @Res() res: Response,
  ) {
    const file = await this.supportDeskService.downloadAttachment(
      this.extractActor(req),
      tenantId,
      ticketId,
      attachmentId,
    );
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.fileName.replace(/"/g, '')}"`,
    );
    res.send(file.buffer);
  }

  @Get('kb')
  async listKbArticles(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Query('search') search?: string,
    @Query('category') category?: string,
  ) {
    return this.supportDeskService.listKbArticles(this.extractActor(req), tenantId, {
      search,
      category,
    });
  }

  @Post('kb')
  @HttpCode(HttpStatus.CREATED)
  async createKbArticle(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Body()
    body: {
      title: string;
      category: string;
      summary?: string;
      content: string;
      is_published?: boolean;
    },
  ) {
    return this.supportDeskService.createKbArticle(this.extractActor(req), tenantId, body);
  }

  @Get('feature-requests')
  async listFeatureRequests(@Req() req: Request, @CurrentTenant() tenantId: string | null) {
    return this.supportDeskService.listFeatureRequests(this.extractActor(req), tenantId);
  }

  @Post('feature-requests')
  @HttpCode(HttpStatus.CREATED)
  async createFeatureRequest(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Body() body: { title: string; description: string; category?: string },
  ) {
    return this.supportDeskService.createFeatureRequest(this.extractActor(req), tenantId, body);
  }

  @Patch('feature-requests/:id')
  async reviewFeatureRequest(
    @Req() req: Request,
    @CurrentTenant() tenantId: string | null,
    @Param('id') requestId: string,
    @Body() body: { status: FeatureRequestStatus; admin_notes?: string },
  ) {
    return this.supportDeskService.reviewFeatureRequest(
      this.extractActor(req),
      tenantId,
      requestId,
      body,
    );
  }
}
