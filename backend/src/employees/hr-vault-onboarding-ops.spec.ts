import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Client } from 'pg';
import { DatabaseModule } from '../database/database.module';
import { RedisModule } from '../redis/redis.module';
import { DatabaseService } from '../database/database.service';
import { DocumentsModule } from '../documents/documents.module';
import { PendingWorkService } from '../pending-work/pending-work.service';
import {
  cleanupSyntheticFixtures,
  createSyntheticTenantWithAdmin,
  verifySafeIntegrationTarget,
} from '../database/test-db-guard';
import { EmployeesService } from './employees.service';
import { VaultService } from '../vault/vault.service';
import { OnboardingService } from '../onboarding/onboarding.service';
import { OperationsService } from '../operations/operations.service';
import { EmployeesController } from './employees.controller';
import { VaultController } from '../vault/vault.controller';
import { OnboardingController } from '../onboarding/onboarding.controller';
import { OperationsController } from '../operations/operations.controller';
import { PERMISSIONS_KEY, IS_PUBLIC_KEY } from '../common/decorators/auth.decorators';

describe('HR Records, Document Vault, Onboarding, Operations & Internal Notes (RLS + Integration)', () => {
  let db: DatabaseService;
  let employeesService: EmployeesService;
  let vaultService: VaultService;
  let onboardingService: OnboardingService;
  let operationsService: OperationsService;
  let pendingWorkService: PendingWorkService;
  let adminClient: Client | null = null;
  let tenantAId: string;
  let tenantBId: string;
  let userA: any;
  let userB: any;
  const createdAgreementIds: string[] = [];

  beforeAll(async () => {
    const { adminDbUrl } = await verifySafeIntegrationTarget();

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../.env'] }),
        DatabaseModule,
        RedisModule,
        DocumentsModule,
      ],
      providers: [
        EmployeesService,
        VaultService,
        OnboardingService,
        OperationsService,
        PendingWorkService,
      ],
    }).compile();

    db = module.get(DatabaseService);
    employeesService = module.get(EmployeesService);
    vaultService = module.get(VaultService);
    onboardingService = module.get(OnboardingService);
    operationsService = module.get(OperationsService);
    pendingWorkService = module.get(PendingWorkService);
    await db.onModuleInit();

    adminClient = new Client({ connectionString: adminDbUrl });
    await adminClient.connect();

    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const fxA = await createSyntheticTenantWithAdmin(adminClient, runId, 'hrops-a');
    const fxB = await createSyntheticTenantWithAdmin(adminClient, runId, 'hrops-b');
    tenantAId = fxA.tenantId;
    tenantBId = fxB.tenantId;
    userA = fxA.user;
    userB = fxB.user;
  });

  afterAll(async () => {
    try {
      await cleanupSyntheticFixtures(adminClient, {
        agreementIds: createdAgreementIds,
        tenantIds: [tenantAId, tenantBId],
        userIds: [userA?.id, userB?.id],
      });
    } finally {
      if (adminClient) await adminClient.end().catch(() => {});
      if (db) await db.onModuleDestroy().catch(() => {});
    }
  });

  it('executes full Offer Letter -> Employee -> Vault -> Public Onboarding -> Joining -> Probation -> Ops Tasks -> Notes & RLS isolation', async () => {
    // 1. Seed a Completed Offer Letter in Tenant A
    const agRes = await adminClient!.query(
      `INSERT INTO agreements (
         tenant_id, agreement_number, created_by, recipient_name, recipient_email,
         template_type, department, status, fee_amount, period, content, sign_method,
         document_hash, offer_details, completed_at
       ) VALUES (
         $1::uuid, $2, $3::uuid, 'Priya Candidate', 'priya@example.com',
         'Offer Letter', 'Engineering', 'Completed', 180000, 'Permanent', 'Offer text', 'basic_drawn',
         $4, $5::jsonb, NOW()
       ) RETURNING id`,
      [
        tenantAId,
        `AGR-HR-${Date.now()}`,
        userA.id,
        'a'.repeat(64),
        JSON.stringify({
          candidate_name: 'Priya Candidate',
          designation: 'Staff Engineer',
          salary_compensation: '₹24,00,000 LPA',
          joining_date: '2026-12-15',
          probation_period: '6 months',
          work_location: 'Bengaluru',
          reporting_manager: 'CTO',
        }),
      ],
    );
    const offerId = agRes.rows[0].id;
    createdAgreementIds.push(offerId);

    // 2. Offer Letter -> Employee Record + Duplicate prevention
    const emp = await employeesService.createFromOfferLetter(tenantAId, userA, offerId);
    expect(emp.full_name).toBe('Priya Candidate');
    expect(emp.designation).toBe('Staff Engineer');
    expect(emp.probation_end_date).toBeTruthy();

    await expect(
      employeesService.createFromOfferLetter(tenantAId, userA, offerId),
    ).rejects.toThrow(ConflictException);

    // Salary redacted for staff without team:manage
    const staffList = await employeesService.listEmployees(tenantAId, { id: 'staff-1', role: 'Company Staff' }, ['agreement:read']);
    expect(staffList[0].salary_compensation).toBe('[RESTRICTED]');

    // 3. Vault upload + sensitive rejection + verification
    const pdfBuf = Buffer.from('%PDF-1.4\n%TestPAN\n%%EOF');
    const vaultDoc = await vaultService.uploadDocument(
      tenantAId,
      userA,
      { originalname: 'pan_card.pdf', mimetype: 'application/pdf', size: pdfBuf.length, buffer: pdfBuf },
      { owner_type: 'employee', employee_id: emp.id, category: 'PAN and tax documents', title: 'Priya PAN' },
    );
    expect(vaultDoc.is_sensitive).toBe(true);

    await expect(
      vaultService.downloadDocument(tenantAId, vaultDoc.id, { id: 'staff-1', role: 'Company Staff' }, ['agreement:read']),
    ).rejects.toThrow(ForbiddenException);

    const verifiedDoc = await vaultService.verifyDocument(tenantAId, userA, vaultDoc.id, {
      status: 'verified',
      comment: 'PAN verified',
    });
    expect(verifiedDoc.verification_status).toBe('verified');

    // 4. Onboarding + Public Portal without GSIGN login + Revoked token rejection
    const onbCreated = await onboardingService.createOnboarding(tenantAId, userA, {
      employee_id: emp.id,
      required_categories: ['Identity documents'],
    });
    expect(onbCreated.portal_token).toBeTruthy();

    const portalView = await onboardingService.getPortalByToken(onbCreated.portal_token);
    expect(portalView.employee.full_name).toBe('Priya Candidate');
    expect(portalView.employee).not.toHaveProperty('salary_compensation');

    const idPdf = Buffer.from('%PDF-1.4\n%TestPassport\n%%EOF');
    const uploadedViaPortal = await onboardingService.portalUploadDocument(
      onbCreated.portal_token,
      { originalname: 'passport.pdf', mimetype: 'application/pdf', size: idPdf.length, buffer: idPdf },
      { category: 'Identity documents', task_id: onbCreated.tasks[0].id },
    );
    expect(uploadedViaPortal.id).toBeTruthy();

    // Confirm joining -> updates employee to On Probation
    const joined = await onboardingService.updateOnboarding(tenantAId, userA, onbCreated.onboarding.id, {
      status: 'Joined',
    });
    expect(joined.status).toBe('Joined');

    // Revoke token -> portal rejects
    await onboardingService.revokePortalToken(tenantAId, userA, onbCreated.onboarding.id);
    await expect(onboardingService.getPortalByToken(onbCreated.portal_token)).rejects.toThrow(ForbiddenException);

    // 5. Operational Task + Pending Work integration + CSV export
    const opTask = await operationsService.createTask(tenantAId, userA, {
      title: 'Arrange laptop for Priya',
      category: 'joining',
      priority: 'high',
      due_date: new Date().toISOString().slice(0, 10),
      employee_id: emp.id,
    });
    expect(opTask.status).toBe('open');

    const pending = await pendingWorkService.detectTenantPendingTasks(tenantAId);
    expect(pending.some((t) => t.task_id === opTask.id)).toBe(true);

    const doneTask = await operationsService.updateTask(tenantAId, userA, opTask.id, { status: 'completed' });
    expect(doneTask.status).toBe('completed');

    const csv = await operationsService.exportTasksCsv(tenantAId);
    expect(csv).toContain('Arrange laptop for Priya');

    // 6. Internal Notes & Queries (private to tenant)
    const note = await operationsService.createNote(tenantAId, userA, {
      target_type: 'employee',
      target_id: emp.id,
      note_kind: 'query',
      title: 'Background check follow-up',
      body: 'Confirm previous employer reference.',
    });
    expect(note.is_private).toBe(true);
    const resolvedNote = await operationsService.updateNote(tenantAId, userA, note.id, { status: 'Resolved' });
    expect(resolvedNote.status).toBe('Resolved');

    // 7. Strict Cross-Tenant RLS Isolation (Tenant B cannot access Tenant A records)
    await expect(employeesService.getEmployee(tenantBId, emp.id, userB, ['team:manage'])).rejects.toThrow(NotFoundException);
    const tenantBDocs = await vaultService.listDocuments(tenantBId, userB, ['team:manage']);
    expect(tenantBDocs.some((d) => d.id === vaultDoc.id)).toBe(false);
    const tenantBOnb = await onboardingService.listOnboardings(tenantBId);
    expect(tenantBOnb.some((o) => o.id === onbCreated.onboarding.id)).toBe(false);
    const tenantBNotes = await operationsService.listNotes(tenantBId);
    expect(tenantBNotes.some((n) => n.id === note.id)).toBe(false);
  });

  it('enforces RBAC @Permissions on private endpoints and @Public on onboarding portal endpoints', () => {
    expect(Reflect.getMetadata(PERMISSIONS_KEY, EmployeesController.prototype.createEmployee)).toEqual(['team:manage']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, VaultController.prototype.verifyDocument)).toEqual(['team:manage']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, OperationsController.prototype.createTask)).toEqual(['agreement:create']);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, OnboardingController.prototype.getPortal)).toBe(true);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, OnboardingController.prototype.portalUpload)).toBe(true);
  });
});
