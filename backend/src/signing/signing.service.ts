import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { DocumentsService } from '../documents/documents.service';
import { StorageService } from '../documents/storage.service';
import { RedisService } from '../redis/redis.service';
import { EmailService } from '../notifications/email.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { CustomDomainsService } from '../tenants/custom-domains.service';
import { ModificationRequestsService, ModificationUploadedFile } from '../agreements/modification-requests.service';
import { extractPngDataUrlBuffer, validateSignaturePngBuffer } from './signature-png.util';
import {
  CreateSigningRequestDto,
  RegisterBiometricCredentialDto,
  RejectSigningDto,
  SubmitSignatureDto,
  VerifyBiometricAssertionDto,
} from './dto/signing.dto';
import {
  ApprovedBiometricServiceAdapter,
  DedicatedFingerprintScannerAdapter,
  InMemoryTrustedCredentialStore,
  TrustedWebAuthnCredentialStore,
  WebAuthnBiometricVerifier,
} from './biometric.provider';

interface TokenContext {
  tenantId: string;
  recipientId: string;
  signingRequestId: string;
  agreementId: string;
}

@Injectable()
export class SigningService {
  private readonly logger = new Logger(SigningService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    @Optional() private readonly documentsService?: DocumentsService,
    @Optional() private readonly emailService?: EmailService,
    @Optional() private readonly webAuthnVerifier?: WebAuthnBiometricVerifier,
    @Optional() private readonly scannerAdapter?: DedicatedFingerprintScannerAdapter,
    @Optional() private readonly approvedBiometricAdapter?: ApprovedBiometricServiceAdapter,
    @Optional() private readonly credentialStore?: InMemoryTrustedCredentialStore,
    @Optional() private readonly webhooksService?: WebhooksService,
    @Optional() private readonly customDomains?: CustomDomainsService,
    @Optional() private readonly modificationRequestsService?: ModificationRequestsService,
    @Optional() private readonly storageService?: StorageService,
  ) {}

  private async resolveSigningBaseUrl(tenantId: string, fallbackOrigin?: string): Promise<string> {
    if (this.customDomains) {
      return this.customDomains.getActiveSigningBaseUrl(tenantId, fallbackOrigin);
    }
    return (fallbackOrigin || process.env.FRONTEND_URL || 'https://www.gsign.in').replace(/\/+$/, '');
  }

  private readonly fallbackCredentialStore = new InMemoryTrustedCredentialStore();

  private getCredentialStore(): TrustedWebAuthnCredentialStore {
    return this.credentialStore ?? this.fallbackCredentialStore;
  }

  private async atomicConsumeRedisKey(key: string): Promise<string | null> {
    if (typeof (this.redis as any).getdel === 'function') {
      return (this.redis as any).getdel(key);
    }
    const val = await this.redis.get(key);
    if (val !== null) {
      await this.redis.del(key);
    }
    return val;
  }

  private getWebAuthnVerifier(): WebAuthnBiometricVerifier {
    return this.webAuthnVerifier ?? new WebAuthnBiometricVerifier();
  }

  private getScannerAdapter(): DedicatedFingerprintScannerAdapter {
    return this.scannerAdapter ?? new DedicatedFingerprintScannerAdapter();
  }

  private getApprovedBiometricAdapter(): ApprovedBiometricServiceAdapter {
    return this.approvedBiometricAdapter ?? new ApprovedBiometricServiceAdapter();
  }

  private getEmailService(): EmailService {
    return this.emailService ?? new EmailService(this.db, this.redis);
  }

  private hashValue(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  private async enforceRateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
    let count: number;
    try {
      count = await this.redis.incr(key);
      if (count === 1) {
        await this.redis.expire(key, windowSeconds);
      }
    } catch {
      throw new ServiceUnavailableException(
        'Signing security rate-limiting service is temporarily unavailable. Please try again shortly.',
      );
    }
    if (count > limit) {
      throw new HttpException(
        'Too many requests. Please wait before trying again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async resolveRecipientContextByToken(rawToken: string): Promise<TokenContext> {
    if (!rawToken || rawToken.length < 16) {
      throw new NotFoundException('Invalid or expired signing link.');
    }

    const tokenHash = this.hashValue(rawToken);
    const row = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT tenant_id, id, signing_request_id, agreement_id
         FROM signing_recipients
         WHERE token_hash = $1::varchar
         LIMIT 1`,
        [tokenHash],
      );
      return res.rows[0] || null;
    });

    if (!row) {
      throw new NotFoundException('Invalid or expired signing link.');
    }

    return {
      tenantId: row.tenant_id,
      recipientId: row.id,
      signingRequestId: row.signing_request_id,
      agreementId: row.agreement_id,
    };
  }

  private evaluatePortalStatus(
    recipient: any,
    request: any,
    agreement: any,
    allRecipients: any[],
  ): string {
    if (recipient.revoked_at || request.status === 'REVOKED' || recipient.status === 'REVOKED') {
      return 'REVOKED';
    }

    if (agreement.status === 'Cancelled') {
      return 'CANCELLED';
    }
    if (agreement.status === 'Rejected' || request.status === 'REJECTED' || recipient.status === 'REJECTED') {
      return 'REJECTED';
    }
    if (
      agreement.status === 'Expired' ||
      request.status === 'EXPIRED' ||
      recipient.status === 'EXPIRED' ||
      new Date(recipient.token_expires_at).getTime() < Date.now() ||
      new Date(request.expires_at).getTime() < Date.now()
    ) {
      return 'EXPIRED';
    }

    if (recipient.status === 'SIGNED') {
      return 'ALREADY_SIGNED';
    }

    const role = String(recipient.recipient_role || 'SIGNER').toUpperCase();
    if (role === 'VIEWER' || role === 'CC') {
      return 'VIEW_ONLY';
    }

    if (request.sequential) {
      const blockedByPredecessor = allRecipients.some(
        (r) =>
          r.is_required &&
          !['VIEWER', 'CC'].includes(String(r.recipient_role || 'SIGNER').toUpperCase()) &&
          r.signing_order < recipient.signing_order &&
          r.status !== 'SIGNED',
      );
      if (blockedByPredecessor) {
        return 'WAITING_PREDECESSOR';
      }
    }

    if (!recipient.otp_verified_at) {
      return 'OTP_REQUIRED';
    }

    return 'READY_TO_SIGN';
  }

  async createSigningRequest(
    tenantId: string,
    user: { id: string; email?: string; role?: string },
    dto: CreateSigningRequestDto,
    originUrl: string,
    ip?: string,
  ) {
    const expiresHours = dto.expires_in_hours ?? 168;
    const sequential = dto.sequential ?? true;

    const result = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const agreementRes = await client.query(
        `SELECT id, agreement_number, template_type, department, status, document_hash, content
         FROM agreements
         WHERE id = $1::uuid
         FOR UPDATE`,
        [dto.agreement_id],
      );
      const agreement = agreementRes.rows[0];
      if (!agreement) {
        throw new NotFoundException('Agreement not found.');
      }

      if (['Completed', 'Cancelled', 'Rejected', 'Expired'].includes(agreement.status)) {
        throw new BadRequestException(
          `Cannot create signing request for an agreement in ${agreement.status} state.`,
        );
      }

      // Revoke prior active signing requests for this agreement so stale tokens cannot be reused
      await client.query(
        `UPDATE signing_requests
         SET status = 'REVOKED', revoked_at = NOW(), updated_at = NOW()
         WHERE agreement_id = $1::uuid AND status = 'ACTIVE'`,
        [agreement.id],
      );
      const seenEmails = new Set<string>();
      const normalizedRecipients = dto.recipients
        .map((input, i) => {
          const recipientRole = String(input.recipient_role || 'SIGNER').toUpperCase() as
            | 'SIGNER'
            | 'APPROVER'
            | 'VIEWER'
            | 'CC';
          const isPassiveRole = recipientRole === 'VIEWER' || recipientRole === 'CC';
          const normalizedEmail = String(input.email || '').trim().toLowerCase();
          return {
            ...input,
            email: normalizedEmail,
            recipient_role: recipientRole,
            is_required: isPassiveRole ? false : (input.is_required ?? true),
            signing_order: input.signing_order ?? i + 1,
            sign_method: input.sign_method || 'basic_drawn',
          };
        })
        .filter((r) => {
          if (!r.email || seenEmails.has(r.email)) return false;
          seenEmails.add(r.email);
          return true;
        });

      const hasActionableSigner = normalizedRecipients.some(
        (r) => r.recipient_role === 'SIGNER' || r.recipient_role === 'APPROVER',
      );
      if (!hasActionableSigner) {
        throw new BadRequestException(
          'At least one Signer or Approver recipient is required.',
        );
      }

      const actionableOrders = normalizedRecipients
        .filter((r) => r.recipient_role === 'SIGNER' || r.recipient_role === 'APPROVER')
        .map((r) => r.signing_order);
      const firstActiveOrder = Math.min(...actionableOrders);

      await client.query(
        `UPDATE signing_recipients
         SET status = 'REVOKED', revoked_at = NOW(), updated_at = NOW()
         WHERE agreement_id = $1::uuid AND status IN ('PENDING', 'VIEWED', 'OTP_VERIFIED')`,
        [agreement.id],
      );

      const expiresAt = new Date(Date.now() + expiresHours * 3600 * 1000);
      const reqRes = await client.query(
        `INSERT INTO signing_requests (tenant_id, agreement_id, created_by, sequential, status, expires_at)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::boolean, 'ACTIVE', $5::timestamptz)
         RETURNING *`,
        [tenantId, agreement.id, user.id, sequential, expiresAt],
      );
      const signingRequest = reqRes.rows[0];

      const cleanBase = await this.resolveSigningBaseUrl(tenantId, originUrl);
      const recipientsWithTokens: Array<{
        recipient: any;
        rawToken: string;
        signingUrl: string;
        shouldNotifyNow: boolean;
      }> = [];
      for (const input of normalizedRecipients) {
        const rawToken = crypto.randomBytes(32).toString('base64url');
        const tokenHash = this.hashValue(rawToken);
        const shouldNotifyNow =
          !sequential ||
          input.recipient_role === 'VIEWER' ||
          input.recipient_role === 'CC' ||
          input.signing_order === firstActiveOrder;

        const recRes = await client.query(
          `INSERT INTO signing_recipients (
             tenant_id, signing_request_id, agreement_id, name, email,
             signing_order, is_required, sign_method, recipient_role,
             token_hash, token_expires_at, invite_sent_at, status
           ) VALUES (
             $1::uuid, $2::uuid, $3::uuid, $4::varchar, $5::varchar,
             $6::integer, $7::boolean, $8::varchar, $9::varchar,
             $10::varchar, $11::timestamptz, $12::timestamptz, 'PENDING'
           )
           RETURNING id, tenant_id, signing_request_id, agreement_id, name, email,
                     signing_order, is_required, sign_method, recipient_role,
                     token_expires_at, invite_sent_at, viewed_at, status, created_at`,
          [
            tenantId,
            signingRequest.id,
            agreement.id,
            input.name.trim(),
            input.email.trim().toLowerCase(),
            input.signing_order,
            input.is_required,
            input.sign_method,
            input.recipient_role,
            tokenHash,
            expiresAt,
            shouldNotifyNow ? new Date() : null,
          ],
        );

        recipientsWithTokens.push({
          recipient: recRes.rows[0],
          rawToken,
          signingUrl: `${cleanBase}/?token=${rawToken}`,
          shouldNotifyNow,
        });
      }

      if (agreement.status === 'Draft') {
        await client.query(
          `UPDATE agreements
           SET status = 'Awaiting OTP', sent_at = COALESCE(sent_at, NOW()), updated_at = NOW()
           WHERE id = $1::uuid`,
          [agreement.id],
        );
      }

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, actor_id, title, description, event_type, ip_address, document_hash)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::varchar, $5::text, 'sent', $6::varchar, $7::varchar)`,
        [
          tenantId,
          agreement.id,
          user.id,
          'Signing Request Created',
          `Signing request created for ${dto.recipients.length} recipient(s) (${sequential ? 'sequential' : 'parallel'})`,
          ip || null,
          agreement.document_hash || null,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2::varchar, $3::varchar, 'SIGNING_REQUEST_CREATED', 'signing_request', $4::varchar, $5::uuid, $6::jsonb, $7::varchar)`,
        [
          user.id,
          user.email || 'system@gsign.in',
          user.role || 'Company Admin',
          signingRequest.id,
          tenantId,
          JSON.stringify({ agreement_id: agreement.id, recipient_count: dto.recipients.length }),
          ip || null,
        ],
      );

      let senderName: string | undefined = (user as any)?.fullName || undefined;
      let companyName: string | undefined;
      try {
        const tenantMetaRes = await client.query(
          `SELECT name FROM tenants WHERE id = $1::uuid LIMIT 1`,
          [tenantId],
        );
        companyName = tenantMetaRes?.rows?.[0]?.name || undefined;
        if (!senderName && user?.id) {
          const senderRes = await client.query(
            `SELECT full_name FROM users WHERE id = $1::uuid LIMIT 1`,
            [user.id],
          );
          senderName = senderRes?.rows?.[0]?.full_name || undefined;
        }
      } catch {
        // Non-blocking fallback for mocked DB tests
      }

      return {
        signing_request: signingRequest,
        agreement_title: `${agreement.template_type} (${agreement.department})`,
        agreement_number: agreement.agreement_number,
        sender_name: senderName || user?.email?.split('@')[0] || undefined,
        company_name: companyName,
        recipients: recipientsWithTokens.map((item) => ({
          ...item.recipient,
          signing_token: item.rawToken,
          signing_url: item.signingUrl,
          should_notify_now: item.shouldNotifyNow,
        })),
      };
    });

    const emailDelivery = [];
    for (const r of result.recipients) {
      if (r.should_notify_now) {
        try {
          const delivery = await this.getEmailService().sendNotification({
            template: 'agreement_sent',
            to: r.email,
            tenantId,
            idempotencyKey: `agreement_invite:${result.agreement_number}:${r.id}:${String(r.token_expires_at || '')}`,
            payload: {
              recipientName: r.name,
              agreementTitle: result.agreement_title,
              agreementNumber: result.agreement_number,
              signingUrl: r.signing_url,
              senderName: result.sender_name,
              companyName: result.company_name,
              recipientRole: r.recipient_role,
              expiresAtText: new Date(r.token_expires_at).toUTCString(),
            },
            safeMetadata: { agreement_number: result.agreement_number, recipient_role: r.recipient_role },
          });
          this.logger.log(
            `Signing invite processed (${result.agreement_number}, status=${delivery.deliveryStatus}, outbox=${delivery.outboxId || 'none'})`,
          );
          emailDelivery.push({
            recipient_email: r.email,
            outbox_id: delivery.outboxId,
            delivered: delivery.delivered,
            status: delivery.deliveryStatus,
            retryable: delivery.retryable,
            error_code: delivery.errorCode,
          });
        } catch (err: any) {
          emailDelivery.push({
            recipient_email: r.email,
            outbox_id: null,
            delivered: false,
            status: 'failed',
            retryable: true,
            error_code: err?.code || 'EMAIL_DISPATCH_ERROR',
          });
        }
      } else {
        emailDelivery.push({
          recipient_email: r.email,
          status: 'queued_sequential',
          delivered: false,
          retryable: false,
        });
      }

      this.webhooksService
        ?.emitEvent(
          tenantId,
          'recipient.added',
          {
            agreement_id: result.signing_request?.agreement_id,
            agreement_number: result.agreement_number,
            recipient_id: r.id,
            recipient_name: r.name,
            recipient_email: r.email,
            signing_order: r.signing_order,
          },
          `recipient.added:${result.signing_request?.id}:${r.id}`,
        )
        .catch(() => {});
    }

    this.webhooksService
      ?.emitEvent(
        tenantId,
        'agreement.sent',
        {
          agreement_id: result.signing_request?.agreement_id,
          agreement_number: result.agreement_number,
          signing_request_id: result.signing_request?.id,
          recipient_count: result.recipients.length,
        },
        `agreement.sent:${result.signing_request?.id}`,
      )
      .catch(() => {});

    return {
      ...result,
      email_delivery: emailDelivery,
    };
  }

  async listRequestsForAgreement(tenantId: string, agreementId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      let targetAgreementUuid = agreementId;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(agreementId);
      if (!isUuid) {
        const agrRes = await client.query(
          `SELECT id FROM agreements WHERE tenant_id = $1::uuid AND agreement_number = $2 LIMIT 1`,
          [tenantId, agreementId],
        );
        if (!agrRes.rows[0]) {
          return { requests: [], recipients: [] };
        }
        targetAgreementUuid = agrRes.rows[0].id;
      }

      const reqRes = await client.query(
        `SELECT * FROM signing_requests
         WHERE agreement_id = $1::uuid AND tenant_id = $2::uuid
         ORDER BY created_at DESC`,
        [targetAgreementUuid, tenantId],
      );

      const recRes = await client.query(
        `SELECT sr.id, sr.signing_request_id, sr.agreement_id, sr.name, sr.email,
                sr.signing_order, sr.is_required, sr.sign_method, sr.recipient_role,
                sr.token_expires_at, sr.revoked_at, sr.otp_verified_at, sr.viewed_at,
                sr.invite_sent_at, sr.decline_reason, sr.last_reminded_at,
                sr.status, sr.signed_at, sr.created_at,
                sig.document_hash, sig.signed_at AS signature_recorded_at,
                con.consented_at
         FROM signing_recipients sr
         LEFT JOIN signature_records sig ON sig.recipient_id = sr.id
         LEFT JOIN consent_records con ON con.recipient_id = sr.id
         WHERE sr.agreement_id = $1::uuid AND sr.tenant_id = $2::uuid
         ORDER BY sr.signing_order ASC, sr.created_at ASC`,
        [targetAgreementUuid, tenantId],
      );

      return {
        requests: reqRes.rows,
        recipients: recRes.rows,
      };
    });
  }

  async revokeSigningRequest(
    tenantId: string,
    user: { id: string; email?: string; role?: string },
    requestId: string,
    ip?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const reqRes = await client.query(
        `UPDATE signing_requests
         SET status = 'REVOKED', revoked_at = NOW(), updated_at = NOW()
         WHERE id = $1::uuid AND status = 'ACTIVE'
         RETURNING *`,
        [requestId],
      );
      const updated = reqRes.rows[0];
      if (!updated) {
        throw new NotFoundException('Active signing request not found.');
      }

      await client.query(
        `UPDATE signing_recipients
         SET status = 'REVOKED', revoked_at = NOW(), updated_at = NOW()
         WHERE signing_request_id = $1::uuid AND status IN ('PENDING', 'OTP_VERIFIED')`,
        [requestId],
      );

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, actor_id, title, description, event_type, ip_address)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'Signing Request Revoked', 'Signing request revoked by sender', 'sent', $4::varchar)`,
        [tenantId, updated.agreement_id, user.id, ip || null],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2::varchar, $3::varchar, 'SIGNING_REQUEST_REVOKED', 'signing_request', $4::varchar, $5::uuid, $6::jsonb, $7::varchar)`,
        [
          user.id,
          user.email || 'system@gsign.in',
          user.role || 'Company Admin',
          requestId,
          tenantId,
          JSON.stringify({ agreement_id: updated.agreement_id }),
          ip || null,
        ],
      );

      return updated;
    });
  }

  async resendRecipientInvite(
    tenantId: string,
    user: { id: string; email?: string; role?: string },
    requestId: string,
    recipientId: string,
    originUrl: string,
    ip?: string,
  ) {
    const res = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const recRes = await client.query(
        `SELECT sr.*, sreq.status AS request_status, sreq.sequential, sreq.expires_at AS request_expires_at,
                a.agreement_number, a.template_type, a.department, a.status AS agreement_status
         FROM signing_recipients sr
         JOIN signing_requests sreq ON sreq.id = sr.signing_request_id
         JOIN agreements a ON a.id = sr.agreement_id
         WHERE sr.id = $1::uuid
           AND sr.signing_request_id = $2::uuid
           AND sr.tenant_id = $3::uuid
         FOR UPDATE`,
        [recipientId, requestId, tenantId],
      );
      const rec = recRes.rows[0];
      if (!rec) {
        throw new NotFoundException('Signing recipient not found.');
      }
      if (
        rec.request_status !== 'ACTIVE' ||
        ['Completed', 'Cancelled', 'Rejected', 'Expired'].includes(rec.agreement_status)
      ) {
        throw new BadRequestException('Cannot resend invitation for an inactive or completed signing request.');
      }
      if (['SIGNED', 'REJECTED', 'REVOKED'].includes(rec.status)) {
        throw new BadRequestException(`Cannot resend invitation when recipient status is ${rec.status}.`);
      }

      if (rec.sequential) {
        const allRecs = await client.query(
          `SELECT id, signing_order, is_required, recipient_role, status
           FROM signing_recipients
           WHERE signing_request_id = $1::uuid`,
          [requestId],
        );
        const blocked = allRecs.rows.some(
          (r) =>
            r.is_required &&
            !['VIEWER', 'CC'].includes(String(r.recipient_role || 'SIGNER').toUpperCase()) &&
            Number(r.signing_order) < Number(rec.signing_order) &&
            r.status !== 'SIGNED',
        );
        if (blocked) {
          throw new BadRequestException(
            'Sequential signing is active and prior required recipients have not completed yet.',
          );
        }
      }

      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = this.hashValue(rawToken);
      const minExtendedExpiry = new Date(Date.now() + 72 * 3600 * 1000);
      const currentExpiry = new Date(rec.token_expires_at);
      const nextExpiry = currentExpiry > minExtendedExpiry ? currentExpiry : minExtendedExpiry;

      await client.query(
        `UPDATE signing_recipients
         SET token_hash = $2::varchar,
             token_expires_at = $3::timestamptz,
             invite_sent_at = COALESCE(invite_sent_at, NOW()),
             last_reminded_at = NOW(),
             status = CASE WHEN status = 'EXPIRED' THEN 'PENDING' ELSE status END,
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [recipientId, tokenHash, nextExpiry],
      );

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, actor_id, title, description, event_type, ip_address)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'Signing Invitation Resent', $4::text, 'sent', $5::varchar)`,
        [
          tenantId,
          rec.agreement_id,
          user.id,
          `Signing link resent to ${rec.name} (${rec.email})`,
          ip || null,
        ],
      );

      const cleanBase = await this.resolveSigningBaseUrl(tenantId, originUrl);
      return {
        recipient_id: rec.id,
        recipient_name: rec.name,
        recipient_email: rec.email,
        agreement_number: rec.agreement_number,
        agreement_title: `${rec.template_type} (${rec.department})`,
        signing_url: `${cleanBase}/?token=${rawToken}`,
        signing_token: rawToken,
        token_expires_at: nextExpiry,
      };
    });

    const delivery = await this.getEmailService().sendNotification({
      template: 'agreement_sent',
      to: res.recipient_email,
      tenantId,
      idempotencyKey: `agreement_resend:${res.agreement_number}:${res.recipient_id}:${Date.now()}`,
      payload: {
        recipientName: res.recipient_name,
        agreementTitle: res.agreement_title,
        agreementNumber: res.agreement_number,
        signingUrl: res.signing_url,
        expiresAtText: new Date(res.token_expires_at).toUTCString(),
      },
      safeMetadata: { agreement_number: res.agreement_number, resent: true },
    });

    return {
      resent: true,
      ...res,
      email_delivery: {
        delivered: delivery.delivered,
        status: delivery.deliveryStatus,
        outbox_id: delivery.outboxId,
      },
    };
  }

  async getPortalByToken(rawToken: string, ip?: string) {
    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:portal:ip:${ip || 'unknown'}`, 60, 60);
    await this.enforceRateLimit(`rate:signing:portal:tok:${tokenHash}`, 30, 60);
    const ctx = await this.resolveRecipientContextByToken(rawToken);

    const portal = await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const recRes = await client.query(
        `UPDATE signing_recipients
         SET viewed_at = COALESCE(viewed_at, NOW()),
             status = CASE WHEN status = 'PENDING' THEN 'VIEWED' ELSE status END,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id, tenant_id, signing_request_id, agreement_id, name, email,
                   signing_order, is_required, sign_method, recipient_role,
                   token_expires_at, revoked_at, otp_verified_at, viewed_at,
                   invite_sent_at, decline_reason, status, signed_at,
                   COALESCE(last_reviewed_version, 1) AS last_reviewed_version`,
        [ctx.recipientId],
      );
      const recipient = recRes.rows[0];

      const reqRes = await client.query(
        `SELECT id, sequential, status, expires_at, revoked_at, completed_at, created_at
         FROM signing_requests
         WHERE id = $1::uuid`,
        [ctx.signingRequestId],
      );
      const request = reqRes.rows[0];

      const agrRes = await client.query(
        `SELECT id, agreement_number, template_type, department, status,
                content, document_hash, period, fee_amount, expires_at, created_at,
                COALESCE(current_version, 1) AS current_version,
                offer_details
         FROM agreements
         WHERE id = $1::uuid`,
        [ctx.agreementId],
      );
      const agreement = agrRes.rows[0];
      if (!recipient || !request || !agreement) {
        throw new NotFoundException('Signing request or agreement no longer exists.');
      }

      const allRecRes = await client.query(
        `SELECT id, name, email, signing_order, is_required, recipient_role, status, viewed_at, signed_at
         FROM signing_recipients
         WHERE signing_request_id = $1::uuid
         ORDER BY signing_order ASC, created_at ASC`,
        [ctx.signingRequestId],
      );
      const allRecipients = allRecRes.rows;

      const tenantRes = await client.query(
        `SELECT id, name, slug FROM tenants WHERE id = $1::uuid`,
        [ctx.tenantId],
      );

      const portalStatus = this.evaluatePortalStatus(recipient, request, agreement, allRecipients);
      const currentVersion = Number(agreement.current_version || 1);
      const lastReviewedVersion = Number(recipient.last_reviewed_version || 1);

      return {
        portal_status: portalStatus,
        tenant: tenantRes.rows[0] || null,
        agreement: {
          ...agreement,
          current_version: currentVersion,
          title: `${agreement.template_type} Agreement`,
        },
        requires_version_review: currentVersion > lastReviewedVersion,
        signing_request: request,
        recipient,
        recipients_progress: allRecipients,
      };
    });

    const result = this.modificationRequestsService
      ? await (async () => {
          const modInfo = await this.modificationRequestsService!.listForRecipient(
            ctx.tenantId,
            ctx.agreementId,
            ctx.recipientId,
          );
          return {
            ...portal,
            modification_requests: modInfo.modification_requests,
            versions: modInfo.versions,
          };
        })()
      : {
          ...portal,
          modification_requests: [],
          versions: [],
        };

    this.webhooksService
      ?.emitEvent(
        ctx.tenantId,
        'agreement.viewed',
        {
          agreement_id: ctx.agreementId,
          agreement_number: portal.agreement.agreement_number,
          recipient_id: ctx.recipientId,
          recipient_email: portal.recipient.email,
        },
        `agreement.viewed:${ctx.signingRequestId}:${ctx.recipientId}`,
      )
      .catch(() => {});

    return result;
  }

  async requestOtp(rawToken: string, ip?: string) {
    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:otp_req:ip:${ip || 'unknown'}`, 10, 900);
    await this.enforceRateLimit(`rate:signing:otp_req:tok:${tokenHash}`, 10, 900);
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    const cooldownKey = `signing:otp:cooldown:${ctx.recipientId}`;

    let existingCooldown: string | null;
    try {
      existingCooldown = await this.redis.get(cooldownKey);
    } catch {
      throw new ServiceUnavailableException(
        'Signing OTP cooldown service is temporarily unavailable. Please try again shortly.',
      );
    }
    if (existingCooldown) {
      throw new BadRequestException('Please wait 60 seconds before requesting another OTP.');
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = this.hashValue(otp);

    const recipientInfo = await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const recRes = await client.query(
        `SELECT * FROM signing_recipients WHERE id = $1::uuid FOR UPDATE`,
        [ctx.recipientId],
      );
      const recipient = recRes.rows[0];

      const reqRes = await client.query(
        `SELECT * FROM signing_requests WHERE id = $1::uuid`,
        [ctx.signingRequestId],
      );
      const request = reqRes.rows[0];

      const agrRes = await client.query(
        `SELECT id, agreement_number, template_type, status, document_hash FROM agreements WHERE id = $1::uuid`,
        [ctx.agreementId],
      );
      const agreement = agrRes.rows[0];

      const allRecRes = await client.query(
        `SELECT id, signing_order, is_required, status FROM signing_recipients WHERE signing_request_id = $1::uuid`,
        [ctx.signingRequestId],
      );

      if (!recipient || !request || !agreement) {
        throw new NotFoundException('Signing request not found.');
      }

      const portalStatus = this.evaluatePortalStatus(
        recipient,
        request,
        agreement,
        allRecRes.rows,
      );

      if (['REVOKED', 'EXPIRED', 'REJECTED', 'CANCELLED', 'ALREADY_SIGNED', 'WAITING_PREDECESSOR'].includes(portalStatus)) {
        throw new BadRequestException(`Cannot send OTP while signing status is ${portalStatus}.`);
      }

      await client.query(
        `UPDATE signing_otp_attempts
         SET consumed_at = NOW()
         WHERE recipient_id = $1::uuid AND consumed_at IS NULL`,
        [recipient.id],
      );

      await client.query(
        `INSERT INTO signing_otp_attempts (tenant_id, recipient_id, otp_hash, attempts, max_attempts, expires_at, ip_address)
         VALUES ($1::uuid, $2::uuid, $3::varchar, 0, 5, NOW() + INTERVAL '10 minutes', $4::varchar)`,
        [ctx.tenantId, recipient.id, otpHash, ip || null],
      );

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, document_hash)
         VALUES ($1::uuid, $2::uuid, 'Signing OTP Requested', $3::text, 'otp', $4::varchar, $5::varchar)`,
        [
          ctx.tenantId,
          agreement.id,
          `Verification OTP dispatched to ${recipient.email}`,
          ip || null,
          agreement.document_hash || null,
        ],
      );

      return {
        email: recipient.email,
        name: recipient.name,
        agreementTitle: `${agreement.template_type} Agreement`,
        agreementNumber: agreement.agreement_number,
      };
    });

    try {
      await this.redis.setex(cooldownKey, 60, '1');
    } catch {
      throw new ServiceUnavailableException(
        'Signing OTP cooldown service is temporarily unavailable. Please try again shortly.',
      );
    }

    const delivery = await this.getEmailService().sendNotification({
      template: 'signing_otp',
      to: recipientInfo.email,
      tenantId: ctx.tenantId,
      payload: {
        recipientName: recipientInfo.name,
        agreementTitle: recipientInfo.agreementTitle,
        agreementNumber: recipientInfo.agreementNumber,
        otp,
      },
      safeMetadata: { agreement_number: recipientInfo.agreementNumber },
    });

    if (delivery.deliveryStatus === 'failed') {
      await this.redis.del(cooldownKey).catch(() => {});
      throw new ServiceUnavailableException(
        'Unable to deliver verification OTP email right now. Please try again.',
      );
    }

    return {
      message: delivery.delivered
        ? 'Verification OTP sent to your registered email address.'
        : 'Verification OTP generated (email delivery disabled in non-production).',
      expires_in_seconds: 600,
      email_delivery: {
        sent: delivery.delivered,
        status: delivery.deliveryStatus,
        error: delivery.errorCode,
      },
    };
  }

  async verifyOtp(rawToken: string, otp: string, ip?: string) {
    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:otp_ver:ip:${ip || 'unknown'}`, 30, 900);
    await this.enforceRateLimit(`rate:signing:otp_ver:tok:${tokenHash}`, 10, 900);
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    const providedHash = this.hashValue(otp.trim());

    const outcome = await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const recRes = await client.query(
        `SELECT * FROM signing_recipients WHERE id = $1::uuid FOR UPDATE`,
        [ctx.recipientId],
      );
      const recipient = recRes.rows[0];
      const reqRes = await client.query(
        `SELECT * FROM signing_requests WHERE id = $1::uuid`,
        [ctx.signingRequestId],
      );
      const request = reqRes.rows[0];
      const agrRes = await client.query(
        `SELECT * FROM agreements WHERE id = $1::uuid FOR UPDATE`,
        [ctx.agreementId],
      );
      const agreement = agrRes.rows[0];
      const allRecRes = await client.query(
        `SELECT id, signing_order, is_required, status FROM signing_recipients WHERE signing_request_id = $1::uuid`,
        [ctx.signingRequestId],
      );

      if (!recipient || !request || !agreement) {
        return { errorType: 'not_found' as const, message: 'Signing request not found.' };
      }

      const portalStatus = this.evaluatePortalStatus(
        recipient,
        request,
        agreement,
        allRecRes.rows,
      );
      if (['REVOKED', 'EXPIRED', 'REJECTED', 'CANCELLED', 'ALREADY_SIGNED', 'WAITING_PREDECESSOR'].includes(portalStatus)) {
        return {
          errorType: 'bad_request' as const,
          message: `Cannot verify OTP while signing status is ${portalStatus}.`,
        };
      }

      const otpRes = await client.query(
        `SELECT * FROM signing_otp_attempts
         WHERE recipient_id = $1::uuid AND consumed_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [recipient.id],
      );
      const attemptRow = otpRes.rows[0];
      if (!attemptRow) {
        return {
          errorType: 'bad_request' as const,
          message: 'No active OTP found. Please request a new code.',
        };
      }

      if (new Date(attemptRow.expires_at).getTime() < Date.now()) {
        await client.query(
          `UPDATE signing_otp_attempts SET consumed_at = NOW() WHERE id = $1::uuid`,
          [attemptRow.id],
        );
        return {
          errorType: 'bad_request' as const,
          message: 'OTP has expired. Please request a new code.',
        };
      }

      if (attemptRow.attempts >= attemptRow.max_attempts) {
        await client.query(
          `UPDATE signing_otp_attempts SET consumed_at = NOW() WHERE id = $1::uuid`,
          [attemptRow.id],
        );
        return {
          errorType: 'bad_request' as const,
          message: 'Maximum OTP attempts exceeded. Please request a new code.',
        };
      }

      const a = Buffer.from(providedHash, 'hex');
      const b = Buffer.from(attemptRow.otp_hash, 'hex');
      const matches = a.length === b.length && crypto.timingSafeEqual(a, b);

      if (!matches) {
        const nextAttempts = attemptRow.attempts + 1;
        await client.query(
          `UPDATE signing_otp_attempts
           SET attempts = $1::integer,
               consumed_at = CASE WHEN $1::integer >= max_attempts THEN NOW() ELSE NULL END
           WHERE id = $2::uuid`,
          [nextAttempts, attemptRow.id],
        );
        return {
          errorType: 'unauthorized' as const,
          message: 'Invalid OTP code.',
        };
      }

      await client.query(
        `UPDATE signing_otp_attempts SET consumed_at = NOW() WHERE id = $1::uuid`,
        [attemptRow.id],
      );

      await client.query(
        `UPDATE signing_recipients
         SET otp_verified_at = NOW(), status = 'OTP_VERIFIED', updated_at = NOW()
         WHERE id = $1::uuid`,
        [recipient.id],
      );

      if (agreement.status === 'Awaiting OTP') {
        await client.query(
          `UPDATE agreements SET status = 'Awaiting signature', updated_at = NOW() WHERE id = $1::uuid`,
          [agreement.id],
        );
      }

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, document_hash)
         VALUES ($1::uuid, $2::uuid, 'Email OTP Verified', $3::text, 'otp', $4::varchar, $5::varchar)`,
        [
          ctx.tenantId,
          agreement.id,
          `Recipient ${recipient.name} verified email OTP`,
          ip || null,
          agreement.document_hash || null,
        ],
      );

      return {
        errorType: null,
        verified: true,
        portal_status: 'READY_TO_SIGN',
      };
    });

    if (outcome.errorType === 'not_found') {
      throw new NotFoundException(outcome.message);
    }
    if (outcome.errorType === 'bad_request') {
      throw new BadRequestException(outcome.message);
    }
    if (outcome.errorType === 'unauthorized') {
      throw new UnauthorizedException(outcome.message);
    }

    return {
      verified: outcome.verified,
      portal_status: outcome.portal_status,
    };
  }

  private async getRecipientWebAuthnCredentials(subjectId: string) {
    const store = this.getCredentialStore();
    const creds: Array<{ credentialId: string; publicKeySpkiPem: string; signCount: number; revokedAt?: string | null }> = [];
    try {
      const raw = await this.redis.get(`signing:webauthn:creds:${subjectId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item?.credentialId && item?.publicKeySpkiPem) creds.push(item);
          }
        }
      }
    } catch {
      // ignore redis read errors
    }
    return { creds, store };
  }

  private async saveRecipientWebAuthnCredential(
    subjectId: string,
    record: { credentialId: string; publicKeySpkiPem: string; signCount: number },
  ) {
    const { creds, store } = await this.getRecipientWebAuthnCredentials(subjectId);
    const filtered = creds.filter((c) => c.credentialId !== record.credentialId);
    filtered.push(record);
    await this.redis
      .setex(`signing:webauthn:creds:${subjectId}`, 7 * 24 * 3600, JSON.stringify(filtered))
      .catch(() => {});
    await store.registerCredential({
      credentialId: record.credentialId,
      subjectId,
      publicKeySpkiPem: record.publicKeySpkiPem,
      signCount: record.signCount,
    });
  }

  async getBiometricCapabilities(rawToken: string) {
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    const { creds, store } = await this.getRecipientWebAuthnCredentials(ctx.recipientId);
    const hasStoreCred = await store.hasActiveCredentialsForSubject(ctx.recipientId);
    const registered = creds.length > 0 || hasStoreCred;
    return {
      device_webauthn: {
        available: true,
        registered,
        label: 'Device Biometric / Screen Lock',
        note: 'Uses mobile fingerprint / Face ID / screen lock or desktop biometric authentication (Windows Hello, Touch ID, security key) via WebAuthn.',
      },
      dedicated_scanner: this.getScannerAdapter().getStatus(),
      approved_service: this.getApprovedBiometricAdapter().getStatus(),
      aadhaar_esign: {
        available: false,
        label: 'Aadhaar eSign',
        reason: 'Unavailable until an approved ASP/UIDAI eSign provider is integrated.',
      },
      dsc: {
        available: false,
        label: 'DSC',
        reason: 'Unavailable until an approved DSC token provider is integrated.',
      },
    };
  }

  async createBiometricChallenge(
    rawToken: string,
    origin: string,
    rpId: string,
    ip?: string,
  ) {
    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:bio_chal:ip:${ip || 'unknown'}`, 20, 900);
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    const { creds, store } = await this.getRecipientWebAuthnCredentials(ctx.recipientId);
    const hasRevoked =
      creds.some((c) => Boolean(c.revokedAt)) ||
      (typeof (store as any).hasRevokedCredentialsForSubject === 'function' &&
        (await (store as any).hasRevokedCredentialsForSubject(ctx.recipientId)));
    const hasActiveStoreCred = await store.hasActiveCredentialsForSubject(ctx.recipientId);
    const activeCreds = creds.filter((c) => !c.revokedAt);
    if (hasRevoked && !hasActiveStoreCred) {
      throw new ForbiddenException(
        'Trusted biometric credential for this recipient has been revoked.',
      );
    }
    const recipientRow = await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const r = await client.query(
        `SELECT id, name, email FROM signing_recipients WHERE id = $1::uuid LIMIT 1`,
        [ctx.recipientId],
      );
      return r.rows[0] || { id: ctx.recipientId, name: 'Signatory', email: 'recipient@gsign.in' };
    });

    const verifier = this.getWebAuthnVerifier();
    const { challengeId, challenge } = verifier.generateChallenge();

    const redisKey = `signing:webauthn:challenge:${tokenHash}:${challengeId}`;
    await this.redis.setex(
      redisKey,
      300,
      JSON.stringify({
        recipientId: ctx.recipientId,
        agreementId: ctx.agreementId,
        challenge,
        origin,
        rpId,
      }),
    );

    await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address)
         VALUES ($1::uuid, $2::uuid, 'Biometric Authentication Initiated', $3::text, 'otp', $4::varchar)`,
        [
          ctx.tenantId,
          ctx.agreementId,
          'Recipient initiated Device Biometric / Screen Lock verification challenge',
          ip || null,
        ],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ('Recipient', 'BIOMETRIC_AUTH_INITIATED', 'agreement', $1::varchar, $2::uuid, $3::jsonb, $4::varchar)`,
        [
          ctx.agreementId,
          ctx.tenantId,
          JSON.stringify({ provider_category: 'device_webauthn', challenge_id: challengeId }),
          ip || null,
        ],
      );
    });

    return {
      challenge_id: challengeId,
      challenge,
      rp_id: rpId,
      timeout: 60000,
      user_verification: 'required',
      provider_category: 'device_webauthn',
      mode: activeCreds.length > 0 ? 'authenticate' : 'register',
      registered_credential_ids: activeCreds.map((c) => c.credentialId),
      user: {
        id: ctx.recipientId,
        name: recipientRow.email || 'recipient@gsign.in',
        displayName: recipientRow.name || 'Signatory',
      },
    };
  }

  async registerBiometricCredential(
    rawToken: string,
    dto: RegisterBiometricCredentialDto,
    origin: string,
    rpId: string,
    ip?: string,
    userAgent?: string,
  ) {
    const tokenHash = this.hashValue(rawToken || '');
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    const redisKey = `signing:webauthn:challenge:${tokenHash}:${dto.challenge_id}`;
    const storedRaw = await this.atomicConsumeRedisKey(redisKey);
    if (!storedRaw) {
      throw new ForbiddenException('Biometric challenge expired, invalid, or already used.');
    }
    let stored: { recipientId: string; agreementId: string; challenge: string; origin: string; rpId: string };
    try {
      stored = JSON.parse(storedRaw);
    } catch {
      throw new ForbiddenException('Malformed stored biometric challenge.');
    }
    if (stored.recipientId !== ctx.recipientId || stored.agreementId !== ctx.agreementId) {
      throw new ForbiddenException('Biometric challenge does not match this recipient session.');
    }

    const verifier = this.getWebAuthnVerifier();
    const reg = verifier.verifyRegistration({
      credential_id: dto.credential_id,
      client_data_json: dto.client_data_json,
      authenticator_data: dto.authenticator_data,
      public_key_spki_der: dto.public_key_spki_der,
      expected_rp_id: stored.rpId || rpId,
      expected_origin: stored.origin || origin,
      expected_challenge: stored.challenge,
    });

    await this.saveRecipientWebAuthnCredential(ctx.recipientId, {
      credentialId: reg.credentialId,
      publicKeySpkiPem: reg.publicKeySpkiPem,
      signCount: reg.signCount,
    });

    const issued = verifier.issueVerificationToken({
      recipientId: ctx.recipientId,
      agreementId: ctx.agreementId,
      signingRequestId: ctx.signingRequestId,
      providerCategory: 'device_webauthn',
      referenceId: dto.challenge_id,
    });
    await this.redis.setex(`signing:biometric:jti:${issued.jti}`, issued.ttlSeconds, '1');

    await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, device_info)
         VALUES ($1::uuid, $2::uuid, 'Device Biometric / Screen Lock Verified', $3::text, 'consent', $4::varchar, $5::text)`,
        [
          ctx.tenantId,
          ctx.agreementId,
          `Device Biometric / Screen Lock verification succeeded (ref: ${dto.challenge_id.slice(0, 12)})`,
          ip || null,
          userAgent || null,
        ],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_role, action, target_type, target_id, tenant_id, metadata, ip_address, user_agent)
         VALUES ('Recipient', 'BIOMETRIC_AUTH_VERIFIED', 'agreement', $1::varchar, $2::uuid, $3::jsonb, $4::varchar, $5::text)`,
        [
          ctx.agreementId,
          ctx.tenantId,
          JSON.stringify({
            provider_category: 'device_webauthn',
            reference_id: dto.challenge_id,
            enrolled: true,
          }),
          ip || null,
          userAgent || null,
        ],
      );
    });

    return {
      verified: true,
      provider_category: 'device_webauthn',
      biometric_verification_token: issued.token,
      expires_in_seconds: issued.ttlSeconds,
    };
  }

  async verifyBiometricAssertion(
    rawToken: string,
    dto: VerifyBiometricAssertionDto,
    origin: string,
    rpId: string,
    ip?: string,
    userAgent?: string,
  ) {
    const tokenHash = this.hashValue(rawToken || '');
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    const redisKey = `signing:webauthn:challenge:${tokenHash}:${dto.challenge_id}`;
    const storedRaw = await this.atomicConsumeRedisKey(redisKey);

    if (!storedRaw) {
      throw new ForbiddenException('Biometric challenge expired, invalid, or already used.');
    }

    let stored: { recipientId: string; agreementId: string; challenge: string; origin: string; rpId: string };
    try {
      stored = JSON.parse(storedRaw);
    } catch {
      throw new ForbiddenException('Malformed stored biometric challenge.');
    }

    if (stored.recipientId !== ctx.recipientId || stored.agreementId !== ctx.agreementId) {
      throw new ForbiddenException('Biometric challenge does not match this recipient session.');
    }

    const { creds, store } = await this.getRecipientWebAuthnCredentials(ctx.recipientId);
    const trustedCred =
      creds.find((c) => c.credentialId === dto.credential_id) ||
      (await store.findCredentialForSubject(ctx.recipientId, dto.credential_id));
    if (!trustedCred) {
      throw new ForbiddenException('Credential is not registered or trusted for this recipient.');
    }
    if (trustedCred.revokedAt) {
      throw new ForbiddenException('This biometric credential has been revoked.');
    }

    const verifier = this.getWebAuthnVerifier();
    try {
      const verified = verifier.verifyAssertion({
        challenge_id: dto.challenge_id,
        credential_id: dto.credential_id,
        client_data_json: dto.client_data_json,
        authenticator_data: dto.authenticator_data,
        signature: dto.signature,
        trusted_public_key_spki_pem: trustedCred.publicKeySpkiPem,
        expected_rp_id: stored.rpId || rpId,
        expected_origin: stored.origin || origin,
        expected_challenge: stored.challenge,
        previous_sign_count: trustedCred.signCount,
      });

      await store.updateSignCount(trustedCred.credentialId, verified.signCount);

      const issued = verifier.issueVerificationToken({
        recipientId: ctx.recipientId,
        agreementId: ctx.agreementId,
        signingRequestId: ctx.signingRequestId,
        providerCategory: 'device_webauthn',
        referenceId: dto.challenge_id,
      });

      await this.redis.setex(`signing:biometric:jti:${issued.jti}`, issued.ttlSeconds, '1');

      await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
        await client.query(
          `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, device_info)
           VALUES ($1::uuid, $2::uuid, 'Device Biometric / Passkey Verified', $3::text, 'consent', $4::varchar, $5::text)`,
          [
            ctx.tenantId,
            ctx.agreementId,
            `Device Biometric / Passkey verification succeeded (ref: ${dto.challenge_id.slice(0, 12)})`,
            ip || null,
            userAgent || null,
          ],
        );
        await client.query(
          `INSERT INTO audit_logs (actor_role, action, target_type, target_id, tenant_id, metadata, ip_address, user_agent)
           VALUES ('Recipient', 'BIOMETRIC_AUTH_VERIFIED', 'agreement', $1::varchar, $2::uuid, $3::jsonb, $4::varchar, $5::text)`,
          [
            ctx.agreementId,
            ctx.tenantId,
            JSON.stringify({
              provider_category: 'device_webauthn',
              reference_id: dto.challenge_id,
              user_verified: verified.userVerified,
            }),
            ip || null,
            userAgent || null,
          ],
        );
      });

      return {
        verified: true,
        provider_category: 'device_webauthn',
        reference_id: dto.challenge_id,
        biometric_verification_token: issued.token,
      };
    } catch (err: any) {
      await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
        await client.query(
          `INSERT INTO audit_logs (actor_role, action, target_type, target_id, tenant_id, metadata, ip_address, user_agent)
           VALUES ('Recipient', 'BIOMETRIC_AUTH_FAILED', 'agreement', $1::varchar, $2::uuid, $3::jsonb, $4::varchar, $5::text)`,
          [
            ctx.agreementId,
            ctx.tenantId,
            JSON.stringify({
              provider_category: 'device_webauthn',
              reference_id: dto.challenge_id,
              reason: err?.message || 'Verification failed',
            }),
            ip || null,
            userAgent || null,
          ],
        );
      }).catch(() => {});
      throw err;
    }
  }

  async uploadPortalSignaturePng(
    rawToken: string,
    file: { buffer?: Buffer; mimetype?: string; originalname?: string; size?: number } | undefined,
    ip?: string,
  ) {
    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:sigpng:ip:${ip || 'unknown'}`, 20, 900);
    await this.enforceRateLimit(`rate:signing:sigpng:tok:${tokenHash}`, 15, 900);
    const ctx = await this.resolveRecipientContextByToken(rawToken);

    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new BadRequestException('Please upload a valid PNG signature file.');
    }
    if (file.mimetype && file.mimetype.toLowerCase() !== 'image/png') {
      throw new BadRequestException('Only PNG images (image/png) are supported for signature upload.');
    }

    const meta = validateSignaturePngBuffer(file.buffer);
    const storageKey = `${ctx.tenantId}/signatures/${ctx.agreementId}/${ctx.recipientId}/${crypto.randomUUID()}.png`;

    if (this.storageService) {
      await this.storageService.putPrivateObject(storageKey, file.buffer, 'image/png', {
        tenant_id: ctx.tenantId,
        agreement_id: ctx.agreementId,
        recipient_id: ctx.recipientId,
      });
    }

    return {
      storage_key: storageKey,
      width: meta.width,
      height: meta.height,
      has_alpha: meta.hasAlpha,
      byte_size: meta.byteSize,
      preview_data_url: `data:image/png;base64,${file.buffer.toString('base64')}`,
    };
  }

  async getPortalSignaturePng(rawToken: string, key: string): Promise<Buffer> {
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    const expectedPrefix = `${ctx.tenantId}/signatures/${ctx.agreementId}/${ctx.recipientId}/`;
    if (!key || !key.startsWith(expectedPrefix) || key.includes('..')) {
      throw new ForbiddenException('Signature image key does not belong to this recipient.');
    }
    if (!this.storageService) {
      throw new ServiceUnavailableException('Private signature storage is unavailable.');
    }
    const provider = this.storageService.isS3Enabled() ? 's3' : 'local_private';
    const bucket = process.env.S3_BUCKET?.trim() || 'local-private-vault';
    const buf = await this.storageService.getPrivateObjectBuffer(provider, bucket, key);
    validateSignaturePngBuffer(buf);
    return buf;
  }

  async removePortalSignaturePng(rawToken: string, key: string, ip?: string) {
    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:sigpng:del:${tokenHash}:${ip || 'unknown'}`, 20, 900);
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    const expectedPrefix = `${ctx.tenantId}/signatures/${ctx.agreementId}/${ctx.recipientId}/`;
    if (!key || !key.startsWith(expectedPrefix) || key.includes('..')) {
      throw new ForbiddenException('Signature image key does not belong to this recipient.');
    }
    if (this.storageService) {
      const provider = this.storageService.isS3Enabled() ? 's3' : 'local_private';
      const bucket = process.env.S3_BUCKET?.trim() || 'local-private-vault';
      await this.storageService.deletePrivateObject(provider, bucket, key).catch(() => {});
    }
    return { removed: true };
  }

  async submitSignature(
    rawToken: string,
    dto: SubmitSignatureDto,
    ip?: string,
    userAgent?: string,
  ) {
    if (!dto.consent_accepted) {
      throw new BadRequestException('Explicit electronic signature consent must be accepted.');
    }

    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:submit:ip:${ip || 'unknown'}`, 10, 900);
    await this.enforceRateLimit(`rate:signing:submit:tok:${tokenHash}`, 10, 900);
    const ctx = await this.resolveRecipientContextByToken(rawToken);

    const result = await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const reqRes = await client.query(
        `SELECT * FROM signing_requests WHERE id = $1::uuid FOR UPDATE`,
        [ctx.signingRequestId],
      );
      const request = reqRes.rows[0];

      const agrRes = await client.query(
        `SELECT * FROM agreements WHERE id = $1::uuid FOR UPDATE`,
        [ctx.agreementId],
      );
      const agreement = agrRes.rows[0];

      const recRes = await client.query(
        `SELECT * FROM signing_recipients WHERE id = $1::uuid FOR UPDATE`,
        [ctx.recipientId],
      );
      const recipient = recRes.rows[0];

      if (!request || !agreement || !recipient) {
        throw new NotFoundException('Signing record not found.');
      }

      if (recipient.status === 'SIGNED') {
        throw new ConflictException('Signature has already been submitted for this recipient.');
      }

      const allRecRes = await client.query(
        `SELECT id, signing_order, is_required, recipient_role, status
         FROM signing_recipients
         WHERE signing_request_id = $1::uuid
         ORDER BY signing_order ASC
         FOR UPDATE`,
        [ctx.signingRequestId],
      );

      const portalStatus = this.evaluatePortalStatus(
        recipient,
        request,
        agreement,
        allRecRes.rows,
      );

      if (portalStatus === 'VIEW_ONLY') {
        throw new ForbiddenException('Viewer and CC recipients cannot sign or approve this agreement.');
      }
      if (portalStatus === 'WAITING_PREDECESSOR') {
        throw new BadRequestException('Sequential signing order requires previous signers to complete first.');
      }
      if (portalStatus === 'OTP_REQUIRED') {
        throw new ForbiddenException('Email OTP verification is required before signing.');
      }
      if (portalStatus !== 'READY_TO_SIGN') {
        throw new BadRequestException(`Cannot submit signature when status is ${portalStatus}.`);
      }

      const currentVersion = Number(agreement.current_version || 1);
      const lastReviewedVersion = Number(recipient.last_reviewed_version || 1);
      if (currentVersion > 1 && dto.agreement_version === undefined) {
        throw new ConflictException(
          `Agreement version ${currentVersion} must be confirmed before signing an updated agreement.`,
        );
      }
      if (dto.agreement_version !== undefined && Number(dto.agreement_version) !== currentVersion) {
        throw new ConflictException(
          `This agreement has been updated to version ${currentVersion}. Please review the updated version before signing.`,
        );
      }
      if (lastReviewedVersion < currentVersion) {
        throw new BadRequestException(
          `Agreement was updated to version ${currentVersion}. Please review and acknowledge the updated agreement before signing.`,
        );
      }
      const unappliedModRes = await client.query(
        `SELECT 1 FROM agreement_modification_requests WHERE agreement_id = $1::uuid AND status = 'approved' LIMIT 1`,
        [ctx.agreementId],
      );
      if (unappliedModRes.rows.length > 0) {
        throw new ConflictException(
          'An approved modification request is awaiting updated agreement publication before signing.',
        );
      }

      if (Array.isArray(dto.field_responses)) {
        const seenFieldIds = new Set<string>();
        for (const fieldResp of dto.field_responses as Array<any>) {
          const fieldId = String(fieldResp.field_id || '').trim();
          if (!fieldId) {
            throw new BadRequestException('Field response is missing field_id.');
          }
          if (seenFieldIds.has(fieldId)) {
            throw new BadRequestException(`Duplicate field response for '${fieldId}'.`);
          }
          seenFieldIds.add(fieldId);

          const role = fieldResp.assigned_role || 'Recipient';
          if (role !== 'Recipient') {
            throw new ForbiddenException(
              `Recipients can only complete fields assigned to them (field '${fieldId}' is assigned to '${role}').`,
            );
          }
          if (
            fieldResp.assigned_recipient_email &&
            String(fieldResp.assigned_recipient_email).trim().toLowerCase() !==
              String(recipient.email || '').trim().toLowerCase()
          ) {
            throw new ForbiddenException(
              `Field '${fieldId}' is assigned to a different recipient.`,
            );
          }
          if (fieldResp.required) {
            const typeLower = (fieldResp.type || '').toLowerCase();
            if (typeLower === 'checkbox' && fieldResp.checked !== true) {
              throw new BadRequestException(`Required checkbox field '${fieldId}' must be checked.`);
            }
            if (
              ['text', 'text input', 'full name', 'company name', 'date', 'initials'].includes(typeLower) &&
              !String(fieldResp.value || '').trim()
            ) {
              throw new BadRequestException(`Required ${fieldResp.type} field '${fieldId}' cannot be empty.`);
            }
          }
        }
      }

      let effectiveSignatureDataUrl = dto.signature_data_url;
      const effectiveSigningMethod = dto.signing_method || 'basic_drawn';
      let biometricRef: { providerCategory: string; referenceId: string } | null = null;
      let uploadedStorageMeta: { storageKey: string; width: number; height: number; hasAlpha: boolean } | null = null;

      if (effectiveSigningMethod === 'uploaded_png') {
        let pngBuffer: Buffer;
        if (dto.uploaded_signature_key) {
          const expectedPrefix = `${ctx.tenantId}/signatures/${agreement.id}/${recipient.id}/`;
          if (!dto.uploaded_signature_key.startsWith(expectedPrefix) || dto.uploaded_signature_key.includes('..')) {
            throw new ForbiddenException('Signature image key does not belong to this recipient.');
          }
          if (!this.storageService) {
            throw new ServiceUnavailableException('Private signature storage is unavailable.');
          }
          const provider = this.storageService.isS3Enabled() ? 's3' : 'local_private';
          const bucket = process.env.S3_BUCKET?.trim() || 'local-private-vault';
          pngBuffer = await this.storageService.getPrivateObjectBuffer(provider, bucket, dto.uploaded_signature_key);
        } else {
          pngBuffer = extractPngDataUrlBuffer(dto.signature_data_url);
        }
        const pngMeta = validateSignaturePngBuffer(pngBuffer);
        let storageKey = dto.uploaded_signature_key || '';
        if (!storageKey && this.storageService) {
          storageKey = `${ctx.tenantId}/signatures/${agreement.id}/${recipient.id}/${crypto.randomUUID()}.png`;
          await this.storageService.putPrivateObject(storageKey, pngBuffer, 'image/png', {
            tenant_id: ctx.tenantId,
            agreement_id: agreement.id,
            recipient_id: recipient.id,
          });
        }
        uploadedStorageMeta = {
          storageKey,
          width: pngMeta.width,
          height: pngMeta.height,
          hasAlpha: pngMeta.hasAlpha,
        };
        effectiveSignatureDataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;
      }

      if (effectiveSigningMethod === 'digital_thumb_impression') {
        if (!dto.thumb_impression?.data_url) {
          throw new BadRequestException('Digital thumb impression image is required.');
        }
        const thumbMatch = dto.thumb_impression.data_url.match(/^data:image\/(png|jpeg);base64,(.+)$/i);
        if (!thumbMatch || Buffer.from(thumbMatch[2], 'base64').length <= 32) {
          throw new BadRequestException('Digital thumb impression must be a valid PNG or JPEG image.');
        }
        effectiveSignatureDataUrl = dto.thumb_impression.data_url;
      }

      if (effectiveSigningMethod === 'device_biometric') {
        if (!dto.biometric_verification_token) {
          throw new ForbiddenException('Device Biometric / Passkey verification is required before submitting.');
        }
        const verifiedTok = this.getWebAuthnVerifier().verifyVerificationToken(
          dto.biometric_verification_token,
          recipient.id,
          agreement.id,
          request.id,
        );
        const consumedJti = await this.atomicConsumeRedisKey(`signing:biometric:jti:${verifiedTok.jti}`);
        if (!consumedJti) {
          throw new ForbiddenException('Biometric verification token has already been used or expired.');
        }
        biometricRef = verifiedTok;
      }

      const documentHash =
        agreement.document_hash ||
        this.hashValue(`${agreement.id}:${agreement.agreement_number}:${agreement.template_type}`);

      await client.query(
        `INSERT INTO consent_records (tenant_id, agreement_id, recipient_id, consent_text, accepted, ip_address, user_agent)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::text, TRUE, $5::varchar, $6::text)`,
        [ctx.tenantId, agreement.id, recipient.id, dto.consent_text, ip || null, userAgent || null],
      );

      await client.query(
        `INSERT INTO signature_records (
           tenant_id, agreement_id, signing_request_id, recipient_id,
           signature_data_url, document_hash, ip_address, user_agent
         ) VALUES (
           $1::uuid, $2::uuid, $3::uuid, $4::uuid,
           $5::text, $6::varchar, $7::varchar, $8::text
         )`,
        [
          ctx.tenantId,
          agreement.id,
          request.id,
          recipient.id,
          effectiveSignatureDataUrl,
          documentHash,
          ip || null,
          userAgent || null,
        ],
      );

      if (effectiveSigningMethod === 'digital_thumb_impression' && dto.thumb_impression) {
        await client.query(
          `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, device_info, document_hash)
           VALUES ($1::uuid, $2::uuid, 'Digital Thumb Impression Captured', $3::text, 'signed', $4::varchar, $5::text, $6::varchar)`,
          [
            ctx.tenantId,
            agreement.id,
            `${recipient.name} provided ${dto.thumb_impression.thumb_type} thumb impression (${dto.thumb_impression.capture_mode})`,
            ip || null,
            userAgent || null,
            documentHash,
          ],
        );
      }

      await client.query(
        `UPDATE signing_recipients
         SET status = 'SIGNED', sign_method = $2::varchar, signed_at = NOW(), updated_at = NOW()
         WHERE id = $1::uuid`,
        [recipient.id, effectiveSigningMethod],
      );

      if (dto.signature_placement) {
        const existingFields = Array.isArray(agreement.fields) ? agreement.fields : [];
        let matched = false;
        const nextFields = existingFields.map((f: any) => {
          const isSig = String(f?.type || '').toLowerCase() === 'signature';
          if (!isSig) return f;
          const assignedEmail = String(f?.assigned_recipient_email || f?.assignedRecipientEmail || f?.assignedTo || '').trim().toLowerCase();
          if (assignedEmail && assignedEmail !== String(recipient.email || '').trim().toLowerCase()) {
            return f;
          }
          matched = true;
          return {
            ...f,
            page: dto.signature_placement?.page ?? f.page ?? 1,
            x: dto.signature_placement?.x ?? f.x,
            y: dto.signature_placement?.y ?? f.y,
            width: dto.signature_placement?.width ?? f.width,
            height: dto.signature_placement?.height ?? f.height,
          };
        });
        if (!matched) {
          nextFields.push({
            id: `sig-${recipient.id}`,
            type: 'Signature',
            label: `${recipient.name || 'Recipient'} Signature`,
            assignedRecipientEmail: recipient.email,
            page: dto.signature_placement.page ?? 1,
            x: dto.signature_placement.x ?? 64,
            y: dto.signature_placement.y ?? 78,
            width: dto.signature_placement.width ?? 24,
            height: dto.signature_placement.height ?? 8,
          });
        }
        await client.query(
          `UPDATE agreements SET fields = $2::jsonb, updated_at = NOW() WHERE id = $1::uuid`,
          [agreement.id, JSON.stringify(nextFields)],
        );
      }

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, device_info, document_hash)
         VALUES ($1::uuid, $2::uuid, 'Recipient Signed', $3::text, 'signed', $4::varchar, $5::text, $6::varchar)`,
        [
          ctx.tenantId,
          agreement.id,
          `${recipient.name} (${recipient.email}) signed via ${effectiveSigningMethod}`,
          ip || null,
          userAgent || null,
          documentHash,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address, user_agent)
         VALUES ($1::varchar, 'Recipient', 'RECIPIENT_SIGNED', 'agreement', $2::varchar, $3::uuid, $4::jsonb, $5::varchar, $6::text)`,
        [
          recipient.email,
          agreement.id,
          ctx.tenantId,
          JSON.stringify({
            recipient_id: recipient.id,
            document_hash: documentHash,
            signing_method: effectiveSigningMethod,
            uploaded_signature_key: uploadedStorageMeta?.storageKey,
            uploaded_png_dimensions: uploadedStorageMeta
              ? `${uploadedStorageMeta.width}x${uploadedStorageMeta.height}`
              : undefined,
            thumb_type: dto.thumb_impression?.thumb_type,
            capture_mode: dto.thumb_impression?.capture_mode,
            biometric_provider_category: biometricRef?.providerCategory,
            biometric_reference_id: biometricRef?.referenceId,
          }),
          ip || null,
          userAgent || null,
        ],
      );

      const pendingRes = await client.query(
        `SELECT COUNT(*)::int AS pending_count
         FROM signing_recipients
         WHERE signing_request_id = $1::uuid
           AND is_required = TRUE
           AND COALESCE(recipient_role, 'SIGNER') IN ('SIGNER', 'APPROVER')
           AND status <> 'SIGNED'`,
        [request.id],
      );
      const pendingCount = Number(pendingRes.rows[0]?.pending_count ?? 0);
      const allCompleted = pendingCount === 0;

      const nextSignerRes = allCompleted
        ? { rows: [] }
        : await client.query(
            `SELECT id, name, email, signing_order, recipient_role, token_expires_at, invite_sent_at
             FROM signing_recipients
             WHERE signing_request_id = $1::uuid
               AND is_required = TRUE
               AND COALESCE(recipient_role, 'SIGNER') IN ('SIGNER', 'APPROVER')
               AND status <> 'SIGNED'
             ORDER BY signing_order ASC, created_at ASC
             LIMIT 1`,
            [request.id],
          );
      const nextSigner = nextSignerRes.rows[0] || null;

      const nextSignersToNotify: Array<{
        id: string;
        name: string;
        email: string;
        signing_order: number;
        recipient_role?: string;
        signing_url: string;
        token_expires_at: string;
      }> = [];

      if (!allCompleted && request.sequential && nextSigner) {
        const nextOrderRows = await client.query(
          `SELECT id, name, email, signing_order, recipient_role, token_expires_at, invite_sent_at
           FROM signing_recipients
           WHERE signing_request_id = $1::uuid
             AND signing_order = $2::integer
             AND COALESCE(recipient_role, 'SIGNER') IN ('SIGNER', 'APPROVER')
             AND status IN ('PENDING', 'VIEWED', 'OTP_VERIFIED')
             AND invite_sent_at IS NULL`,
          [request.id, nextSigner.signing_order],
        );

        const baseAppUrl = await this.resolveSigningBaseUrl(ctx.tenantId);
        for (const nr of nextOrderRows.rows) {
          const freshToken = crypto.randomBytes(32).toString('base64url');
          const freshHash = this.hashValue(freshToken);
          await client.query(
            `UPDATE signing_recipients
             SET token_hash = $2::varchar,
                 invite_sent_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1::uuid`,
            [nr.id, freshHash],
          );
          nextSignersToNotify.push({
            id: nr.id,
            name: nr.name,
            email: nr.email,
            signing_order: Number(nr.signing_order),
            recipient_role: nr.recipient_role || 'SIGNER',
            signing_url: `${baseAppUrl}/?token=${freshToken}`,
            token_expires_at: nr.token_expires_at,
          });
        }
      }

      const ownerRes = await client.query(
        `SELECT u.email, u.full_name, t.name AS tenant_name
         FROM users u
         LEFT JOIN tenants t ON t.id = $2::uuid
         WHERE u.id = $1::uuid
         LIMIT 1`,
        [agreement.created_by, ctx.tenantId],
      );
      const ownerRow = ownerRes.rows[0] || null;

      if (allCompleted) {
        if (this.documentsService) {
          await client.query(
            `UPDATE signing_requests
             SET status = 'FINALIZING', updated_at = NOW()
             WHERE id = $1::uuid`,
            [request.id],
          );

          await client.query(
            `UPDATE agreements
             SET status = 'Finalizing',
                 signature_data_url = COALESCE(signature_data_url, $2::text),
                 updated_at = NOW()
             WHERE id = $1::uuid`,
            [agreement.id, dto.signature_data_url],
          );
        } else {
          await client.query(
            `UPDATE signing_requests
             SET status = 'COMPLETED', completed_at = NOW(), updated_at = NOW()
             WHERE id = $1::uuid`,
            [request.id],
          );

          const completedRes = await client.query(
            `UPDATE agreements
             SET status = 'Completed',
                 signature_data_url = COALESCE(signature_data_url, $2::text),
                 completed_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1::uuid AND status <> 'Completed'
             RETURNING id`,
            [agreement.id, dto.signature_data_url],
          );

          if ((completedRes.rowCount ?? completedRes.rows.length) > 0) {
            await client.query(
              `INSERT INTO usage_records (tenant_id, period_start, period_end, agreements_completed)
               VALUES (
                 $1::uuid,
                 date_trunc('month', NOW() AT TIME ZONE 'UTC')::date,
                 (date_trunc('month', NOW() AT TIME ZONE 'UTC') + INTERVAL '1 month - 1 day')::date,
                 1
               )
               ON CONFLICT (tenant_id, period_start)
               DO UPDATE SET
                 agreements_completed = usage_records.agreements_completed + 1,
                 updated_at = NOW()`,
              [ctx.tenantId],
            );
          }

          await client.query(
            `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, document_hash)
             VALUES ($1::uuid, $2::uuid, 'Agreement Completed', 'All required recipients signed; agreement completed', 'signed', $3::varchar, $4::varchar)`,
            [ctx.tenantId, agreement.id, ip || null, documentHash],
          );

          await client.query(
            `INSERT INTO audit_logs (actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
             VALUES ($1::varchar, 'System', 'AGREEMENT_COMPLETED', 'agreement', $2::varchar, $3::uuid, $4::jsonb, $5::varchar)`,
            [
              recipient.email,
              agreement.id,
              ctx.tenantId,
              JSON.stringify({ signing_request_id: request.id }),
              ip || null,
            ],
          );
        }
      } else {
        await client.query(
          `UPDATE agreements
           SET status = 'Partially signed', updated_at = NOW()
           WHERE id = $1::uuid`,
          [agreement.id],
        );
      }

      return {
        signed: true,
        agreement_completed: allCompleted && !this.documentsService,
        agreement_status: allCompleted
          ? this.documentsService
            ? 'Finalizing'
            : 'Completed'
          : 'Partially signed',
        next_signer: nextSigner
          ? {
              name: nextSigner.name,
              email: nextSigner.email,
              signing_order: nextSigner.signing_order,
            }
          : null,
        next_signers_to_notify: nextSignersToNotify,
        owner_email: ownerRow?.email || null,
        owner_name: ownerRow?.full_name || null,
        company_name: ownerRow?.tenant_name || null,
        document_hash: documentHash,
        signer_name: recipient.name,
        signer_email: recipient.email,
        recipient_email: agreement.recipient_email,
        recipient_name: agreement.recipient_name,
        agreement_number: agreement.agreement_number,
        agreement_title: `${agreement.template_type} (${agreement.department})`,
      };
    });

    if (this.emailService && result.recipient_email) {
      await this.emailService
        .sendNotification({
          template: result.agreement_status === 'Partially signed' ? 'agreement_signed' : 'agreement_completed',
          to: result.recipient_email,
          tenantId: ctx.tenantId,
          idempotencyKey: `agreement_status:${ctx.agreementId}:${result.agreement_status}:${ctx.signingRequestId}`,
          payload:
            result.agreement_status === 'Partially signed'
              ? {
                  recipientName: result.recipient_name || 'Recipient',
                  signerName: result.signer_name || 'Signatory',
                  agreementNumber: result.agreement_number,
                  agreementTitle: result.agreement_title,
                }
              : {
                  recipientName: result.recipient_name || 'Recipient',
                  agreementNumber: result.agreement_number,
                  agreementTitle: result.agreement_title,
                },
          safeMetadata: { agreement_number: result.agreement_number },
        })
        .catch(() => {});
    }

    if (
      this.emailService &&
      result.owner_email &&
      result.owner_email.toLowerCase() !== String(result.recipient_email || '').toLowerCase()
    ) {
      await this.emailService
        .sendNotification({
          template: result.agreement_status === 'Partially signed' ? 'agreement_signed' : 'agreement_completed',
          to: result.owner_email,
          tenantId: ctx.tenantId,
          idempotencyKey: `owner_status:${ctx.agreementId}:${result.agreement_status}:${ctx.recipientId}`,
          payload:
            result.agreement_status === 'Partially signed'
              ? {
                  recipientName: result.owner_name || 'Agreement Owner',
                  signerName: result.signer_name || 'Signatory',
                  agreementNumber: result.agreement_number,
                  agreementTitle: result.agreement_title,
                }
              : {
                  recipientName: result.owner_name || 'Agreement Owner',
                  agreementNumber: result.agreement_number,
                  agreementTitle: result.agreement_title,
                },
          safeMetadata: { agreement_number: result.agreement_number },
        })
        .catch(() => {});
    }

    if (
      this.emailService &&
      result.signer_email &&
      result.signer_email.toLowerCase() !== String(result.recipient_email || '').toLowerCase() &&
      result.signer_email.toLowerCase() !== String(result.owner_email || '').toLowerCase()
    ) {
      await this.emailService
        .sendNotification({
          template: result.agreement_status === 'Partially signed' ? 'agreement_signed' : 'agreement_completed',
          to: result.signer_email,
          tenantId: ctx.tenantId,
          idempotencyKey: `signer_status:${ctx.agreementId}:${result.agreement_status}:${ctx.recipientId}`,
          payload:
            result.agreement_status === 'Partially signed'
              ? {
                  recipientName: result.signer_name || 'Signatory',
                  signerName: result.signer_name || 'Signatory',
                  agreementNumber: result.agreement_number,
                  agreementTitle: result.agreement_title,
                }
              : {
                  recipientName: result.signer_name || 'Signatory',
                  agreementNumber: result.agreement_number,
                  agreementTitle: result.agreement_title,
                },
          safeMetadata: { agreement_number: result.agreement_number },
        })
        .catch(() => {});
    }

    if (Array.isArray(result.next_signers_to_notify) && result.next_signers_to_notify.length > 0) {
      const emailSvc = this.getEmailService();
      for (const nextRec of result.next_signers_to_notify) {
        await emailSvc
          .sendNotification({
            template: 'agreement_sent',
            to: nextRec.email,
            tenantId: ctx.tenantId,
            idempotencyKey: `agreement_seq_invite:${result.agreement_number}:${nextRec.id}:${ctx.signingRequestId}`,
            payload: {
              recipientName: nextRec.name,
              agreementTitle: result.agreement_title,
              agreementNumber: result.agreement_number,
              signingUrl: nextRec.signing_url,
              senderName: result.owner_name || undefined,
              companyName: result.company_name || undefined,
              recipientRole: nextRec.recipient_role || 'SIGNER',
              expiresAtText: nextRec.token_expires_at
                ? new Date(nextRec.token_expires_at).toUTCString()
                : '7 days',
            },
            safeMetadata: {
              agreement_number: result.agreement_number,
              signing_order: nextRec.signing_order,
            },
          })
          .catch(() => {});
      }
    }

    this.webhooksService
      ?.emitEvent(
        ctx.tenantId,
        'recipient.completed',
        {
          agreement_id: ctx.agreementId,
          agreement_number: result.agreement_number,
          recipient_id: ctx.recipientId,
          signer_name: result.signer_name,
        },
        `recipient.completed:${ctx.signingRequestId}:${ctx.recipientId}`,
      )
      .catch(() => {});

    this.webhooksService
      ?.emitEvent(
        ctx.tenantId,
        'agreement.signed',
        {
          agreement_id: ctx.agreementId,
          agreement_number: result.agreement_number,
          agreement_status: result.agreement_status,
          signer_name: result.signer_name,
        },
        `agreement.signed:${ctx.signingRequestId}:${ctx.recipientId}`,
      )
      .catch(() => {});

    if (result.agreement_status === 'Finalizing' && this.documentsService) {
      const finalized = await this.documentsService.generateFinalSignedPackage(
        ctx.tenantId,
        ctx.agreementId,
        ctx.signingRequestId,
        { email: 'signing-engine@gsign.in', role: 'System' },
        ip,
        userAgent,
      );
      const signedDocId =
        'signed_document' in finalized
          ? finalized.signed_document?.id
          : finalized.certificate?.metadata?.signed_document_id;

      this.webhooksService
        ?.emitEvent(
          ctx.tenantId,
          'agreement.completed',
          {
            agreement_id: ctx.agreementId,
            agreement_number: result.agreement_number,
            certificate_number: finalized.certificate?.certificate_number,
            signed_document_id: signedDocId,
          },
          `agreement.completed:${ctx.agreementId}`,
        )
        .catch(() => {});

      this.webhooksService
        ?.emitEvent(
          ctx.tenantId,
          'document.completed',
          {
            agreement_id: ctx.agreementId,
            agreement_number: result.agreement_number,
            signed_document_id: signedDocId,
            certificate_number: finalized.certificate?.certificate_number,
          },
          `document.completed:${ctx.agreementId}`,
        )
        .catch(() => {});

      return {
        ...result,
        agreement_completed: true,
        agreement_status: 'Completed',
        certificate_number: finalized.certificate?.certificate_number,
        signed_document_id: signedDocId,
      };
    }

    return result;
  }

  async retryFinalization(
    tenantId: string,
    agreementId: string,
    user: { id: string; email?: string; role?: string },
    ip?: string,
    userAgent?: string,
  ) {
    if (!this.documentsService) {
      throw new BadRequestException('DocumentsService is not available.');
    }
    return this.documentsService.generateFinalSignedPackage(
      tenantId,
      agreementId,
      undefined,
      user,
      ip,
      userAgent,
    );
  }

  async rejectSigning(rawToken: string, dto: RejectSigningDto, ip?: string) {
    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:reject:ip:${ip || 'unknown'}`, 10, 900);
    await this.enforceRateLimit(`rate:signing:reject:tok:${tokenHash}`, 10, 900);
    const ctx = await this.resolveRecipientContextByToken(rawToken);

    const rejected = await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const reqRes = await client.query(
        `SELECT * FROM signing_requests WHERE id = $1::uuid FOR UPDATE`,
        [ctx.signingRequestId],
      );
      const request = reqRes.rows[0];
      const agrRes = await client.query(
        `SELECT * FROM agreements WHERE id = $1::uuid FOR UPDATE`,
        [ctx.agreementId],
      );
      const agreement = agrRes.rows[0];
      const recRes = await client.query(
        `SELECT * FROM signing_recipients WHERE id = $1::uuid FOR UPDATE`,
        [ctx.recipientId],
      );
      const recipient = recRes.rows[0];

      if (!request || !agreement || !recipient) {
        throw new NotFoundException('Signing request not found.');
      }

      const role = String(recipient.recipient_role || 'SIGNER').toUpperCase();
      if (role === 'VIEWER' || role === 'CC') {
        throw new ForbiddenException('Viewer and CC recipients cannot decline this agreement.');
      }

      if (
        recipient.status === 'SIGNED' ||
        ['Completed', 'Cancelled', 'Rejected', 'Expired'].includes(agreement.status) ||
        request.status === 'REVOKED'
      ) {
        throw new BadRequestException('This signing request can no longer be rejected.');
      }

      const cleanReason = dto.reason.trim();
      await client.query(
        `UPDATE signing_recipients
         SET status = 'REJECTED',
             decline_reason = $2::text,
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [recipient.id, cleanReason],
      );
      await client.query(
        `UPDATE signing_requests SET status = 'REJECTED', updated_at = NOW() WHERE id = $1::uuid`,
        [request.id],
      );
      await client.query(
        `UPDATE agreements SET status = 'Rejected', updated_at = NOW() WHERE id = $1::uuid`,
        [agreement.id],
      );

      const ownerRes = await client.query(
        `SELECT email, full_name FROM users WHERE id = $1::uuid LIMIT 1`,
        [agreement.created_by],
      );

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, document_hash)
         VALUES ($1::uuid, $2::uuid, 'Agreement Rejected', $3::text, 'signed', $4::varchar, $5::varchar)`,
        [
          ctx.tenantId,
          agreement.id,
          `${recipient.name} rejected the agreement: ${cleanReason}`,
          ip || null,
          agreement.document_hash || null,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_email, actor_role, action, target_type, target_id, tenant_id, reason, metadata, ip_address)
         VALUES ($1::varchar, 'Recipient', 'RECIPIENT_REJECTED', 'agreement', $2::varchar, $3::uuid, $4::text, $5::jsonb, $6::varchar)`,
        [
          recipient.email,
          agreement.id,
          ctx.tenantId,
          cleanReason,
          JSON.stringify({ recipient_id: recipient.id, decline_reason: cleanReason }),
          ip || null,
        ],
      );

      return {
        rejected: true,
        agreement_status: 'Rejected',
        decline_reason: cleanReason,
        signer_name: recipient.name,
        agreement_number: agreement.agreement_number,
        agreement_title: `${agreement.template_type} (${agreement.department})`,
        owner_email: ownerRes.rows[0]?.email || null,
        owner_name: ownerRes.rows[0]?.full_name || null,
      };
    });

    if (this.emailService && rejected.owner_email) {
      await this.emailService
        .sendNotification({
          template: 'agreement_signed',
          to: rejected.owner_email,
          tenantId: ctx.tenantId,
          idempotencyKey: `owner_declined:${ctx.agreementId}:${ctx.recipientId}`,
          payload: {
            recipientName: rejected.owner_name || 'Agreement Owner',
            signerName: `${rejected.signer_name} (Declined: ${rejected.decline_reason})`,
            agreementNumber: rejected.agreement_number,
            agreementTitle: rejected.agreement_title,
          },
          safeMetadata: { agreement_number: rejected.agreement_number, declined: true },
        })
        .catch(() => {});
    }

    this.webhooksService
      ?.emitEvent(
        ctx.tenantId,
        'recipient.declined',
        {
          agreement_id: ctx.agreementId,
          recipient_id: ctx.recipientId,
          signing_request_id: ctx.signingRequestId,
        },
        `recipient.declined:${ctx.signingRequestId}:${ctx.recipientId}`,
      )
      .catch(() => {});

    this.webhooksService
      ?.emitEvent(
        ctx.tenantId,
        'agreement.rejected',
        {
          agreement_id: ctx.agreementId,
          recipient_id: ctx.recipientId,
          signing_request_id: ctx.signingRequestId,
        },
        `agreement.rejected:${ctx.agreementId}`,
      )
      .catch(() => {});

    return rejected;
  }

  async downloadRecipientDocument(
    rawToken: string,
    kind: 'signed_pdf' | 'certificate' | 'original' = 'signed_pdf',
    ip?: string,
    userAgent?: string,
  ) {
    const tokenHash = this.hashValue(rawToken || '');
    await this.enforceRateLimit(`rate:signing:download:ip:${ip || 'unknown'}`, 30, 60);
    await this.enforceRateLimit(`rate:signing:download:tok:${tokenHash}`, 20, 60);
    const ctx = await this.resolveRecipientContextByToken(rawToken);

    const recipientInfo = await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const recRes = await client.query(
        `SELECT id, email, token_expires_at, revoked_at, status
         FROM signing_recipients
         WHERE id = $1::uuid`,
        [ctx.recipientId],
      );
      const reqRes = await client.query(
        `SELECT id, status, expires_at, revoked_at
         FROM signing_requests
         WHERE id = $1::uuid`,
        [ctx.signingRequestId],
      );
      const recipient = recRes.rows[0];
      const request = reqRes.rows[0];
      if (!recipient || !request) {
        throw new NotFoundException('Signing link is no longer valid.');
      }
      if (recipient.revoked_at || request.revoked_at || request.status === 'REVOKED') {
        throw new ForbiddenException('This signing link has been revoked.');
      }
      const now = Date.now();
      if (
        (recipient.token_expires_at && new Date(recipient.token_expires_at).getTime() < now) ||
        (request.expires_at && new Date(request.expires_at).getTime() < now)
      ) {
        throw new BadRequestException('This signing link has expired.');
      }
      return { email: recipient.email as string };
    });

    if (!this.documentsService) {
      throw new BadRequestException('Document service is unavailable.');
    }

    return this.documentsService.prepareRecipientDocumentDownload({
      tenantId: ctx.tenantId,
      agreementId: ctx.agreementId,
      signingRequestId: ctx.signingRequestId,
      recipientEmail: recipientInfo.email,
      kind,
      ip,
      userAgent,
    });
  }

  async submitModificationRequest(
    rawToken: string,
    input: { field_or_section: string; current_value?: string; requested_value: string; reason: string },
    file?: ModificationUploadedFile,
    ip?: string,
  ) {
    if (!this.modificationRequestsService) {
      throw new BadRequestException('Modification requests service is unavailable.');
    }
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    return this.modificationRequestsService.submitRecipientRequest(ctx, input, file, ip);
  }

  async downloadModificationAttachment(rawToken: string, requestId: string) {
    if (!this.modificationRequestsService) {
      throw new BadRequestException('Modification requests service is unavailable.');
    }
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    return this.modificationRequestsService.downloadAttachment(
      ctx.tenantId,
      ctx.agreementId,
      requestId,
      ctx.recipientId,
    );
  }

  async reviewUpdatedVersion(rawToken: string, reviewedVersion: number, ip?: string) {
    if (!this.modificationRequestsService) {
      throw new BadRequestException('Modification requests service is unavailable.');
    }
    const ctx = await this.resolveRecipientContextByToken(rawToken);
    return this.modificationRequestsService.markRecipientVersionReviewed(ctx, reviewedVersion, ip);
  }
}
