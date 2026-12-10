import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { EmailService } from '../notifications/email.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { StorageService } from './storage.service';

@Injectable()
export class AgreementShareService {
  constructor(
    private readonly db: DatabaseService,
    private readonly emailService: EmailService,
    private readonly storage: StorageService,
    private readonly pdfGenerator: PdfGeneratorService,
  ) {}

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private hashPasscode(passcode: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(passcode, salt, 32).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPasscode(passcode: string, storedHash: string): boolean {
    const [salt, expectedHex] = (storedHash || '').split(':');
    if (!salt || !expectedHex) return false;
    const actual = crypto.scryptSync(passcode, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  }

  async createShareLink(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string; role?: string },
    agreementId: string,
    input: {
      label?: string;
      allow_download?: boolean;
      passcode?: string;
      max_views?: number;
      expires_in_hours?: number;
    },
    origin?: string,
  ) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const passcode = input.passcode?.trim();
    const requirePasscode = Boolean(passcode);
    const passcodeHash = passcode ? this.hashPasscode(passcode) : null;
    const maxViews =
      input.max_views && Number(input.max_views) > 0 ? Number(input.max_views) : null;
    const expiresAt =
      input.expires_in_hours && Number(input.expires_in_hours) > 0
        ? new Date(Date.now() + Number(input.expires_in_hours) * 3600 * 1000).toISOString()
        : null;
    const allowDownload = input.allow_download !== false;

    const link = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const agRes = await client.query(
        `SELECT id, agreement_number, template_type, department, status
         FROM agreements
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         LIMIT 1`,
        [tenantId, agreementId],
      );
      if (agRes.rows.length === 0) {
        throw new NotFoundException('Agreement not found.');
      }
      const ag = agRes.rows[0];
      if (!['Completed', 'Signed'].includes(ag.status)) {
        throw new BadRequestException(
          'Only Completed or Signed agreements can be shared with external share links.',
        );
      }

      const res = await client.query(
        `INSERT INTO agreement_share_links (
           tenant_id, agreement_id, token_hash, token_encrypted, label,
           allow_download, require_passcode, passcode_hash, max_views, expires_at, created_by
         ) VALUES (
           $1::uuid, $2::uuid, $3, $4, $5,
           $6, $7, $8, $9, $10::timestamptz, $11::uuid
         )
         RETURNING id, tenant_id, agreement_id, label, allow_download, require_passcode,
                   max_views, view_count, expires_at, revoked_at, created_at`,
        [
          tenantId,
          agreementId,
          tokenHash,
          rawToken,
          input.label?.trim() || `Share link · ${ag.agreement_number}`,
          allowDownload,
          requirePasscode,
          passcodeHash,
          maxViews,
          expiresAt,
          user?.id || null,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata)
         VALUES ($1::uuid, $2, $3, 'AGREEMENT_SHARE_LINK_CREATED', 'agreement', $4, $5::uuid, $6::jsonb)`,
        [
          user?.id || null,
          user?.email || 'unknown',
          user?.role || 'Member',
          agreementId,
          tenantId,
          JSON.stringify({
            link_id: res.rows[0].id,
            allow_download: allowDownload,
            require_passcode: requirePasscode,
            max_views: maxViews,
            expires_at: expiresAt,
          }),
        ],
      );

      return res.rows[0];
    });

    const baseUrl = (origin || 'https://www.gsign.in').replace(/\/+$/, '');
    return {
      ...link,
      share_token: rawToken,
      share_url: `${baseUrl}/?shared_agreement=${rawToken}`,
    };
  }

  async listShareLinks(tenantId: string, agreementId: string, origin?: string) {
    const baseUrl = (origin || 'https://www.gsign.in').replace(/\/+$/, '');
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, tenant_id, agreement_id, token_encrypted, label, allow_download,
                require_passcode, max_views, view_count, expires_at, revoked_at,
                created_at, last_accessed_at
         FROM agreement_share_links
         WHERE tenant_id = $1::uuid AND agreement_id = $2::uuid
         ORDER BY created_at DESC`,
        [tenantId, agreementId],
      );
      return res.rows.map((row) => ({
        ...row,
        share_url: row.token_encrypted ? `${baseUrl}/?shared_agreement=${row.token_encrypted}` : null,
      }));
    });
  }

  async revokeShareLink(
    tenantId: string,
    user: { id?: string; email?: string; role?: string },
    linkId: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE agreement_share_links
         SET revoked_at = NOW(), revoked_by = $3::uuid
         WHERE tenant_id = $1::uuid AND id = $2::uuid AND revoked_at IS NULL
         RETURNING id, agreement_id, revoked_at`,
        [tenantId, linkId, user?.id || null],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Active share link not found.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata)
         VALUES ($1::uuid, $2, $3, 'AGREEMENT_SHARE_LINK_REVOKED', 'agreement', $4, $5::uuid, $6::jsonb)`,
        [
          user?.id || null,
          user?.email || 'unknown',
          user?.role || 'Member',
          res.rows[0].agreement_id,
          tenantId,
          JSON.stringify({ link_id: linkId }),
        ],
      );
      return res.rows[0];
    });
  }

  async emailCompletedAgreement(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string; role?: string },
    agreementId: string,
    input: {
      recipient_email: string;
      recipient_name?: string;
      message?: string;
      expires_in_hours?: number;
      allow_download?: boolean;
    },
    origin?: string,
  ) {
    const recipientEmail = input.recipient_email?.trim().toLowerCase();
    if (!recipientEmail || !recipientEmail.includes('@')) {
      throw new BadRequestException('Valid recipient_email is required.');
    }

    const created = await this.createShareLink(
      tenantId,
      user,
      agreementId,
      {
        label: `Emailed to ${recipientEmail}`,
        allow_download: input.allow_download !== false,
        expires_in_hours: input.expires_in_hours || 168,
      },
      origin,
    );

    const meta = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const agRes = await client.query(
        `SELECT a.template_type, a.department, a.agreement_number, t.name AS company_name
         FROM agreements a
         JOIN tenants t ON t.id = a.tenant_id
         WHERE a.tenant_id = $1::uuid AND a.id = $2::uuid
         LIMIT 1`,
        [tenantId, agreementId],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata)
         VALUES ($1::uuid, $2, $3, 'AGREEMENT_COMPLETED_EMAILED', 'agreement', $4, $5::uuid, $6::jsonb)`,
        [
          user?.id || null,
          user?.email || 'unknown',
          user?.role || 'Member',
          agreementId,
          tenantId,
          JSON.stringify({ recipient_email: recipientEmail, link_id: created.id }),
        ],
      );
      return agRes.rows[0];
    });

    await this.emailService.sendNotification({
      tenantId,
      template: 'completed_agreement_shared',
      to: recipientEmail,
      payload: {
        recipientName: input.recipient_name?.trim() || recipientEmail,
        senderName: user?.fullName || user?.email || 'GSIGN User',
        companyName: meta?.company_name || 'GSIGN Workspace',
        agreementTitle: meta?.template_type
          ? `${meta.template_type}${meta?.department ? ` (${meta.department})` : ''}`
          : 'Completed Agreement',
        agreementNumber: meta?.agreement_number || '',
        shareUrl: created.share_url,
        message: input.message?.trim() || undefined,
        expiresAtText: created.expires_at
          ? new Date(created.expires_at).toLocaleString('en-IN')
          : undefined,
      },
    });

    return {
      sent: true,
      recipient_email: recipientEmail,
      share_link: created,
    };
  }

  private async resolveActiveLink(token: string, passcode?: string) {
    if (!token || token.length < 16) {
      throw new NotFoundException('Invalid share link.');
    }
    const tokenHash = this.hashToken(token);
    const link = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT * FROM agreement_share_links WHERE token_hash = $1 LIMIT 1`,
        [tokenHash],
      );
      return res.rows[0] || null;
    });
    if (!link) {
      throw new NotFoundException('Share link not found.');
    }
    if (link.revoked_at) {
      throw new GoneException('This share link has been revoked.');
    }
    if (link.expires_at && new Date(link.expires_at) < new Date()) {
      throw new GoneException('This share link has expired.');
    }
    if (link.max_views && link.view_count >= link.max_views) {
      throw new GoneException('This share link has reached its maximum view limit.');
    }
    if (link.require_passcode) {
      if (!passcode) {
        return { link, passcodeRequired: true };
      }
      if (!this.verifyPasscode(passcode, link.passcode_hash)) {
        throw new UnauthorizedException('Incorrect passcode for shared agreement.');
      }
    }
    return { link, passcodeRequired: false };
  }

  async getPublicSharedAgreement(token: string, passcode?: string) {
    const { link, passcodeRequired } = await this.resolveActiveLink(token, passcode);
    if (passcodeRequired) {
      return {
        passcode_required: true,
        label: link.label,
      };
    }

    return this.db.executeWithTenantContext(link.tenant_id, async (client) => {
      await client.query(
        `UPDATE agreement_share_links
         SET view_count = view_count + 1, last_accessed_at = NOW()
         WHERE id = $1::uuid`,
        [link.id],
      );

      const agRes = await client.query(
        `SELECT a.id, a.agreement_number, a.template_type, a.department, a.status, a.content,
                a.offer_details, a.document_hash, a.completed_at, a.created_at,
                t.name AS company_name
         FROM agreements a
         JOIN tenants t ON t.id = a.tenant_id
         WHERE a.tenant_id = $1::uuid AND a.id = $2::uuid
         LIMIT 1`,
        [link.tenant_id, link.agreement_id],
      );
      if (agRes.rows.length === 0) {
        throw new NotFoundException('Shared agreement no longer exists.');
      }
      const agRow = agRes.rows[0];
      const agreementPayload = {
        ...agRow,
        title: `${agRow.template_type || 'Agreement'}${agRow.department ? ` (${agRow.department})` : ''}`,
        category: agRow.department || 'General',
      };

      const sigsRes = await client.query(
        `SELECT rec.name AS signer_name,
                rec.email AS signer_email,
                rec.sign_method AS signature_type,
                sr.signed_at,
                sc.certificate_number AS certificate_id
         FROM signature_records sr
         JOIN signing_recipients rec ON rec.id = sr.recipient_id
         LEFT JOIN signing_certificates sc ON sc.agreement_id = sr.agreement_id
         WHERE sr.agreement_id = $1::uuid
         ORDER BY sr.signed_at ASC`,
        [link.agreement_id],
      ).catch(() => ({ rows: [] }));

      const auditRes = await client.query(
        `SELECT action, actor_email, created_at
         FROM audit_logs
         WHERE tenant_id = $1::uuid AND target_id = $2
         ORDER BY created_at ASC
         LIMIT 50`,
        [link.tenant_id, link.agreement_id],
      ).catch(() => ({ rows: [] }));

      return {
        passcode_required: false,
        allow_download: link.allow_download,
        expires_at: link.expires_at,
        agreement: agreementPayload,
        signatures: sigsRes.rows,
        audit_trail: auditRes.rows,
      };
    });
  }

  async downloadPublicSharedPdf(token: string, passcode?: string) {
    const { link, passcodeRequired } = await this.resolveActiveLink(token, passcode);
    if (passcodeRequired) {
      throw new UnauthorizedException('Passcode required to download this agreement.');
    }
    if (!link.allow_download) {
      throw new ForbiddenException('Download is disabled for this share link.');
    }

    return this.db.executeWithTenantContext(link.tenant_id, async (client) => {
      const docRes = await client.query(
        `SELECT dv.storage_provider, dv.storage_bucket, dv.storage_key, dv.file_name, dv.mime_type, dv.sha256_hash
         FROM documents d
         JOIN document_versions dv ON dv.document_id = d.id
         WHERE d.tenant_id = $1::uuid AND d.agreement_id = $2::uuid
         ORDER BY dv.version_number DESC
         LIMIT 1`,
        [link.tenant_id, link.agreement_id],
      ).catch(() => ({ rows: [] }));

      if (docRes.rows.length > 0 && docRes.rows[0].storage_key) {
        const dv = docRes.rows[0];
        const buffer = await this.storage.getPrivateObjectBuffer(
          dv.storage_provider,
          dv.storage_bucket,
          dv.storage_key,
        );
        return {
          buffer,
          fileName: dv.file_name || 'completed-agreement.pdf',
          mimeType: dv.mime_type || 'application/pdf',
          sha256Hash: dv.sha256_hash || '',
        };
      }

      const agRes = await client.query(
        `SELECT a.*, t.name AS company_name
         FROM agreements a
         JOIN tenants t ON t.id = a.tenant_id
         WHERE a.tenant_id = $1::uuid AND a.id = $2::uuid
         LIMIT 1`,
        [link.tenant_id, link.agreement_id],
      );
      if (agRes.rows.length === 0) {
        throw new NotFoundException('Agreement not found.');
      }
      const ag = agRes.rows[0];
      const buffer = await this.pdfGenerator.generateAgreementPdf({
        agreement: ag,
        tenantName: ag.company_name || 'GSIGN',
      });
      return {
        buffer,
        fileName: `${ag.agreement_number || 'agreement'}-completed.pdf`,
        mimeType: 'application/pdf',
        sha256Hash: ag.document_hash || crypto.createHash('sha256').update(buffer).digest('hex'),
      };
    });
  }
}
