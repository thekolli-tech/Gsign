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
import {
  CreateSigningRequestDto,
  RegisterBiometricCredentialDto,
  RejectSigningDto,
  SubmitSignatureDto,
  VerifyBiometricAssertionDto,
  VerifySigningOtpDto,
} from './dto/signing.dto';
import { SigningService } from './signing.service';

@Controller('signing')
@UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
export class SigningController {
  constructor(private readonly signingService: SigningService) {}

  private requireTenantId(tenantId: string | null): string {
    if (!tenantId) {
      throw new ForbiddenException('Tenant workspace context is required.');
    }
    return tenantId;
  }

  @Post('requests')
  @Permissions('agreement:update')
  async createRequest(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @Body() dto: CreateSigningRequestDto,
    @Req() req: Request,
  ) {
    const resolvedTenantId = this.requireTenantId(tenantId);
    const originHeader = req.headers.origin as string | undefined;
    const hostHeader = req.headers.host as string | undefined;
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const originUrl =
      originHeader || (hostHeader ? `${proto}://${hostHeader}` : 'https://gsign01.vercel.app');
    return this.signingService.createSigningRequest(
      resolvedTenantId,
      user,
      dto,
      originUrl,
      req.ip,
    );
  }

  @Get('requests/agreement/:agreementId')
  @Permissions('agreement:read')
  async listByAgreement(
    @CurrentTenant() tenantId: string | null,
    @Param('agreementId') agreementId: string,
  ) {
    return this.signingService.listRequestsForAgreement(
      this.requireTenantId(tenantId),
      agreementId,
    );
  }

  @Post('requests/:requestId/revoke')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  async revokeRequest(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @Param('requestId') requestId: string,
    @Req() req: Request,
  ) {
    return this.signingService.revokeSigningRequest(
      this.requireTenantId(tenantId),
      user,
      requestId,
      req.ip,
    );
  }

  @Post('requests/:requestId/recipients/:recipientId/resend')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  async resendRecipientInvite(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @Param('requestId') requestId: string,
    @Param('recipientId') recipientId: string,
    @Req() req: Request,
  ) {
    const originHeader = req.headers.origin as string | undefined;
    const hostHeader = req.headers.host as string | undefined;
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const originUrl =
      originHeader || (hostHeader ? `${proto}://${hostHeader}` : 'https://www.gsign.in');
    return this.signingService.resendRecipientInvite(
      this.requireTenantId(tenantId),
      user,
      requestId,
      recipientId,
      originUrl,
      req.ip,
    );
  }

  @Post('requests/agreement/:agreementId/retry-finalization')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  async retryFinalization(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @Param('agreementId') agreementId: string,
    @Req() req: Request,
  ) {
    return this.signingService.retryFinalization(
      this.requireTenantId(tenantId),
      agreementId,
      user,
      req.ip,
      req.headers['user-agent'],
    );
  }

  // =========================================================
  // PUBLIC TOKEN-GATED RECIPIENT SIGNING PORTAL ENDPOINTS
  // =========================================================

  @Public()
  @SkipSubscription()
  @Get('portal/:token')
  async getPortal(@Param('token') token: string, @Req() req: Request) {
    return this.signingService.getPortalByToken(token, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/otp/request')
  @HttpCode(HttpStatus.OK)
  async requestOtp(@Param('token') token: string, @Req() req: Request) {
    return this.signingService.requestOtp(token, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/otp/verify')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(
    @Param('token') token: string,
    @Body() dto: VerifySigningOtpDto,
    @Req() req: Request,
  ) {
    return this.signingService.verifyOtp(token, dto.otp, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Get('portal/:token/biometric/capabilities')
  async getBiometricCapabilities(@Param('token') token: string) {
    return this.signingService.getBiometricCapabilities(token);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/biometric/challenge')
  @HttpCode(HttpStatus.OK)
  async createBiometricChallenge(@Param('token') token: string, @Req() req: Request) {
    const originHeader = (req.headers.origin as string) || '';
    const hostHeader = (req.headers.host as string) || 'localhost';
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const origin = originHeader || `${proto}://${hostHeader}`;
    const rpId = hostHeader.split(':')[0] || 'localhost';
    return this.signingService.createBiometricChallenge(token, origin, rpId, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/biometric/register')
  @HttpCode(HttpStatus.OK)
  async registerBiometricCredential(
    @Param('token') token: string,
    @Body() dto: RegisterBiometricCredentialDto,
    @Req() req: Request,
  ) {
    const originHeader = (req.headers.origin as string) || '';
    const hostHeader = (req.headers.host as string) || 'localhost';
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const origin = originHeader || `${proto}://${hostHeader}`;
    const rpId = hostHeader.split(':')[0] || 'localhost';
    return this.signingService.registerBiometricCredential(
      token,
      dto,
      origin,
      rpId,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/biometric/verify')
  @HttpCode(HttpStatus.OK)
  async verifyBiometricAssertion(
    @Param('token') token: string,
    @Body() dto: VerifyBiometricAssertionDto,
    @Req() req: Request,
  ) {
    const originHeader = (req.headers.origin as string) || '';
    const hostHeader = (req.headers.host as string) || 'localhost';
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const origin = originHeader || `${proto}://${hostHeader}`;
    const rpId = hostHeader.split(':')[0] || 'localhost';
    return this.signingService.verifyBiometricAssertion(
      token,
      dto,
      origin,
      rpId,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/signature-image')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  async uploadPortalSignaturePng(
    @Param('token') token: string,
    @UploadedFile() file: any,
    @Req() req: Request,
  ) {
    return this.signingService.uploadPortalSignaturePng(token, file, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Get('portal/:token/signature-image')
  async getPortalSignaturePng(
    @Param('token') token: string,
    @Query('key') key: string,
    @Res() res: Response,
  ) {
    const buf = await this.signingService.getPortalSignaturePng(token, key);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(buf);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/signature-image/remove')
  @HttpCode(HttpStatus.OK)
  async removePortalSignaturePng(
    @Param('token') token: string,
    @Body() body: { key?: string },
    @Req() req: Request,
  ) {
    return this.signingService.removePortalSignaturePng(token, body?.key || '', req.ip);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/sign')
  @HttpCode(HttpStatus.OK)
  async submitSignature(
    @Param('token') token: string,
    @Body() dto: SubmitSignatureDto,
    @Req() req: Request,
  ) {
    return this.signingService.submitSignature(
      token,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/reject')
  @HttpCode(HttpStatus.OK)
  async rejectSigning(
    @Param('token') token: string,
    @Body() dto: RejectSigningDto,
    @Req() req: Request,
  ) {
    return this.signingService.rejectSigning(token, dto, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Get('portal/:token/download')
  async downloadDocument(
    @Param('token') token: string,
    @Query('kind') kind: string | undefined,
    @Query('inline') inline: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const requestedKind =
      kind === 'certificate' ? 'certificate' : kind === 'original' ? 'original' : 'signed_pdf';
    const result = await this.signingService.downloadRecipientDocument(
      token,
      requestedKind,
      req.ip,
      req.headers['user-agent'],
    );
    const dispositionType = inline === '1' || inline === 'true' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${dispositionType}; filename="${result.fileName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Document-SHA256', result.sha256Hash);
    res.setHeader('X-Document-Status', result.documentStatus);
    res.setHeader('X-Integrity-Verified', String(result.integrityVerified));
    return res.send(result.buffer);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/modification-requests')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('attachment', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async submitModificationRequest(
    @Param('token') token: string,
    @Body()
    body: {
      field_or_section: string;
      current_value?: string;
      requested_value: string;
      reason: string;
    },
    @UploadedFile() file: any,
    @Req() req: Request,
  ) {
    return this.signingService.submitModificationRequest(token, body, file, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Get('portal/:token/modification-requests/:requestId/attachment')
  async downloadModificationAttachment(
    @Param('token') token: string,
    @Param('requestId') requestId: string,
    @Res() res: Response,
  ) {
    const file = await this.signingService.downloadModificationAttachment(token, requestId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`);
    return res.send(file.buffer);
  }

  @Public()
  @SkipSubscription()
  @Post('portal/:token/review-version')
  @HttpCode(HttpStatus.OK)
  async reviewUpdatedVersion(
    @Param('token') token: string,
    @Body() body: { reviewed_version: number },
    @Req() req: Request,
  ) {
    return this.signingService.reviewUpdatedVersion(token, Number(body.reviewed_version), req.ip);
  }
}
