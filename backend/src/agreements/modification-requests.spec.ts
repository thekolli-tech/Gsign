import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as crypto from 'crypto';
import { Client } from 'pg';
import { AppModule } from '../app.module';
import { verifySafeIntegrationTarget } from '../database/test-db-guard';
import { EmailService } from '../notifications/email.service';
import { SigningService } from '../signing/signing.service';
import { ModificationRequestsService } from './modification-requests.service';

describe('Client Modification Requests (Pre-Signing Corrections) & Versioning', () => {
  let moduleRef: TestingModule;
  let modService: ModificationRequestsService;
  let signingService: SigningService;
  let emailService: EmailService;
  let adminClient: Client;

  let tenantAId: string;
  let tenantBId: string;
  let ownerAId: string;
  let ownerBId: string;
  let agreementId: string;
  let signingToken: string;

  beforeAll(async () => {
    const { adminDbUrl } = await verifySafeIntegrationTarget();
    adminClient = new Client({ connectionString: adminDbUrl });
    await adminClient.connect();

    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    modService = moduleRef.get<ModificationRequestsService>(ModificationRequestsService);
    signingService = moduleRef.get<SigningService>(SigningService);
    emailService = moduleRef.get<EmailService>(EmailService);

    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const tA = await adminClient.query(
      `INSERT INTO tenants (name, slug, contact_email, contact_phone, status)
       VALUES ($1, $2, $3, '+91 91111 11111', 'Active') RETURNING id`,
      [`Mod Tenant A ${runId}`, `mod-a-${runId}`, `mod-a-${runId}@example.com`],
    );
    tenantAId = tA.rows[0].id;

    const tB = await adminClient.query(
      `INSERT INTO tenants (name, slug, contact_email, contact_phone, status)
       VALUES ($1, $2, $3, '+91 92222 22222', 'Active') RETURNING id`,
      [`Mod Tenant B ${runId}`, `mod-b-${runId}`, `mod-b-${runId}@example.com`],
    );
    tenantBId = tB.rows[0].id;

    const uA = await adminClient.query(
      `INSERT INTO users (email, password_hash, full_name, is_super_admin)
       VALUES ($1, 'hash', 'Owner Alpha', false) RETURNING id`,
      [`owner-a-${runId}@example.com`],
    );
    ownerAId = uA.rows[0].id;

    const uB = await adminClient.query(
      `INSERT INTO users (email, password_hash, full_name, is_super_admin)
       VALUES ($1, 'hash', 'Owner Beta', false) RETURNING id`,
      [`owner-b-${runId}@example.com`],
    );
    ownerBId = uB.rows[0].id;

    const adminRole = await adminClient.query(`SELECT id FROM roles WHERE name = 'Company Admin' LIMIT 1`);
    const roleId = adminRole.rows[0].id;

    await adminClient.query(
      `INSERT INTO tenant_memberships (tenant_id, user_id, role_id, status) VALUES
       ($1::uuid, $2::uuid, $3::uuid, 'Active'),
       ($4::uuid, $5::uuid, $3::uuid, 'Active')`,
      [tenantAId, ownerAId, roleId, tenantBId, ownerBId],
    );

    const initialContent = 'Offer Letter v1: Salary INR 10,00,000 per annum. Joining Date: 10 Jan 2027.';
    const initialHash = crypto.createHash('sha256').update(initialContent, 'utf8').digest('hex');

    const agrRes = await adminClient.query(
      `INSERT INTO agreements
       (agreement_number, tenant_id, created_by, recipient_name, recipient_email, template_type, department, status, fee_amount, period, content, document_hash, sign_method, current_version)
       VALUES ($1, $2::uuid, $3::uuid, 'Client Signer', 'client@example.com', 'Offer Letter', 'HR', 'Awaiting signature', 0, '12 months', $4, $5, 'basic_drawn', 1)
       RETURNING id`,
      [`AGR-MOD-${runId}`, tenantAId, ownerAId, initialContent, initialHash],
    );
    agreementId = agrRes.rows[0].id;

    const srRes = await adminClient.query(
      `INSERT INTO signing_requests (tenant_id, agreement_id, created_by, sequential, status, expires_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, false, 'ACTIVE', NOW() + INTERVAL '7 days')
       RETURNING id`,
      [tenantAId, agreementId, ownerAId],
    );

    signingToken = `tok_mod_${runId}`;
    const tokenHash = crypto.createHash('sha256').update(signingToken).digest('hex');

    await adminClient.query(
      `INSERT INTO signing_recipients
       (tenant_id, signing_request_id, agreement_id, name, email, signing_order, is_required, sign_method, recipient_role, token_hash, token_expires_at, otp_verified_at, status, last_reviewed_version)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'Client Signer', 'client@example.com', 1, true, 'basic_drawn', 'SIGNER', $4, NOW() + INTERVAL '7 days', NOW(), 'VIEWED', 1)`,
      [tenantAId, srRes.rows[0].id, agreementId, tokenHash],
    );
  });

  afterAll(async () => {
    if (adminClient) {
      if (tenantAId) await adminClient.query(`DELETE FROM tenants WHERE id = $1::uuid`, [tenantAId]);
      if (tenantBId) await adminClient.query(`DELETE FROM tenants WHERE id = $1::uuid`, [tenantBId]);
      if (ownerAId) await adminClient.query(`DELETE FROM users WHERE id = $1::uuid`, [ownerAId]);
      if (ownerBId) await adminClient.query(`DELETE FROM users WHERE id = $1::uuid`, [ownerBId]);
      await adminClient.end();
    }
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  it('supports pre-signing modification request, owner approval with version preservation, outdated-version signing block, re-review, and post-signing lock', async () => {
    const sendSpy = jest
      .spyOn(emailService, 'sendNotification')
      .mockResolvedValue({ delivered: true, outboxId: 'mock', status: 'SENT' } as any);

    try {
      // 1. Recipient submits structured modification request with supporting attachment
      const createdReq = await signingService.submitModificationRequest(
        signingToken,
        {
          field_or_section: 'Compensation & Joining Date',
          current_value: 'INR 10,00,000 / 10 Jan 2027',
          requested_value: 'INR 12,00,000 / 15 Jan 2027',
          reason: 'Updated per final HR negotiation.',
        },
        {
          originalname: 'offer-revision-notes.txt',
          mimetype: 'text/plain',
          size: 20,
          buffer: Buffer.from('Approved revision note'),
        },
      );
      expect(createdReq.status).toBe('pending');
      expect(createdReq.attachment_name).toBe('offer-revision-notes.txt');
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({ template: 'agreement_modification_update' }),
      );

      // 1b. Duplicate identical pending request is rejected
      await expect(
        signingService.submitModificationRequest(signingToken, {
          field_or_section: 'Compensation & Joining Date',
          current_value: 'INR 10,00,000 / 10 Jan 2027',
          requested_value: 'INR 12,00,000 / 15 Jan 2027',
          reason: 'Duplicate submit',
        }),
      ).rejects.toThrow(ConflictException);

      // 1c. Second distinct request for Approve Only + Reject test
      const secondReq = await signingService.submitModificationRequest(signingToken, {
        field_or_section: 'Notice Period',
        current_value: '60 days',
        requested_value: '30 days',
        reason: 'Standardize notice period',
      });
      await expect(
        modService.rejectRequest(
          tenantAId,
          { id: ownerAId, email: 'owner@alpha.test' },
          agreementId,
          secondReq.id,
          { reason: 'no' },
        ),
      ).rejects.toThrow(BadRequestException);
      const rejectedReq = await modService.rejectRequest(
        tenantAId,
        { id: ownerAId, email: 'owner@alpha.test', fullName: 'Owner Alpha' },
        agreementId,
        secondReq.id,
        { reason: 'Company policy requires 60 days notice.' },
      );
      expect(rejectedReq.status).toBe('rejected');

      // 2. Owner dashboard sees the pending modification request
      const pendingList = await modService.listTenantPendingRequests(tenantAId);
      expect(pendingList.some((r: any) => r.id === createdReq.id)).toBe(true);

      // 3. Cross-tenant isolation: Tenant B cannot access or approve Tenant A's modification request
      await expect(modService.listForAgreement(tenantBId, agreementId)).rejects.toThrow(NotFoundException);
      await expect(
        modService.approveRequest(
          tenantBId,
          { id: ownerBId, email: 'b@test.com' },
          agreementId,
          createdReq.id,
          { apply_correction: true },
        ),
      ).rejects.toThrow(NotFoundException);

      // 4. Owner approves & applies correction -> preserves v1, bumps agreement to v2
      const updatedContent = 'Offer Letter v2: Salary INR 12,00,000 per annum. Joining Date: 15 Jan 2027.';
      const approved = await modService.approveRequest(
        tenantAId,
        { id: ownerAId, email: 'owner@alpha.test', fullName: 'Owner Alpha', role: 'Company Admin' },
        agreementId,
        createdReq.id,
        {
          owner_response: 'Updated salary and joining date as agreed.',
          apply_correction: true,
          updated_content: updatedContent,
        },
      );
      expect(approved.request.status).toBe('applied');
      expect(approved.request.applied_version).toBe(2);
      expect(approved.agreement.current_version).toBe(2);

      // Repeated approval or rejecting an already applied request is blocked
      await expect(
        modService.approveRequest(
          tenantAId,
          { id: ownerAId, email: 'owner@alpha.test' },
          agreementId,
          createdReq.id,
          { apply_correction: true, updated_content: 'Another edit' },
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        modService.rejectRequest(
          tenantAId,
          { id: ownerAId, email: 'owner@alpha.test' },
          agreementId,
          createdReq.id,
          { reason: 'Late reject' },
        ),
      ).rejects.toThrow(ConflictException);

      // Verify v1 is preserved immutably in agreement_versions
      const history = await modService.listForAgreement(tenantAId, agreementId);
      expect(history.current_version).toBe(2);
      expect(history.versions).toHaveLength(1);
      expect(history.versions[0].version_number).toBe(1);
      expect(history.versions[0].content).toContain('10,00,000');

      // 5. Portal now requires version review before signing
      const portalBeforeReview = await signingService.getPortalByToken(signingToken);
      expect(portalBeforeReview.requires_version_review).toBe(true);
      expect(portalBeforeReview.agreement.current_version).toBe(2);

      // Signing without agreement_version when current_version > 1 is blocked
      await expect(
        signingService.submitSignature(signingToken, {
          signature_data_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          consent_accepted: true,
          consent_text: 'I consent',
        }),
      ).rejects.toThrow(ConflictException);

      // Signing outdated v1 is blocked with ConflictException
      await expect(
        signingService.submitSignature(signingToken, {
          signature_data_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          consent_accepted: true,
          consent_text: 'I consent',
          agreement_version: 1,
        }),
      ).rejects.toThrow(ConflictException);

      // Signing v2 before acknowledging review is blocked with BadRequestException
      await expect(
        signingService.submitSignature(signingToken, {
          signature_data_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          consent_accepted: true,
          consent_text: 'I consent',
          agreement_version: 2,
        }),
      ).rejects.toThrow(BadRequestException);

      // 6. Recipient acknowledges v2 review -> can now sign v2
      await signingService.reviewUpdatedVersion(signingToken, 2);
      const portalAfterReview = await signingService.getPortalByToken(signingToken);
      expect(portalAfterReview.requires_version_review).toBe(false);

      const signRes = await signingService.submitSignature(signingToken, {
        signature_data_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        consent_accepted: true,
        consent_text: 'I consent to v2',
        agreement_version: 2,
      });
      expect(signRes.signed).toBe(true);

      // 7. Post-signing modifications are blocked
      await expect(
        signingService.submitModificationRequest(signingToken, {
          field_or_section: 'Post-sign edit',
          requested_value: 'Something else',
          reason: 'Late change',
        }),
      ).rejects.toThrow(ConflictException);
    } finally {
      sendSpy.mockRestore();
    }
  });
});
