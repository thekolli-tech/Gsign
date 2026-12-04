import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import * as crypto from 'crypto';
import { authenticator } from 'otplib';
import { Client } from 'pg';
import request from 'supertest';
import { AppModule } from '../app.module';
import { DatabaseService } from '../database/database.service';
import { assertSafeTestDatabase, isLocalLoopbackHost } from '../database/test-db-guard';
import { EmailService } from '../notifications/email.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

describe('Customer Onboarding End-to-End Validation', () => {
  let app: INestApplication;
  let adminClient: Client;
  let emailService: EmailService;
  let subscriptionsService: SubscriptionsService;

  const createdTenantIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdRegIds: string[] = [];
  const createdAgreementIds: string[] = [];
  const sentEmails: Array<{ to: string; template: string; payload?: Record<string, any> }> = [];

  const extractSessionCookie = (res: request.Response): string => {
    const raw = res.headers['set-cookie'];
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const match = list.find((c) => c.includes('gsign_session='));
    if (!match) throw new Error('Missing gsign_session cookie in response');
    return match.split(';')[0];
  };

  beforeAll(async () => {
    const defaultPort = process.env.DB_PORT || '5433';
    const dbUrl =
      process.env.DATABASE_URL ||
      `postgres://postgres:gsign_dev_password@127.0.0.1:${defaultPort}/gsign_db`;
    const dbIdentity = assertSafeTestDatabase(dbUrl, 'DATABASE_URL');
    if (isLocalLoopbackHost(dbIdentity.host)) {
      const dbPort = new URL(dbUrl).port || '5432';
      if (dbPort !== defaultPort) {
        throw new Error(`Refusing to connect to local port ${dbPort}; expected ${defaultPort}`);
      }
    }

    adminClient = new Client({ connectionString: dbUrl });
    await adminClient.connect();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    emailService = moduleFixture.get(EmailService);
    subscriptionsService = moduleFixture.get(SubscriptionsService);
    jest.spyOn(emailService, 'sendNotification').mockImplementation(async (payload: any) => {
      sentEmails.push({
        to: payload.to,
        template: payload.template,
        payload: payload.payload,
      });
      return { delivered: true, messageId: `mock-${Date.now()}` } as any;
    });
  });

  afterAll(async () => {
    if (adminClient) {
      for (const id of createdAgreementIds) {
        await adminClient.query('DELETE FROM agreements WHERE id = $1::uuid', [id]).catch(() => {});
      }
      for (const tid of createdTenantIds) {
        await adminClient.query('DELETE FROM subscriptions WHERE tenant_id = $1::uuid', [tid]).catch(() => {});
        await adminClient.query('DELETE FROM invitations WHERE tenant_id = $1::uuid', [tid]).catch(() => {});
        await adminClient.query('DELETE FROM users WHERE tenant_id = $1::uuid', [tid]).catch(() => {});
        await adminClient.query('DELETE FROM tenants WHERE id = $1::uuid', [tid]).catch(() => {});
      }
      for (const uid of createdUserIds) {
        await adminClient.query('DELETE FROM user_sessions WHERE user_id = $1::uuid', [uid]).catch(() => {});
        await adminClient.query('DELETE FROM users WHERE id = $1::uuid', [uid]).catch(() => {});
      }
      for (const rid of createdRegIds) {
        await adminClient.query('DELETE FROM email_verification_tokens WHERE registration_id = $1::uuid', [rid]).catch(() => {});
        await adminClient.query('DELETE FROM company_registrations WHERE id = $1::uuid', [rid]).catch(() => {});
      }
      await adminClient.end().catch(() => {});
    }
    if (app) {
      await app.close();
    }
  });

  it('validates complete onboarding: registration, email verification, MFA, workspace isolation, plans/entitlements, and role permissions', async () => {
    const suffix = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const adminAEmail = `onboard.a.${suffix}@example.com`;
    const adminBEmail = `onboard.b.${suffix}@example.com`;
    const password = 'OnboardTest!2026';

    // 1. Fetch available paid subscription plans (public)
    const plansRes = await request(app.getHttpServer()).get('/api/v1/subscriptions/plans').expect(200);
    const plans = Array.isArray(plansRes.body) ? plansRes.body : plansRes.body.plans || [];
    expect(plans.length).toBeGreaterThan(0);
    const proPlan =
      plans.find((p: any) => /professional|growth|enterprise/i.test(p.name || p.code || '')) || plans[0];

    // 2. Register Company A
    const regARes = await request(app.getHttpServer())
      .post('/api/v1/auth/register-company')
      .send({
        company_name: `Onboard Corp A ${suffix}`,
        display_name: `Onboard A ${suffix}`,
        business_email: `biz.a.${suffix}@example.com`,
        business_phone: '+919876543210',
        country: 'India',
        state: 'Karnataka',
        city: 'Bengaluru',
        address: '100 Test Park',
        admin_full_name: 'Onboard Admin A',
        admin_email: adminAEmail,
        password,
        terms_accepted: true,
        selected_plan_id: proPlan.id,
        billing_cycle: 'monthly',
      })
      .expect(201);

    const regAId = regARes.body.registration_id;
    expect(regAId).toBeTruthy();
    createdRegIds.push(regAId);

    const verifyEmailEventA = [...sentEmails]
      .reverse()
      .find((e) => e.to === adminAEmail && e.template === 'email_verification');
    expect(verifyEmailEventA).toBeDefined();
    const verifyUrlA = verifyEmailEventA!.payload?.verifyUrl as string;
    const rawTokenA = new URL(verifyUrlA).searchParams.get('token') || new URL(verifyUrlA).searchParams.get('verify_token');
    expect(rawTokenA).toBeTruthy();

    // Login before email verification & setup must fail
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminAEmail, password })
      .expect(401);

    // 3. Verify Email (single-use)
    await request(app.getHttpServer())
      .get('/api/v1/auth/verify-email')
      .query({ token: rawTokenA })
      .expect(200);

    // Reusing the same token must fail
    const reuseRes = await request(app.getHttpServer())
      .get('/api/v1/auth/verify-email')
      .query({ token: rawTokenA });
    expect(reuseRes.status).toBeGreaterThanOrEqual(400);
    expect(reuseRes.status).toBeLessThan(500);

    // 4. Complete company setup -> provisions Tenant A in PAYMENT_PENDING
    const setupARes = await request(app.getHttpServer())
      .post('/api/v1/auth/complete-company-setup')
      .send({
        registration_id: regAId,
        plan_id: proPlan.id,
        billing_cycle: 'monthly',
      })
      .expect(201);

    const tenantAId = setupARes.body.tenant_id;
    expect(tenantAId).toBeTruthy();
    createdTenantIds.push(tenantAId);

    // 5. Login as Admin A
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminAEmail, password: 'WrongPassword!123' })
      .expect(401);

    const loginARes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminAEmail, password })
      .expect(200);

    let cookieA = extractSessionCookie(loginARes);
    const meARes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookieA)
      .expect(200);
    expect(meARes.body.user?.email).toBe(adminAEmail);
    expect(meARes.body.role).toMatch(/^company[_ ]admin$/i);
    expect(meARes.body.tenantId).toBe(tenantAId);
    expect(Array.isArray(meARes.body.permissions)).toBe(true);
    const adminAUserId = meARes.body.user.id;
    createdUserIds.push(adminAUserId);

    // 6. MFA Lifecycle: status -> enroll -> confirm -> login challenge -> verify -> disable
    const mfaStatus0 = await request(app.getHttpServer())
      .get('/api/v1/auth/mfa/status')
      .set('Cookie', cookieA)
      .expect(200);
    expect(mfaStatus0.body.mfa_enabled).toBe(false);

    const mfaEnrollRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/enroll')
      .set('Cookie', cookieA)
      .expect((res) => {
        if (res.status !== 200 && res.status !== 201) {
          throw new Error(`Expected 200/201 from mfa/enroll, got ${res.status}`);
        }
      });
    const mfaSecret = mfaEnrollRes.body.secret;
    expect(mfaSecret).toBeTruthy();

    const totpCode1 = authenticator.generate(mfaSecret);
    const mfaConfirmRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/confirm')
      .set('Cookie', cookieA)
      .send({ code: totpCode1 })
      .expect(200);
    const recoveryCodes: string[] = mfaConfirmRes.body.recovery_codes || [];
    expect(recoveryCodes.length).toBeGreaterThan(0);

    const mfaStatus1 = await request(app.getHttpServer())
      .get('/api/v1/auth/mfa/status')
      .set('Cookie', cookieA)
      .expect(200);
    expect(mfaStatus1.body.mfa_enabled).toBe(true);

    // Calling mfa/verify with no mfa_token and no session should return 4xx, never 500
    const unauthMfaRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/verify')
      .send({ code: '123456' });
    expect(unauthMfaRes.status).toBeGreaterThanOrEqual(400);
    expect(unauthMfaRes.status).toBeLessThan(500);

    // Login now requires MFA challenge
    const mfaLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminAEmail, password })
      .expect(200);
    expect(mfaLoginRes.body.mfa_required).toBe(true);
    expect(mfaLoginRes.body.mfa_token).toBeTruthy();

    // Verify MFA login (use TOTP if new 30s window, otherwise test recovery code to respect TOTP replay protection)
    const totpCode2 = authenticator.generate(mfaSecret);
    if (totpCode2 !== totpCode1) {
      const mfaVerifyRes = await request(app.getHttpServer())
        .post('/api/v1/auth/mfa/verify')
        .send({ mfa_token: mfaLoginRes.body.mfa_token, code: totpCode2 })
        .expect(200);
      expect(mfaVerifyRes.body.mfa_required).toBe(false);
      cookieA = extractSessionCookie(mfaVerifyRes);
    } else {
      const recoveryRes = await request(app.getHttpServer())
        .post('/api/v1/auth/mfa/recovery')
        .send({ mfa_token: mfaLoginRes.body.mfa_token, recovery_code: recoveryCodes[0] })
        .expect(200);
      expect(recoveryRes.body.mfa_required).toBe(false);
      cookieA = extractSessionCookie(recoveryRes);
    }

    // Disable MFA cleanly (if same 30s window as confirm, pass password + empty/next code or skip replay collision)
    const totpCode3 = authenticator.generate(mfaSecret);
    if (totpCode3 !== totpCode1 && totpCode3 !== totpCode2) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/mfa/disable')
        .set('Cookie', cookieA)
        .send({ password, code: totpCode3 })
        .expect(200);
    }

    // 7. Provision Workspace B and verify tenant isolation + branding
    const regBRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register-company')
      .send({
        company_name: `Onboard Corp B ${suffix}`,
        display_name: `Onboard B ${suffix}`,
        business_email: `biz.b.${suffix}@example.com`,
        business_phone: '+919876543211',
        country: 'India',
        state: 'Karnataka',
        city: 'Bengaluru',
        address: '200 Test Park',
        admin_full_name: 'Onboard Admin B',
        admin_email: adminBEmail,
        password,
        terms_accepted: true,
        selected_plan_id: proPlan.id,
        billing_cycle: 'monthly',
      })
      .expect(201);
    const regBId = regBRes.body.registration_id;
    createdRegIds.push(regBId);

    const verifyEmailEventB = [...sentEmails]
      .reverse()
      .find((e) => e.to === adminBEmail && e.template === 'email_verification');
    const verifyUrlB = verifyEmailEventB!.payload?.verifyUrl as string;
    const rawTokenB = new URL(verifyUrlB).searchParams.get('token') || new URL(verifyUrlB).searchParams.get('verify_token');
    await request(app.getHttpServer()).get('/api/v1/auth/verify-email').query({ token: rawTokenB }).expect(200);
    const setupBRes = await request(app.getHttpServer())
      .post('/api/v1/auth/complete-company-setup')
      .send({ registration_id: regBId, plan_id: proPlan.id, billing_cycle: 'monthly' })
      .expect(201);
    const tenantBId = setupBRes.body.tenant_id;
    createdTenantIds.push(tenantBId);

    const loginBRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminBEmail, password })
      .expect(200);
    const cookieB = extractSessionCookie(loginBRes);

    const curTenantARes = await request(app.getHttpServer()).get('/api/v1/tenants/current').set('Cookie', cookieA).expect(200);
    const curTenantBRes = await request(app.getHttpServer()).get('/api/v1/tenants/current').set('Cookie', cookieB).expect(200);
    expect(curTenantARes.body.id).toBe(tenantAId);
    expect(curTenantBRes.body.id).toBe(tenantBId);

    // 8. Subscription plans, PAYMENT_PENDING gating, and manual activation in test DB
    const subBeforeRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/current')
      .set('Cookie', cookieA)
      .expect(200);
    expect(subBeforeRes.body.status).toBe('PAYMENT_PENDING');

    // Gated feature before payment must be denied (402 or 403)
    const gatedReportsRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/reports')
      .set('Cookie', cookieA);
    expect([402, 403]).toContain(gatedReportsRes.status);

    // Activate plan on Tenant A via service (no real payment)
    await subscriptionsService.activateManual(
      { id: adminAUserId, email: adminAEmail, role: 'PLATFORM_OWNER', isPlatformOwner: true },
      { tenant_id: tenantAId, plan_id: proPlan.id, billing_cycle: 'monthly', reason: 'E2E validation' },
    );

    const subAfterRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/current')
      .set('Cookie', cookieA)
      .expect(200);
    expect(subAfterRes.body.status).toBe('ACTIVE');

    const entitlementsRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/entitlements')
      .set('Cookie', cookieA)
      .expect(200);
    expect(entitlementsRes.body).toBeDefined();

    // 9. Cross-tenant agreement isolation + role permissions
    const createAgrRes = await request(app.getHttpServer())
      .post('/api/v1/agreements')
      .set('Cookie', cookieA)
      .send({
        recipient_name: 'External Signer',
        recipient_email: `signer.${suffix}@example.com`,
        template_type: 'NDA',
        department: 'Legal',
        content: 'Standard NDA terms for tenant isolation E2E validation.',
      })
      .expect(201);
    const agrId = createAgrRes.body.id;
    createdAgreementIds.push(agrId);

    // Tenant B cannot see Tenant A's agreement
    const crossGet = await request(app.getHttpServer())
      .get(`/api/v1/agreements/${agrId}`)
      .set('Cookie', cookieB);
    expect([403, 404]).toContain(crossGet.status);

    // Company Admin cannot access Platform Owner endpoints
    await request(app.getHttpServer()).get('/api/v1/tenants').set('Cookie', cookieA).expect(403);
    await request(app.getHttpServer()).get('/api/v1/subscriptions/plans/manage').set('Cookie', cookieA).expect(403);

    // Invite signatory user in Tenant A and verify role restriction
    const signatoryEmail = `sig.member.${suffix}@example.com`;
    await request(app.getHttpServer())
      .post('/api/v1/auth/team/invite')
      .set('Cookie', cookieA)
      .send({ email: signatoryEmail, role_name: 'Signatory', department: 'Legal' })
      .expect(201);

    const inviteEmailEvent = [...sentEmails]
      .reverse()
      .find((e) => e.to === signatoryEmail);
    const inviteUrl = (inviteEmailEvent?.payload?.inviteUrl || inviteEmailEvent?.payload?.acceptUrl) as string;
    expect(inviteUrl).toBeTruthy();
    const inviteToken = new URL(inviteUrl).searchParams.get('token') || new URL(inviteUrl).searchParams.get('invite_token');
    expect(inviteToken).toBeTruthy();

    const acceptRes = await request(app.getHttpServer())
      .post('/api/v1/auth/accept-invite')
      .send({ token: inviteToken, password, full_name: 'Signatory Member' })
      .expect(200);
    const cookieSig = extractSessionCookie(acceptRes);

    // Signatory must be blocked from admin-only team invite & branding update
    await request(app.getHttpServer())
      .post('/api/v1/auth/team/invite')
      .set('Cookie', cookieSig)
      .send({ email: `blocked.${suffix}@example.com`, role_name: 'Staff', department: 'HR' })
      .expect(403);

    // Company Admin CAN update branding, Signatory CANNOT
    await request(app.getHttpServer())
      .patch('/api/v1/tenants/current/branding')
      .set('Cookie', cookieA)
      .send({ brandColor: '#112233' })
      .expect(200);

    await request(app.getHttpServer())
      .patch('/api/v1/tenants/current/branding')
      .set('Cookie', cookieSig)
      .send({ brandColor: '#112233' })
      .expect(403);
  });
});
