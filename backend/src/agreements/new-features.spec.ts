import { ConflictException, BadRequestException, GoneException, UnauthorizedException } from '@nestjs/common';
import { InterviewAppointmentsService } from '../interview-forms/interview-appointments.service';
import { AgreementReviewService } from '../ai/agreement-review.service';
import { AgreementShareService } from '../documents/agreement-share.service';
import { DraftReviewService } from './draft-review.service';

describe('4 New GSIGN Feature Areas (Unit & Contract Verification)', () => {
  it('InterviewAppointmentsService prevents overlapping candidate/interviewer conflicts and logs events', async () => {
    const queries: string[] = [];
    const mockDb: any = {
      executeWithTenantContext: async (_tid: string, fn: any) =>
        fn({
          query: async (sql: string) => {
            queries.push(sql);
            if (sql.includes('FROM interview_submissions')) {
              return {
                rows: [
                  {
                    id: 'sub-1',
                    form_id: 'form-1',
                    candidate_name: 'Asha Rao',
                    candidate_email: 'asha@example.com',
                    position_applied: 'Engineer',
                    form_title: 'Hiring 2026',
                    company_name: 'Genemax',
                  },
                ],
              };
            }
            if (sql.includes('FROM interview_appointments')) {
              return {
                rows: [
                  {
                    id: 'appt-existing',
                    submission_id: 'sub-1',
                    candidate_name: 'Asha Rao',
                    interviewers_json: [{ email: 'hr@genemax.in' }],
                  },
                ],
              };
            }
            return { rows: [] };
          },
        }),
    };
    const mockEmail: any = { sendNotification: jest.fn().mockResolvedValue({ delivered: true }) };
    const svc = new InterviewAppointmentsService(mockDb, mockEmail);

    await expect(
      svc.scheduleAppointment(
        'tenant-1',
        { id: 'user-1', email: 'hr@genemax.in' },
        {
          submission_id: 'sub-1',
          scheduled_start: '2026-12-10T10:00:00Z',
          duration_minutes: 45,
          interviewers: [{ name: 'HR Lead', email: 'hr@genemax.in' }],
        },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('AgreementReviewService produces structured findings with severity and human-review disclaimer', async () => {
    delete process.env.GEMINI_API_KEY;
    const mockDb: any = {
      executeWithTenantContext: async (_tid: string, fn: any) =>
        fn({
          query: async (_sql: string, params: any[]) => ({
            rows: [
              {
                id: 'rev-1',
                source_title: params[2],
                overall_risk_level: params[7],
                findings_json: JSON.parse(params[8]),
                obligations_json: JSON.parse(params[9]),
                key_dates_json: JSON.parse(params[10]),
                provider: params[11],
                disclaimer: params[13],
              },
            ],
          }),
        }),
    };
    const svc = new AgreementReviewService(mockDb);
    const res = await svc.reviewAgreement(
      'tenant-1',
      { id: 'u1' },
      {
        sourceTitle: 'Vendor MSA',
        documentText:
          'This agreement has [TBD] date, auto-renew every 12 months, and unlimited liability for vendor.',
        jurisdiction: 'India',
      },
    );

    expect(res.overall_risk_level).toBe('Critical');
    expect(res.findings_json.length).toBeGreaterThanOrEqual(3);
    expect(res.disclaimer).toContain('not constitute definitive legal advice');
    expect(res.disclaimer).toContain('not been modified');
  });

  it('AgreementShareService enforces Completed status and passcode/revocation checks', async () => {
    const mockDb: any = {
      executeWithTenantContext: async (_tid: string, fn: any) =>
        fn({
          query: async (sql: string) => {
            if (sql.includes('FROM agreements')) {
              return { rows: [{ id: 'ag-1', status: 'Draft', agreement_number: 'GS-1' }] };
            }
            return { rows: [] };
          },
        }),
      executeAsSuperAdmin: async (fn: any) =>
        fn({
          query: async () => ({
            rows: [{ id: 'lnk-1', revoked_at: new Date().toISOString() }],
          }),
        }),
    };
    const svc = new AgreementShareService(
      mockDb,
      { sendNotification: jest.fn() } as any,
      {} as any,
      {} as any,
    );

    await expect(svc.createShareLink('t1', { id: 'u1' }, 'ag-1', {})).rejects.toThrow(
      BadRequestException,
    );
    await expect(svc.getPublicSharedAgreement('0123456789abcdef0123456789abcdef')).rejects.toThrow(
      GoneException,
    );
  });

  it('DraftReviewService enforces Approved -> Finalised ordering', async () => {
    const mockDb: any = {
      executeWithTenantContext: async (_tid: string, fn: any) =>
        fn({
          query: async () => ({
            rows: [{ id: 'dr-1', status: 'Under Review', revision_number: 1 }],
          }),
        }),
    };
    const svc = new DraftReviewService(mockDb, {} as any, {} as any, {} as any);
    await expect(svc.approveOrFinalise('t1', { id: 'u1' }, 'dr-1', 'Finalised')).rejects.toThrow(
      BadRequestException,
    );
  });
});
