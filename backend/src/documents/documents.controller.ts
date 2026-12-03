import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import {
  CurrentTenant,
  CurrentUser,
  Permissions,
  Public,
  SkipSubscription,
} from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { GenerateAgreementPdfDto, UploadDocumentDto } from './dto/documents.dto';
import { DocumentsService } from './documents.service';
import { AgreementShareService } from './agreement-share.service';

@Controller('documents')
@UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly shareService: AgreementShareService,
  ) {}

  private requireTenantId(tenantId: string | null): string {
    if (!tenantId) {
      throw new ForbiddenException('Tenant workspace context is required.');
    }
    return tenantId;
  }

  @Post('upload')
  @Permissions('agreement:create')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async upload(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDocumentDto,
    @Req() req: Request,
  ) {
    return this.documentsService.uploadOriginalDocument(
      this.requireTenantId(tenantId),
      user,
      file,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Post('agreements/:agreementId/generate-pdf')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  async generatePdf(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @Param('agreementId') agreementId: string,
    @Body() dto: GenerateAgreementPdfDto,
    @Req() req: Request,
  ) {
    return this.documentsService.generateAgreementPdf(
      this.requireTenantId(tenantId),
      user,
      agreementId,
      dto?.title,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Post('agreements/:agreementId/finalize')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  async finalizeSignedPackage(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @Param('agreementId') agreementId: string,
    @Req() req: Request,
  ) {
    return this.documentsService.generateFinalSignedPackage(
      this.requireTenantId(tenantId),
      agreementId,
      undefined,
      user,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Get()
  @Permissions('agreement:read')
  async list(
    @CurrentTenant() tenantId: string | null,
    @Query('agreementId') agreementId?: string,
  ) {
    return this.documentsService.listDocuments(this.requireTenantId(tenantId), agreementId);
  }

  @Get('certificates')
  @Permissions('agreement:read')
  async listCertificates(
    @CurrentTenant() tenantId: string | null,
    @Query('agreementId') agreementId?: string,
  ) {
    return this.documentsService.listCertificates(this.requireTenantId(tenantId), agreementId);
  }

  @Get('audit-trail')
  @Permissions('agreement:read')
  async auditTrail(
    @CurrentTenant() tenantId: string | null,
    @Query('category') category?: string,
    @Query('search') search?: string,
    @Query('agreementId') agreementId?: string,
  ) {
    return this.documentsService.getTenantAuditTrail(this.requireTenantId(tenantId), {
      category,
      search,
      agreementId,
    });
  }

  @Get(':id/verify')
  @Permissions('agreement:read')
  async verify(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string },
    @Param('id') id: string,
    @Query('versionId') versionId: string | undefined,
    @Req() req: Request,
  ) {
    return this.documentsService.verifyDocumentIntegrity(
      this.requireTenantId(tenantId),
      user,
      id,
      versionId,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Get(':id/audit-logs')
  @Permissions('agreement:read')
  async auditLogs(
    @CurrentTenant() tenantId: string | null,
    @Param('id') id: string,
  ) {
    return this.documentsService.getDocumentAccessLogs(this.requireTenantId(tenantId), id);
  }

  @Get(':id/download')
  @Permissions('agreement:read')
  async download(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string },
    @Param('id') id: string,
    @Query('versionId') versionId: string | undefined,
    @Query('mode') mode: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const result = await this.documentsService.downloadDocument(
      this.requireTenantId(tenantId),
      user,
      id,
      versionId,
      mode,
      req.ip,
      req.headers['user-agent'],
    );

    if (result.presigned_url) {
      return res.json(result);
    }

    res.setHeader('Content-Type', result.mime_type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.file_name.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Document-SHA256', result.sha256_hash);
    return res.send(result.buffer);
  }

  // --- COMPLETED AGREEMENT SHARE & EMAIL DELIVERY ---

  private resolveOrigin(req: Request): string {
    const originHeader = req.headers.origin as string | undefined;
    const hostHeader = req.headers.host as string | undefined;
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    return originHeader || (hostHeader ? `${proto}://${hostHeader}` : 'https://www.gsign.in');
  }

  @Get('agreements/:agreementId/share-links')
  @Permissions('agreement:read')
  async listShareLinks(
    @CurrentTenant() tenantId: string | null,
    @Param('agreementId') agreementId: string,
    @Req() req: Request,
  ) {
    return this.shareService.listShareLinks(
      this.requireTenantId(tenantId),
      agreementId,
      this.resolveOrigin(req),
    );
  }

  @Post('agreements/:agreementId/share-links')
  @Permissions('agreement:read')
  async createShareLink(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Param('agreementId') agreementId: string,
    @Body()
    body: {
      label?: string;
      allow_download?: boolean;
      passcode?: string;
      max_views?: number;
      expires_in_hours?: number;
    },
    @Req() req: Request,
  ) {
    return this.shareService.createShareLink(
      this.requireTenantId(tenantId),
      user,
      agreementId,
      body || {},
      this.resolveOrigin(req),
    );
  }

  @Post('share-links/:linkId/revoke')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  async revokeShareLink(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Param('linkId') linkId: string,
  ) {
    return this.shareService.revokeShareLink(this.requireTenantId(tenantId), user, linkId);
  }

  @Post('agreements/:agreementId/email-completed')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:read')
  async emailCompletedAgreement(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Param('agreementId') agreementId: string,
    @Body()
    body: {
      recipient_email: string;
      recipient_name?: string;
      message?: string;
      expires_in_hours?: number;
      allow_download?: boolean;
    },
    @Req() req: Request,
  ) {
    return this.shareService.emailCompletedAgreement(
      this.requireTenantId(tenantId),
      user,
      agreementId,
      body,
      this.resolveOrigin(req),
    );
  }

  @Public()
  @SkipSubscription()
  @Get('shared/:token')
  async getPublicSharedAgreement(
    @Param('token') token: string,
    @Query('passcode') passcode?: string,
  ) {
    return this.shareService.getPublicSharedAgreement(token, passcode);
  }

  @Public()
  @SkipSubscription()
  @Get('shared/:token/download')
  async downloadPublicSharedPdf(
    @Param('token') token: string,
    @Query('passcode') passcode: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.shareService.downloadPublicSharedPdf(token, passcode);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.fileName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Document-SHA256', file.sha256Hash);
    return res.send(file.buffer);
  }
}
