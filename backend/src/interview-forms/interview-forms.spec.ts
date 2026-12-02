import * as assert from 'node:assert/strict';
import { BadRequestException, GoneException, NotFoundException } from '@nestjs/common';
import { InterviewFormsService } from './interview-forms.service';
import { validateResumeBuffer } from './interview-forms.types';

async function runTests() {
  // 1. Resume magic-byte & format validation
  const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
  const validatedPdf = validateResumeBuffer(validPdf, 'John_Resume.pdf', 'application/pdf');
  assert.equal(validatedPdf.normalizedMime, 'application/pdf');

  const fakePdf = Buffer.from('MZ\x90\x00not a real pdf');
  assert.throws(() => validateResumeBuffer(fakePdf, 'evil.pdf', 'application/pdf'), BadRequestException);
  assert.throws(() => validateResumeBuffer(validPdf, 'script.exe', 'application/octet-stream'), BadRequestException);

  // 2. Form creation, public access, token regeneration, submission, idempotency, emails, CSV export
  const formsMap = new Map<string, any>();
  const submissionsList: any[] = [];
  const sentEmails: Array<{ to: string; template: string }> = [];

  const mockDb = {
    executeWithTenantContext: async (_tenantId: string, fn: any) =>
      fn({
        query: async (sql: string, params: any[] = []) => {
          if (sql.includes('SELECT name FROM tenants')) {
            return { rows: [{ name: 'Acme Corp' }] };
          }
          if (sql.includes('INSERT INTO interview_forms')) {
            const row = {
              id: 'form-1',
              tenant_id: params[0],
              title: params[1],
              description: params[2],
              company_name: params[3],
              logo_data_url: params[4],
              privacy_policy_url: params[5],
              fields_json: JSON.parse(params[6]),
              status: params[7],
              public_token_hash: params[8],
              public_token_encrypted: params[9],
              notification_enabled: params[10],
              notification_emails: params[11],
              send_candidate_confirmation: params[12],
              retention_days: params[13],
              submission_count: 0,
              published_at: params[15],
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
            formsMap.set(row.id, row);
            return { rows: [row] };
          }
          if (sql.includes('UPDATE interview_forms') && sql.includes('public_token_hash = $3')) {
            const f = formsMap.get(params[0]);
            if (!f) return { rows: [] };
            f.public_token_hash = params[2];
            f.public_token_encrypted = params[3];
            f.status = 'published';
            return { rows: [f] };
          }
          if (sql.includes('FROM interview_submissions') && sql.includes('idempotency_key')) {
            const found = submissionsList.find(
              (s) => s.form_id === params[0] && s.idempotency_key === params[1],
            );
            return { rows: found ? [found] : [] };
          }
          if (sql.includes('INSERT INTO interview_submissions')) {
            const sub = {
              id: `sub-${submissionsList.length + 1}`,
              form_id: params[1],
              form_title: formsMap.get(params[1])?.title || 'Hiring Form',
              submission_reference: params[2],
              idempotency_key: params[3],
              candidate_name: params[4],
              candidate_email: params[5],
              candidate_phone: params[6],
              position_applied: params[7],
              answers_json: JSON.parse(params[8]),
              resume_file_name: params[12],
              status: 'New',
              internal_notes: '',
              submitted_at: new Date().toISOString(),
            };
            submissionsList.push(sub);
            return { rows: [sub] };
          }
          if (sql.includes('FROM interview_submissions s')) {
            return { rows: submissionsList };
          }
          return { rows: [] };
        },
      }),
    executeAsSuperAdmin: async (fn: any) =>
      fn({
        query: async (sql: string, params: any[] = []) => {
          if (sql.includes('FROM interview_forms')) {
            const found = [...formsMap.values()].find((f) => f.public_token_hash === params[0]);
            return { rows: found ? [found] : [] };
          }
          return { rows: [] };
        },
      }),
  } as any;

  const mockStorage = {
    putPrivateObject: async (key: string, body: Buffer) => ({
      provider: 's3',
      bucket: 'gsign-private',
      key,
      byteSize: body.length,
    }),
  } as any;

  const mockEmail = {
    sendNotification: async (params: any) => {
      sentEmails.push({ to: params.to, template: params.template });
      return { outboxId: 'out-1', delivered: true, deliveryStatus: 'sent' };
    },
  } as any;

  const mockRedis = { incr: async () => 1, expire: async () => true } as any;

  const service = new InterviewFormsService(mockDb, mockStorage, mockEmail, mockRedis);

  const created = await service.createForm('tenant-1', 'user-1', {
    title: 'Backend Engineer 2026',
    description: 'Apply for Backend Team',
    status: 'published',
    notification_enabled: true,
    notification_emails: ['hr@acme.in'],
    send_candidate_confirmation: true,
    fields: [
      { id: 'f1', key: 'full_name', type: 'full_name', label: 'Full Name', required: true, order: 1 },
      { id: 'f2', key: 'email', type: 'email', label: 'Email', required: true, order: 2 },
      { id: 'f3', key: 'pos', type: 'position_applied', label: 'Position', required: true, order: 3 },
      { id: 'f4', key: 'cv', type: 'resume_upload', label: 'Resume', required: true, order: 4 },
    ],
  });

  assert.equal(created.status, 'published');
  assert.ok(created.public_token && created.public_token.length >= 16);
  const oldToken = created.public_token!;

  // Public access works without auth
  const publicForm = await service.getPublicFormByToken(oldToken, '1.2.3.4');
  assert.equal(publicForm.title, 'Backend Engineer 2026');

  // Honeypot spam blocked
  await assert.rejects(
    () =>
      service.submitPublicForm(
        oldToken,
        { _hp_website: 'http://spam.example', privacy_consent_accepted: true, answers: {} },
        undefined,
        '1.2.3.4',
      ),
    BadRequestException,
  );

  // Valid submission with PDF resume & idempotency
  const sub1 = await service.submitPublicForm(
    oldToken,
    {
      privacy_consent_accepted: true,
      idempotency_key: 'idem-1',
      answers: { f1: 'Priya Sharma', f2: 'priya@example.com', f3: 'Backend Engineer' },
    },
    { buffer: validPdf, originalname: 'priya-cv.pdf', mimetype: 'application/pdf', size: validPdf.length },
    '1.2.3.4',
  );
  assert.equal(sub1.deduplicated, false);
  assert.ok(sub1.submission_reference.startsWith('INT-'));
  assert.equal(sentEmails.some((e) => e.to === 'hr@acme.in' && e.template === 'interview_submission_received'), true);
  assert.equal(sentEmails.some((e) => e.to === 'priya@example.com' && e.template === 'interview_candidate_confirmation'), true);

  // Duplicate retry returns deduplicated=true without creating 2nd row
  const subDup = await service.submitPublicForm(
    oldToken,
    {
      privacy_consent_accepted: true,
      idempotency_key: 'idem-1',
      answers: { f1: 'Priya Sharma', f2: 'priya@example.com', f3: 'Backend Engineer' },
    },
    undefined,
    '1.2.3.4',
  );
  assert.equal(subDup.deduplicated, true);
  assert.equal(subDup.submission_reference, sub1.submission_reference);
  assert.equal(submissionsList.length, 1);

  // CSV export includes UTF-8 BOM & candidate
  const csv = await service.exportSubmissionsCsv('tenant-1');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Priya Sharma'));

  // Token regeneration invalidates old token
  const regenerated = await service.regeneratePublicToken('tenant-1', 'form-1');
  assert.notEqual(regenerated.public_token, oldToken);
  await assert.rejects(() => service.getPublicFormByToken(oldToken, '1.2.3.4'), NotFoundException);

  // Closed form rejects public access with GoneException
  formsMap.get('form-1').status = 'closed';
  await assert.rejects(() => service.getPublicFormByToken(regenerated.public_token!, '1.2.3.4'), GoneException);

  if (typeof describe !== 'function') {
    console.log('ALL INTERVIEW FORMS TESTS PASSED');
  }
}

if (typeof describe === 'function') {
  describe('InterviewFormsService', () => {
    it('passes all QR interview form and submission tests', async () => {
      await runTests();
    });
  });
} else {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
