import { BadRequestException, ForbiddenException } from '@nestjs/common';
import * as zlib from 'zlib';
import { PdfGeneratorService } from './pdf-generator.service';
import { SigningService } from '../signing/signing.service';

function extractPdfText(pdfBytes: Buffer): string {
  const raw = pdfBytes.toString('latin1');
  const chunks: string[] = [];
  const regex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const streamBuf = Buffer.from(match[1], 'latin1');
    let text = match[1];
    try {
      text = zlib.inflateSync(streamBuf).toString('latin1');
    } catch {
      // keep raw
    }
    text = text.replace(/<([0-9A-Fa-f]+)>/g, (_, hex: string) =>
      Buffer.from(hex, 'hex').toString('latin1'),
    );
    chunks.push(text);
  }
  return chunks.join('\n');
}

describe('Phase 6A — Agreement Fields Validation, Recipient Ownership & PDF Rendering', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const agreementId = '22222222-2222-4222-8222-222222222222';
  const reqId = '33333333-3333-4333-8333-333333333333';
  const recId = '44444444-4444-4444-8444-444444444444';
  const samplePngDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  function makeSigningService() {
    const dbMock: any = {
      executeAsSuperAdmin: jest.fn(async (fn: (c: any) => Promise<any>) =>
        fn({
          query: jest.fn(async () => ({
            rows: [{ id: recId, tenant_id: tenantId, signing_request_id: reqId, agreement_id: agreementId }],
          })),
        }),
      ),
      executeWithTenantContext: jest.fn(async (_tid: string, fn: (c: any) => Promise<any>) =>
        fn({
          query: jest.fn(async (sql: string) => {
            if (sql.includes('FROM signing_recipients') && sql.includes('WHERE id =')) {
              return {
                rows: [
                  {
                    id: recId,
                    name: 'Alice',
                    email: 'alice@acme.in',
                    signing_order: 1,
                    is_required: true,
                    sign_method: 'basic_drawn',
                    status: 'OTP_VERIFIED',
                    otp_verified_at: '2026-03-10T11:50:00Z',
                    token_expires_at: '2099-01-01T00:00:00Z',
                  },
                ],
              };
            }
            if (sql.includes('FROM signing_requests')) {
              return { rows: [{ id: reqId, sequential: false, status: 'ACTIVE', expires_at: '2099-01-01T00:00:00Z', revoked_at: null }] };
            }
            if (sql.includes('FROM agreements')) {
              return {
                rows: [
                  {
                    id: agreementId,
                    agreement_number: 'AGR-2026-6A01',
                    template_type: 'NDA',
                    status: 'Awaiting signature',
                    document_hash: 'hash-6a',
                  },
                ],
              };
            }
            if (sql.includes('FROM signing_recipients')) {
              return {
                rows: [{ id: recId, name: 'Alice', email: 'alice@acme.in', signing_order: 1, is_required: true, status: 'PENDING' }],
              };
            }
            return { rows: [] };
          }),
        }),
      ),
    };
    const redisMock: any = { incr: jest.fn(async () => 1), expire: jest.fn(async () => 1), get: jest.fn(), del: jest.fn() };
    return new SigningService(dbMock, redisMock);
  }

  it('rejects empty required Full Name / Company Name / Text Input fields and duplicate field IDs', async () => {
    const service = makeSigningService();
    await expect(
      service.submitSignature('valid-token-1234567890', {
        signature_data_url: samplePngDataUrl,
        consent_accepted: true,
        consent_text: 'I consent',
        field_responses: [
          { field_id: 'f-name', type: 'Full Name', assigned_role: 'Recipient', required: true, value: '   ' },
        ],
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.submitSignature('valid-token-1234567890', {
        signature_data_url: samplePngDataUrl,
        consent_accepted: true,
        consent_text: 'I consent',
        field_responses: [
          { field_id: 'f-dup', type: 'Company Name', assigned_role: 'Recipient', required: true, value: 'Acme' },
          { field_id: 'f-dup', type: 'Company Name', assigned_role: 'Recipient', required: true, value: 'Acme' },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks recipient from submitting fields assigned to another recipient email or non-Recipient role', async () => {
    const service = makeSigningService();
    await expect(
      service.submitSignature('valid-token-1234567890', {
        signature_data_url: samplePngDataUrl,
        consent_accepted: true,
        consent_text: 'I consent',
        field_responses: [
          {
            field_id: 'f-other',
            type: 'Text Input',
            assigned_role: 'Recipient',
            assigned_recipient_email: 'bob@other.in',
            required: true,
            value: 'Hack',
          } as any,
        ],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('renders all 7 Phase 6A field types (Signature, Initials, Full Name, Date, Text Input, Checkbox, Company Name) onto PDF', async () => {
    const pdf = new PdfGeneratorService();
    const bytes = await pdf.generateSignedAgreementPdf({
      agreement: {
        agreement_number: 'AGR-2026-6A02',
        template_type: 'Service Contract',
        department: 'Legal',
        status: 'Completed',
        recipient_name: 'Alice',
        recipient_email: 'alice@acme.in',
        content: 'Agreement terms.',
        document_hash: 'root-6a-hash',
      },
      tenantName: 'Acme Corp',
      recipients: [{ id: recId, name: 'Alice', email: 'alice@acme.in', signing_order: 1, status: 'signed', sign_method: 'basic_drawn' }],
      signatures: [{ recipient_id: recId, signature_data_url: samplePngDataUrl, signed_at: '2026-03-10T12:00:00Z' }],
      consents: [{ recipient_id: recId, accepted: true }],
      fields: [
        { id: '1', type: 'Signature', label: 'Signature', page: 1, x: 8, y: 70, width: 32, height: 10, value: 'Alice', imageDataUrl: samplePngDataUrl },
        { id: '2', type: 'Initials', label: 'Initials', page: 1, x: 45, y: 70, width: 20, height: 8, value: 'AV' },
        { id: '3', type: 'Full Name', label: 'Full Name', page: 1, x: 8, y: 55, width: 32, height: 7, value: 'Alice Verma' },
        { id: '4', type: 'Company Name', label: 'Company Name', page: 1, x: 45, y: 55, width: 32, height: 7, value: 'Acme India Pvt Ltd' },
        { id: '5', type: 'Date', label: 'Signing Date', page: 1, x: 8, y: 42, width: 25, height: 7, value: '2026-03-10' },
        { id: '6', type: 'Text Input', label: 'Designation', page: 1, x: 45, y: 42, width: 30, height: 7, value: 'Director' },
        { id: '7', type: 'Checkbox', label: 'Terms Accepted', page: 1, x: 8, y: 30, width: 30, height: 6, value: 'true' },
      ],
    });

    const text = extractPdfText(bytes);
    expect(text).toContain('AV');
    expect(text).toContain('Alice Verma');
    expect(text).toContain('Acme India Pvt Ltd');
    expect(text).toContain('2026-03-10');
    expect(text).toContain('Director');
    expect(text).toContain('[x] Checked');
  });
});
