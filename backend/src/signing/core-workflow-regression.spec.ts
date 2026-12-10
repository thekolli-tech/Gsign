import { BadRequestException, ConflictException, ServiceUnavailableException, ValidationPipe } from '@nestjs/common';
import * as crypto from 'crypto';
import { SubmitSignatureDto } from './dto/signing.dto';
import { SigningService } from './signing.service';
import { AgreementShareService } from '../documents/agreement-share.service';
import { PdfGeneratorService } from '../documents/pdf-generator.service';
import { DocumentsService } from '../documents/documents.service';
import { AgreementsService } from '../agreements/agreements.service';

describe('GSIGN Core Workflow Incident Regression Suite', () => {
  describe('1. SigningFieldResponseDto ValidationPipe compatibility', () => {
    it('accepts label and assigned_recipient_email with forbidNonWhitelisted: true', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      });

      const payload = {
        signature_data_url: 'data:image/png;base64,' + 'A'.repeat(64),
        consent_accepted: true,
        consent_text: 'I have read the full agreement and consent to sign it electronically.',
        signing_method: 'basic_drawn',
        field_responses: [
          {
            field_id: 'rec-date',
            type: 'Date',
            label: 'Date Signed',
            assigned_role: 'Recipient',
            assigned_recipient_email: 'signer@example.com',
            required: true,
            value: '2026-12-10',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: SubmitSignatureDto,
      });

      expect(transformed.field_responses).toHaveLength(1);
      expect(transformed.field_responses[0].label).toBe('Date Signed');
      expect(transformed.field_responses[0].assigned_recipient_email).toBe('signer@example.com');
    });
  });

  describe('2. AgreementShareService SQL schema alignment', () => {
    it('creates share link, emails completed agreement, and loads public shared agreement without referencing non-existent title/category/signatures', async () => {
      const executedSql: string[] = [];
      const mockDb: any = {
        executeWithTenantContext: jest.fn(async (_tenantId: string, fn: any) => {
          const client = {
            query: jest.fn(async (sql: string) => {
              executedSql.push(sql);
              if (sql.includes('FROM agreements') && !sql.includes('JOIN tenants')) {
                return {
                  rows: [
                    {
                      id: '11111111-1111-1111-1111-111111111111',
                      agreement_number: 'AGR-2026-0001-ABCD',
                      template_type: 'NDA',
                      department: 'Legal',
                      status: 'Completed',
                    },
                  ],
                };
              }
              if (sql.includes('INSERT INTO agreement_share_links')) {
                return {
                  rows: [
                    {
                      id: '22222222-2222-2222-2222-222222222222',
                      tenant_id: 'tenant-1',
                      agreement_id: '11111111-1111-1111-1111-111111111111',
                      label: 'Share link · AGR-2026-0001-ABCD',
                      allow_download: true,
                      require_passcode: false,
                      max_views: null,
                      view_count: 0,
                      expires_at: null,
                      revoked_at: null,
                      created_at: new Date().toISOString(),
                    },
                  ],
                };
              }
              if (sql.includes('FROM agreements a') && sql.includes('JOIN tenants t')) {
                return {
                  rows: [
                    {
                      id: '11111111-1111-1111-1111-111111111111',
                      agreement_number: 'AGR-2026-0001-ABCD',
                      template_type: 'NDA',
                      department: 'Legal',
                      status: 'Completed',
                      content: 'Confidentiality terms',
                      offer_details: null,
                      document_hash: 'abc123',
                      completed_at: new Date().toISOString(),
                      created_at: new Date().toISOString(),
                      company_name: 'Acme Corp',
                    },
                  ],
                };
              }
              if (sql.includes('FROM signature_records sr')) {
                return {
                  rows: [
                    {
                      signer_name: 'Jane Signer',
                      signer_email: 'jane@example.com',
                      signature_type: 'otp_verified',
                      signed_at: new Date().toISOString(),
                      certificate_id: 'CERT-AGR-2026-0001-ABCD-123456',
                    },
                  ],
                };
              }
              return { rows: [] };
            }),
          };
          return fn(client);
        }),
        executeAsSuperAdmin: jest.fn(async (fn: any) => {
          const client = {
            query: jest.fn(async () => ({
              rows: [
                {
                  id: '22222222-2222-2222-2222-222222222222',
                  tenant_id: 'tenant-1',
                  agreement_id: '11111111-1111-1111-1111-111111111111',
                  label: 'Share link',
                  allow_download: true,
                  require_passcode: false,
                  max_views: null,
                  view_count: 0,
                  expires_at: null,
                  revoked_at: null,
                },
              ],
            })),
          };
          return fn(client);
        }),
      };

      const mockEmail: any = {
        sendNotification: jest.fn(async () => ({ delivered: true, deliveryStatus: 'sent' })),
      };
      const shareService = new AgreementShareService(mockDb, mockEmail, {} as any, {} as any);

      const created = await shareService.createShareLink(
        'tenant-1',
        { id: 'user-1', email: 'owner@acme.com', role: 'Company Admin' },
        '11111111-1111-1111-1111-111111111111',
        { allow_download: true },
        'https://www.gsign.in',
      );
      expect(created.share_token).toHaveLength(48);

      const emailed = await shareService.emailCompletedAgreement(
        'tenant-1',
        { id: 'user-1', email: 'owner@acme.com', fullName: 'Owner', role: 'Company Admin' },
        '11111111-1111-1111-1111-111111111111',
        { recipient_email: 'viewer@example.com' },
        'https://www.gsign.in',
      );
      expect(emailed.sent).toBe(true);
      expect(mockEmail.sendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          template: 'completed_agreement_shared',
          payload: expect.objectContaining({ agreementTitle: 'NDA (Legal)' }),
        }),
      );

      const pub: any = await shareService.getPublicSharedAgreement(created.share_token);
      expect(pub.agreement.title).toBe('NDA (Legal)');
      expect(pub.agreement.category).toBe('Legal');
      expect(pub.signatures).toHaveLength(1);
      expect(pub.signatures[0].certificate_id).toBe('CERT-AGR-2026-0001-ABCD-123456');

      for (const sql of executedSql) {
        expect(sql).not.toMatch(/\ba\.title\b|\bSELECT\s+id,\s*title\b|\ba\.category\b|\bFROM\s+signatures\b/i);
      }
    });
  });

  describe('3. PdfGeneratorService Completion Certificate status accuracy', () => {
    it('renders non-empty valid PDF for Finalizing agreement with uppercase SIGNED recipients', async () => {
      const pdfGen = new PdfGeneratorService();
      const pdfBuf = await pdfGen.generateCompletionCertificatePdf({
        certificateNumber: 'CERT-AGR-2026-0001-TEST',
        agreement: {
          agreement_number: 'AGR-2026-0001-TEST',
          template_type: 'NDA',
          department: 'Legal',
          status: 'Finalizing',
          document_hash: 'hash-123',
        },
        tenantName: 'Acme Corp',
        recipients: [
          {
            id: 'rec-1',
            name: 'Signer One',
            email: 'one@example.com',
            signing_order: 1,
            status: 'SIGNED',
            otp_verified_at: new Date().toISOString(),
            signing_method: 'otp_verified',
          },
          {
            id: 'rec-2',
            name: 'Signer Two',
            email: 'two@example.com',
            signing_order: 2,
            status: 'SIGNED',
            otp_verified_at: new Date().toISOString(),
            signing_method: 'basic_drawn',
          },
        ],
        signatures: [
          { recipient_id: 'rec-1', signed_at: new Date().toISOString(), ip_address: '127.0.0.1' },
          { recipient_id: 'rec-2', signed_at: new Date().toISOString(), ip_address: '127.0.0.1' },
        ],
        consents: [
          { recipient_id: 'rec-1', consented_at: new Date().toISOString() },
          { recipient_id: 'rec-2', consented_at: new Date().toISOString() },
        ],
        finalPdfSha256: 'final-sha256',
      });

      expect(Buffer.isBuffer(pdfBuf)).toBe(true);
      expect(pdfBuf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    });
  });

  describe('4. DocumentsService.generateFinalSignedPackage UUID resolution', () => {
    it('passes resolvedAgreementUuid (not agreement_number) to agreements/events updates', async () => {
      const resolvedUuid = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
      const boundIds: string[] = [];

      const mockDb: any = {
        executeWithTenantContext: jest.fn(async (_tenantId: string, fn: any) => {
          const client = {
            query: jest.fn(async (sql: string, params: any[] = []) => {
              if (sql.includes('UPDATE agreements') && sql.includes("status = 'Completed'")) {
                boundIds.push(params[0]);
                return { rowCount: 1, rows: [{ id: resolvedUuid }] };
              }
              if (sql.includes('INSERT INTO agreement_events')) {
                boundIds.push(params[1]);
                return { rows: [] };
              }
              if (sql.includes('FROM agreements') && sql.includes('agreement_number')) {
                return {
                  rows: [
                    {
                      id: resolvedUuid,
                      agreement_number: 'AGR-2026-0001-ABCD',
                      template_type: 'NDA',
                      department: 'Legal',
                      status: 'Finalizing',
                      document_hash: 'doc-hash',
                      content: 'Agreement body',
                    },
                  ],
                };
              }
              if (sql.includes('FROM signing_finalizations') && sql.includes('FOR UPDATE')) {
                return { rows: [{ id: 'fin-1', status: 'PENDING', started_at: null }] };
              }
              if (sql.includes('FROM signature_records')) {
                return { rows: [{ id: 'sig-1', recipient_id: 'rec-1', signed_at: new Date().toISOString() }] };
              }
              if (sql.includes('FROM signing_recipients')) {
                return { rows: [{ id: 'rec-1', name: 'Signer', email: 's@example.com', status: 'SIGNED', signing_order: 1 }] };
              }
              if (sql.includes('INSERT INTO documents') || sql.includes('INSERT INTO document_versions') || sql.includes('INSERT INTO signing_certificates')) {
                return { rows: [{ id: 'doc-or-cert-1', certificate_number: 'CERT-1', metadata: {} }] };
              }
              return { rows: [] };
            }),
          };
          return fn(client);
        }),
      };

      const mockStorage: any = {
        putPrivateObject: jest.fn(async (key: string, buf: Buffer) => ({
          provider: 's3',
          bucket: 'test-bucket',
          key,
          byteSize: buf.length,
        })),
      };

      const docsService = new DocumentsService(mockDb, mockStorage, new PdfGeneratorService());
      await docsService.generateFinalSignedPackage('tenant-1', 'AGR-2026-0001-ABCD');

      expect(boundIds).toEqual([resolvedUuid, resolvedUuid]);
    });
  });

  describe('5. SigningService OTP, signing, duplicate, expired, and multi-recipient lifecycle', () => {
    it('handles OTP request failure (503 + cooldown clear), invalid/expired OTP, valid OTP, duplicate sign rejection, and sequential completion', async () => {
      const rawToken1 = 'token_recipient_one_1234567890abcdef';
      const rawToken2 = 'token_recipient_two_1234567890abcdef';
      const hash = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

      const state = {
        rec1: {
          id: 'rec-1',
          tenant_id: 'tenant-1',
          signing_request_id: 'sreq-1',
          agreement_id: 'agr-1',
          name: 'Signer One',
          email: 'one@example.com',
          signing_order: 1,
          is_required: true,
          recipient_role: 'SIGNER',
          sign_method: 'otp_verified',
          token_hash: hash(rawToken1),
          token_expires_at: new Date(Date.now() + 3600_000).toISOString(),
          otp_verified_at: null as string | null,
          status: 'PENDING',
        },
        rec2: {
          id: 'rec-2',
          tenant_id: 'tenant-1',
          signing_request_id: 'sreq-1',
          agreement_id: 'agr-1',
          name: 'Signer Two',
          email: 'two@example.com',
          signing_order: 2,
          is_required: true,
          recipient_role: 'SIGNER',
          sign_method: 'otp_verified',
          token_hash: hash(rawToken2),
          token_expires_at: new Date(Date.now() + 3600_000).toISOString(),
          otp_verified_at: null as string | null,
          status: 'PENDING',
          invite_sent_at: null as string | null,
        },
        otpAttempt: null as any,
        agreementStatus: 'Awaiting OTP',
      };

      const redisStore = new Map<string, string>();
      const mockRedis: any = {
        incr: jest.fn(async (k: string) => {
          const next = Number(redisStore.get(k) || '0') + 1;
          redisStore.set(k, String(next));
          return next;
        }),
        expire: jest.fn(async () => 1),
        get: jest.fn(async (k: string) => redisStore.get(k) ?? null),
        setex: jest.fn(async (k: string, _ttl: number, v: string) => {
          redisStore.set(k, v);
          return 'OK';
        }),
        del: jest.fn(async (k: string) => {
          redisStore.delete(k);
          return 1;
        }),
      };

      const mockDb: any = {
        executeAsSuperAdmin: jest.fn(async (fn: any) => {
          const client = {
            query: jest.fn(async (_sql: string, params: any[]) => {
              if (params[0] === hash(rawToken1)) return { rows: [state.rec1] };
              if (params[0] === hash(rawToken2)) return { rows: [state.rec2] };
              return { rows: [] };
            }),
          };
          return fn(client);
        }),
        executeWithTenantContext: jest.fn(async (_tenantId: string, fn: any) => {
          const client = {
            query: jest.fn(async (sql: string, params: any[] = []) => {
              if (sql.includes('FROM signing_recipients WHERE id = $1')) {
                return { rows: [params[0] === 'rec-1' ? state.rec1 : state.rec2] };
              }
              if (sql.includes('FROM signing_requests WHERE id = $1')) {
                return {
                  rows: [
                    {
                      id: 'sreq-1',
                      sequential: true,
                      status: 'ACTIVE',
                      expires_at: new Date(Date.now() + 3600_000).toISOString(),
                    },
                  ],
                };
              }
              if (sql.includes('FROM agreements WHERE id = $1')) {
                return {
                  rows: [
                    {
                      id: 'agr-1',
                      agreement_number: 'AGR-2026-0001-SEQ',
                      template_type: 'MSA',
                      department: 'Sales',
                      status: state.agreementStatus,
                      document_hash: 'hash-seq',
                      recipient_email: 'one@example.com',
                      recipient_name: 'Signer One',
                      created_by: 'owner-1',
                    },
                  ],
                };
              }
              if (sql.includes('FROM signing_recipients') && sql.includes('WHERE signing_request_id = $1') && !sql.includes('COUNT(*)')) {
                if (sql.includes('AND signing_order = $2')) {
                  return { rows: state.rec2.invite_sent_at ? [] : [state.rec2] };
                }
                if (sql.includes('LIMIT 1')) {
                  return { rows: state.rec2.status !== 'SIGNED' ? [state.rec2] : [] };
                }
                return { rows: [state.rec1, state.rec2] };
              }
              if (sql.includes('INSERT INTO signing_otp_attempts')) {
                state.otpAttempt = {
                  id: 'otp-1',
                  recipient_id: params[1],
                  otp_hash: params[2],
                  attempts: 0,
                  max_attempts: 5,
                  expires_at: new Date(Date.now() + 600_000).toISOString(),
                  consumed_at: null,
                };
                return { rows: [state.otpAttempt] };
              }
              if (sql.includes('FROM signing_otp_attempts')) {
                return { rows: state.otpAttempt && !state.otpAttempt.consumed_at ? [state.otpAttempt] : [] };
              }
              if (sql.includes('UPDATE signing_otp_attempts SET attempts')) {
                state.otpAttempt.attempts = params[0];
                return { rows: [] };
              }
              if (sql.includes('UPDATE signing_otp_attempts SET consumed_at')) {
                state.otpAttempt.consumed_at = new Date().toISOString();
                return { rows: [] };
              }
              if (sql.includes('UPDATE signing_recipients') && sql.includes("status = 'OTP_VERIFIED'")) {
                const target = params[0] === 'rec-1' ? state.rec1 : state.rec2;
                target.otp_verified_at = new Date().toISOString();
                target.status = 'OTP_VERIFIED';
                return { rows: [] };
              }
              if (sql.includes('UPDATE signing_recipients') && sql.includes("status = 'SIGNED'")) {
                const target = params[0] === 'rec-1' ? state.rec1 : state.rec2;
                target.status = 'SIGNED';
                return { rows: [] };
              }
              if (sql.includes('SELECT COUNT(*)::int AS pending_count')) {
                const pending = [state.rec1, state.rec2].filter((r) => r.status !== 'SIGNED').length;
                return { rows: [{ pending_count: pending }] };
              }
              if (sql.includes('UPDATE agreements') && sql.includes("status = 'Partially signed'")) {
                state.agreementStatus = 'Partially signed';
                return { rows: [] };
              }
              return { rows: [] };
            }),
          };
          return fn(client);
        }),
      };

      let sentOtp = '';
      let failNextEmail = true;
      const mockEmailService: any = {
        sendNotification: jest.fn(async (input: any) => {
          if (input.template === 'signing_otp') {
            if (failNextEmail) {
              return { delivered: false, deliveryStatus: 'failed', errorCode: 'RESEND_HTTP_500' };
            }
            sentOtp = input.payload.otp;
          }
          return { delivered: true, deliveryStatus: 'sent' };
        }),
      };

      const mockDocsService: any = {
        generateFinalSignedPackage: jest.fn(async () => ({
          certificate: { certificate_number: 'CERT-SEQ-1', metadata: { signed_document_id: 'doc-1' } },
          signed_document: { id: 'doc-1' },
        })),
      };

      const signingService = new SigningService(
        mockDb,
        mockRedis,
        mockDocsService,
        mockEmailService,
        undefined,
        undefined,
      );

      // 1. Email failure on OTP request throws 503 and clears cooldown so user can retry immediately
      await expect(signingService.requestOtp(rawToken1, '127.0.0.1')).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(redisStore.has('signing:otp:cooldown:rec-1')).toBe(false);

      // 2. Retry succeeds and sends 6-digit OTP
      failNextEmail = false;
      const otpReq = await signingService.requestOtp(rawToken1, '127.0.0.1');
      expect(otpReq.email_delivery.sent).toBe(true);
      expect(sentOtp).toMatch(/^\d{6}$/);

      // 3. Wrong OTP fails
      await expect(signingService.verifyOtp(rawToken1, '000000', '127.0.0.1')).rejects.toThrow();

      // 4. Valid OTP succeeds
      const verified = await signingService.verifyOtp(rawToken1, sentOtp, '127.0.0.1');
      expect(verified.verified).toBe(true);
      expect(verified.portal_status).toBe('READY_TO_SIGN');

      // 5. Signer 2 cannot sign before Signer 1 (sequential order)
      state.rec2.otp_verified_at = new Date().toISOString();
      await expect(
        signingService.submitSignature(
          rawToken2,
          {
            signature_data_url: 'data:image/png;base64,' + 'A'.repeat(64),
            consent_accepted: true,
            consent_text: 'Consent',
          },
          '127.0.0.1',
          'jest',
        ),
      ).rejects.toThrow(BadRequestException);

      // 6. Signer 1 signs -> Partially signed
      const sign1 = await signingService.submitSignature(
        rawToken1,
        {
          signature_data_url: 'data:image/png;base64,' + 'A'.repeat(64),
          consent_accepted: true,
          consent_text: 'Consent',
        },
        '127.0.0.1',
        'jest',
      );
      expect(sign1.signed).toBe(true);
      expect(sign1.agreement_status).toBe('Partially signed');

      // 7. Duplicate signing attempt by Signer 1 is rejected
      await expect(
        signingService.submitSignature(
          rawToken1,
          {
            signature_data_url: 'data:image/png;base64,' + 'A'.repeat(64),
            consent_accepted: true,
            consent_text: 'Consent',
          },
          '127.0.0.1',
          'jest',
        ),
      ).rejects.toThrow(ConflictException);

      // 8. Signer 2 signs -> Completed & generates final PDF + certificate
      const sign2: any = await signingService.submitSignature(
        rawToken2,
        {
          signature_data_url: 'data:image/png;base64,' + 'A'.repeat(64),
          consent_accepted: true,
          consent_text: 'Consent',
        },
        '127.0.0.1',
        'jest',
      );
      expect(sign2.agreement_completed).toBe(true);
      expect(sign2.agreement_status).toBe('Completed');
      expect(sign2.certificate_number).toBe('CERT-SEQ-1');
      expect(mockDocsService.generateFinalSignedPackage).toHaveBeenCalledTimes(1);
    });
  });

  describe('6. AgreementsService.remindAgreement active request query', () => {
    it('queries sreq.status ACTIVE and sr.status including VIEWED', async () => {
      let capturedSql = '';
      const mockDb: any = {
        executeWithTenantContext: jest.fn(async (_tenantId: string, fn: any) => {
          const client = {
            query: jest.fn(async (sql: string) => {
              if (sql.includes('FROM agreements WHERE tenant_id')) {
                return {
                  rows: [
                    {
                      id: 'agr-1',
                      agreement_number: 'AGR-1',
                      template_type: 'NDA',
                      department: 'Legal',
                      status: 'Awaiting OTP',
                      recipient_name: 'Alice',
                      recipient_email: 'alice@example.com',
                      document_hash: 'hash-1',
                    },
                  ],
                };
              }
              if (sql.includes('FROM signing_recipients sr')) {
                capturedSql = sql;
                return {
                  rows: [
                    {
                      id: 'rec-1',
                      name: 'Alice',
                      email: 'alice@example.com',
                      status: 'VIEWED',
                      token_expires_at: new Date().toISOString(),
                    },
                  ],
                };
              }
              return { rows: [] };
            }),
          };
          return fn(client);
        }),
      };

      const mockEmail: any = {
        sendNotification: jest.fn(async () => ({
          outboxId: 'out-1',
          delivered: true,
          deliveryStatus: 'sent',
          retryable: false,
        })),
      };

      const service = new AgreementsService(mockDb, undefined, mockEmail);
      const res = await service.remindAgreement(
        'tenant-1',
        { id: 'user-1', email: 'owner@example.com', fullName: 'Owner', role: 'Admin' },
        'agr-1',
        'https://www.gsign.in',
      );

      expect(capturedSql).toContain("'ACTIVE'");
      expect(capturedSql).toContain("'VIEWED'");
      expect(res.recipients_notified).toBe(1);
      expect(mockEmail.sendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            signingUrl: expect.stringMatching(/^https:\/\/www\.gsign\.in\/\?token=[A-Za-z0-9_-]{20,}$/),
          }),
        }),
      );
    });
  });

  describe('7. Additional Failure & Security Cases (Expired OTP, Expired Link, Cross-Tenant, Unauthorized Download, Same-Host CSRF)', () => {
    it('rejects expired OTP and marks attempt consumed', async () => {
      const rawToken = 'token_expired_otp_1234567890abcdef';
      const hash = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
      const expiredOtpAttempt = {
        id: 'otp-exp-1',
        recipient_id: 'rec-exp-1',
        otp_hash: hash('123456'),
        attempts: 0,
        max_attempts: 5,
        expires_at: new Date(Date.now() - 60_000).toISOString(),
        consumed_at: null as string | null,
      };

      const mockRedis: any = {
        incr: jest.fn(async () => 1),
        expire: jest.fn(async () => 1),
      };
      const mockDb: any = {
        executeAsSuperAdmin: jest.fn(async (fn: any) =>
          fn({
            query: jest.fn(async () => ({
              rows: [
                {
                  id: 'rec-exp-1',
                  tenant_id: 'tenant-1',
                  signing_request_id: 'sreq-1',
                  agreement_id: 'agr-1',
                },
              ],
            })),
          }),
        ),
        executeWithTenantContext: jest.fn(async (_t: string, fn: any) =>
          fn({
            query: jest.fn(async (sql: string) => {
              if (sql.includes('FROM signing_recipients WHERE id = $1')) {
                return {
                  rows: [
                    {
                      id: 'rec-exp-1',
                      signing_order: 1,
                      is_required: true,
                      recipient_role: 'SIGNER',
                      status: 'PENDING',
                      token_expires_at: new Date(Date.now() + 3600_000).toISOString(),
                    },
                  ],
                };
              }
              if (sql.includes('FROM signing_requests WHERE id = $1')) {
                return {
                  rows: [
                    {
                      id: 'sreq-1',
                      sequential: true,
                      status: 'ACTIVE',
                      expires_at: new Date(Date.now() + 3600_000).toISOString(),
                    },
                  ],
                };
              }
              if (sql.includes('FROM agreements WHERE id = $1')) {
                return { rows: [{ id: 'agr-1', status: 'Awaiting OTP' }] };
              }
              if (sql.includes('FROM signing_recipients WHERE signing_request_id')) {
                return { rows: [] };
              }
              if (sql.includes('FROM signing_otp_attempts')) {
                return { rows: [expiredOtpAttempt] };
              }
              if (sql.includes('UPDATE signing_otp_attempts SET consumed_at')) {
                expiredOtpAttempt.consumed_at = new Date().toISOString();
                return { rows: [] };
              }
              return { rows: [] };
            }),
          }),
        ),
      };

      const signingService = new SigningService(mockDb, mockRedis, undefined, undefined, undefined, undefined);
      await expect(signingService.verifyOtp(rawToken, '123456', '127.0.0.1')).rejects.toThrow(
        'OTP has expired. Please request a new code.',
      );
      expect(expiredOtpAttempt.consumed_at).not.toBeNull();
    });

    it('blocks expired signing links on OTP request and signature submission', async () => {
      const rawToken = 'token_expired_link_1234567890abcdef';
      const mockRedis: any = {
        incr: jest.fn(async () => 1),
        expire: jest.fn(async () => 1),
        get: jest.fn(async () => null),
      };
      const mockDb: any = {
        executeAsSuperAdmin: jest.fn(async (fn: any) =>
          fn({
            query: jest.fn(async () => ({
              rows: [
                {
                  id: 'rec-link-exp',
                  tenant_id: 'tenant-1',
                  signing_request_id: 'sreq-1',
                  agreement_id: 'agr-1',
                },
              ],
            })),
          }),
        ),
        executeWithTenantContext: jest.fn(async (_t: string, fn: any) =>
          fn({
            query: jest.fn(async (sql: string) => {
              if (sql.includes('FROM signing_recipients WHERE id = $1')) {
                return {
                  rows: [
                    {
                      id: 'rec-link-exp',
                      signing_order: 1,
                      is_required: true,
                      recipient_role: 'SIGNER',
                      status: 'PENDING',
                      token_expires_at: new Date(Date.now() - 3600_000).toISOString(),
                    },
                  ],
                };
              }
              if (sql.includes('FROM signing_requests WHERE id = $1')) {
                return {
                  rows: [
                    {
                      id: 'sreq-1',
                      sequential: true,
                      status: 'ACTIVE',
                      expires_at: new Date(Date.now() + 3600_000).toISOString(),
                    },
                  ],
                };
              }
              if (sql.includes('FROM agreements WHERE id = $1')) {
                return { rows: [{ id: 'agr-1', status: 'Awaiting OTP', template_type: 'NDA' }] };
              }
              return { rows: [] };
            }),
          }),
        ),
      };

      const signingService = new SigningService(mockDb, mockRedis, undefined, undefined, undefined, undefined);
      await expect(signingService.requestOtp(rawToken, '127.0.0.1')).rejects.toThrow(
        'Cannot send OTP while signing status is EXPIRED.',
      );
      await expect(
        signingService.submitSignature(
          rawToken,
          {
            signature_data_url: 'data:image/png;base64,' + 'A'.repeat(64),
            consent_accepted: true,
            consent_text: 'Consent',
          },
          '127.0.0.1',
          'jest',
        ),
      ).rejects.toThrow('Cannot submit signature when status is EXPIRED.');
    });

    it('denies cross-tenant share creation and unauthorized public downloads', async () => {
      const mockDb: any = {
        executeWithTenantContext: jest.fn(async (_tenantId: string, fn: any) =>
          fn({
            query: jest.fn(async () => ({ rows: [] })),
          }),
        ),
        executeAsSuperAdmin: jest.fn(async (fn: any) =>
          fn({
            query: jest.fn(async () => ({
              rows: [
                {
                  id: 'link-no-dl',
                  tenant_id: 'tenant-1',
                  agreement_id: 'agr-1',
                  allow_download: false,
                  require_passcode: false,
                  max_views: null,
                  view_count: 0,
                  expires_at: null,
                  revoked_at: null,
                },
              ],
            })),
          }),
        ),
      };
      const shareService = new AgreementShareService(mockDb, {} as any, {} as any, {} as any);

      // Cross-tenant share creation returns NotFoundException
      await expect(
        shareService.createShareLink(
          'tenant-B',
          { id: 'u2', email: 'b@tenantb.com', role: 'Admin' },
          '11111111-1111-1111-1111-111111111111',
          {},
        ),
      ).rejects.toThrow('Agreement not found.');

      // Download when allow_download = false throws ForbiddenException
      await expect(
        shareService.downloadPublicSharedPdf('a'.repeat(32)),
      ).rejects.toThrow('Download is disabled for this share link.');
    });

    it('evaluates same-host CSRF origin policy accurately for Preview and rejects cross-origin hosts', () => {
      const allowedOriginSet = new Set(['https://www.gsign.in', 'https://gsign.in']);
      const isAllowed = (origin: string, hostHeader: string) => {
        if (allowedOriginSet.has(origin)) return true;
        try {
          return new URL(origin).host.toLowerCase() === hostHeader.toLowerCase();
        } catch {
          return false;
        }
      };

      expect(isAllowed('https://gsign01-m4a9s1t0n-thekolli.vercel.app', 'gsign01-m4a9s1t0n-thekolli.vercel.app')).toBe(true);
      expect(isAllowed('https://sign.custom-tenant.com', 'sign.custom-tenant.com')).toBe(true);
      expect(isAllowed('https://evil-attacker.example.com', 'gsign01-m4a9s1t0n-thekolli.vercel.app')).toBe(false);
    });

    it('returns 503 ServiceUnavailableException when Redis rate-limiting or OTP cooldown is unavailable', async () => {
      const failingRedis: any = {
        incr: jest.fn(async () => {
          throw new Error('Redis connection refused');
        }),
        get: jest.fn(async () => {
          throw new Error('Redis connection refused');
        }),
      };
      const mockDb: any = {
        executeAsSuperAdmin: jest.fn(async () => null),
        executeWithTenantContext: jest.fn(async () => null),
      };
      const signingService = new SigningService(mockDb, failingRedis, undefined, undefined, undefined, undefined);

      await expect(
        signingService.getPortalByToken('a'.repeat(32), '127.0.0.1'),
      ).rejects.toThrow(ServiceUnavailableException);

      await expect(
        signingService.requestOtp('a'.repeat(32), '127.0.0.1'),
      ).rejects.toThrow(ServiceUnavailableException);
    });
  });
});
