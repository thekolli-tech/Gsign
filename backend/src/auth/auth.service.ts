import {
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';
import { EmailService } from '../notifications/email.service';
import { CryptoService } from './crypto.service';
import { MfaService } from './mfa.service';
import { SessionService, ActiveSession } from './session.service';
import { LoginDto } from './dto/login.dto';
import { VerifyMfaDto } from './dto/verify-mfa.dto';
import { RecoveryCodeDto } from './dto/recovery-code.dto';
import { RegisterCompanyDto } from './dto/register-company.dto';
import { CompleteCompanySetupDto } from './dto/complete-company-setup.dto';
import { createCheckoutAccessToken } from '../payments/checkout-token.util';
import { ChangePasswordDto } from './dto/change-password.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import * as crypto from 'crypto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly crypto: CryptoService,
    private readonly mfaService: MfaService,
    private readonly sessionService: SessionService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private getEmailService(): EmailService {
    return this.emailService ?? new EmailService(this.db, this.redis);
  }

  private async ensureEnvConfiguredSuperAdmin(normalizedEmail: string): Promise<boolean> {
    const ownerEmail = process.env.GSIGN_OWNER_EMAIL?.trim().toLowerCase();
    const ownerPassword = process.env.GSIGN_OWNER_INITIAL_PASSWORD;
    if (!ownerEmail || !ownerPassword || ownerEmail !== normalizedEmail) {
      return false;
    }

    const passwordHash = await this.crypto.hashPassword(ownerPassword);
    await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `INSERT INTO users (email, password_hash, full_name, phone_number, is_super_admin, is_platform_owner, must_change_password, is_active, email_verified_at)
         VALUES ($1, $2, 'Genemax Platform Owner', '+91 99000 00000', true, true, false, true, NOW())
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [normalizedEmail, passwordHash],
      );
      if (res.rows[0]?.id) {
        await client.query(
          `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, reason, metadata)
           VALUES ($1, $2, 'PLATFORM_OWNER', 'ADMIN_BOOTSTRAP', 'USER', $3, 'Auto-provisioned Platform Owner from environment', '{"provider":"env_bootstrap"}')`,
          [res.rows[0].id, normalizedEmail, res.rows[0].id],
        );
      }
    });
    return true;
  }

  private async ensureEnvConfiguredCompanyAdmin(
    normalizedEmail: string,
    attemptedPassword?: string,
  ): Promise<boolean> {
    const teamEmail = process.env.GSIGN_TEAM_ADMIN_EMAIL?.trim().toLowerCase();
    const teamPassword =
      process.env.GSIGN_TEAM_ADMIN_PASSWORD?.trim() ||
      process.env.GSIGN_COMPANY_ADMIN_PASSWORD?.trim();
    const companyEmail = process.env.GSIGN_COMPANY_ADMIN_EMAIL?.trim().toLowerCase();
    const companyPassword =
      process.env.GSIGN_COMPANY_ADMIN_PASSWORD?.trim() || teamPassword;

    const candidates: Array<{
      email: string;
      password: string;
      fullName: string;
      phone: string;
    }> = [];
    if (teamEmail && teamPassword) {
      candidates.push({
        email: teamEmail,
        password: teamPassword,
        fullName: 'Genemax IT Solution Team',
        phone: '+91 99000 00001',
      });
    }
    if (companyEmail && companyPassword) {
      candidates.push({
        email: companyEmail,
        password: companyPassword,
        fullName: 'Genemax IT Solution Workspace Admin',
        phone: '+91 99000 00002',
      });
    }

    const match = candidates.find((c) => c.email === normalizedEmail);
    if (!match) {
      return false;
    }

    await this.db.executeAsSuperAdmin(async (client) => {
      // 1. Locate existing Genemax tenant or create
      const tenantRes = await client.query(
        `SELECT id FROM tenants 
         WHERE contact_email = $1 OR slug = 'genemax-it-solution' OR slug = 'genemax' OR name ILIKE '%Genemax%' 
         ORDER BY created_at ASC LIMIT 1`,
        [normalizedEmail],
      );

      let tenantId: string;
      if (tenantRes.rows.length > 0) {
        tenantId = tenantRes.rows[0].id;
        await client.query(`UPDATE tenants SET status = 'Active', updated_at = NOW() WHERE id = $1`, [tenantId]);
      } else {
        const insTenant = await client.query(
          `INSERT INTO tenants (name, slug, contact_email, contact_phone, status)
           VALUES ('Genemax IT Solution Private Limited', 'genemax-it-solution', $1, $2, 'Active')
           ON CONFLICT (slug) DO UPDATE SET status = 'Active'
           RETURNING id`,
          [normalizedEmail, match.phone],
        );
        tenantId = insTenant.rows[0].id;
      }

      // 2. Locate or create user
      let userId: string | null = null;
      const existingRes = await client.query(
        `SELECT id, is_super_admin FROM users WHERE email = $1`,
        [normalizedEmail],
      );

      if (existingRes.rows[0]?.id) {
        userId = existingRes.rows[0].id;
        if (existingRes.rows[0].is_super_admin) {
          await client.query(
            `UPDATE users SET is_super_admin = false, is_platform_owner = false WHERE id = $1`,
            [userId],
          );
        }
      } else {
        const passwordToHash =
          attemptedPassword && attemptedPassword.length >= 6
            ? attemptedPassword
            : match.password;
        const passwordHash = await this.crypto.hashPassword(passwordToHash);
        const userRes = await client.query(
          `INSERT INTO users (email, password_hash, full_name, phone_number, is_super_admin, is_platform_owner, must_change_password, is_active, email_verified_at)
           VALUES ($1, $2, $3, $4, false, false, false, true, NOW())
           RETURNING id`,
          [normalizedEmail, passwordHash, match.fullName, match.phone],
        );
        userId = userRes.rows[0]?.id || null;
      }

      if (!userId) return;

      // 3. Ensure role and active membership
      const roleRes = await client.query(
        `SELECT id FROM roles WHERE name = 'Company Admin' AND is_system_role = true LIMIT 1`,
      );
      if (roleRes.rows[0]?.id) {
        await client.query(
          `INSERT INTO tenant_memberships (tenant_id, user_id, role_id, department, status)
           VALUES ($1, $2, $3, 'Executive', 'Active')
           ON CONFLICT (tenant_id, user_id) DO UPDATE SET status = 'Active', role_id = EXCLUDED.role_id`,
          [tenantId, userId, roleRes.rows[0].id],
        );
      }

      // 4. Ensure tenant subscription is present; preserve paid plan if already exists
      const existingSub = await client.query(
        `SELECT id FROM tenant_subscriptions WHERE tenant_id = $1::uuid LIMIT 1`,
        [tenantId],
      );
      if (existingSub.rows.length === 0) {
        const planRes = await client.query(
          `SELECT id FROM subscription_plans WHERE slug = 'starter' AND is_active = true LIMIT 1`,
        );
        if (planRes.rows[0]?.id) {
          await client.query(
            `INSERT INTO tenant_subscriptions (tenant_id, plan_id, billing_cycle, status, current_period_start, current_period_end)
             VALUES ($1, $2, 'monthly', 'ACTIVE', NOW(), NOW() + INTERVAL '30 days')
             ON CONFLICT (tenant_id) DO NOTHING`,
            [tenantId, planRes.rows[0].id],
          );
        }
      }
    });

    return true;
  }

  /**
   * Primary User Login
   */
  async login(
    dto: LoginDto,
    ipAddress: string,
    userAgent: string
  ): Promise<{
    mfa_required: boolean;
    mfa_token?: string;
    session?: ActiveSession;
  }> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    // 1. Login attempt rate-limiting protection (OWASP standard: 5 failed attempts locks for 15m)
    const rateLimitKey = `rate:login:${normalizedEmail}`;
    const failedAttempts = Number((await this.redis.get(rateLimitKey)) || 0);
    if (failedAttempts >= 5) {
      throw new ForbiddenException(
        'Too many failed login attempts. Account temporarily locked for 15 minutes.'
      );
    }

    // 2. Fetch user (and auto-provision env-configured super admin if not yet seeded)
    let userRes = await this.db.query(
      `SELECT id, email, password_hash, full_name, is_super_admin, is_active 
       FROM users WHERE email = $1`,
      [normalizedEmail]
    );

    if (
      (userRes.rows.length === 0 &&
        ((await this.ensureEnvConfiguredSuperAdmin(normalizedEmail)) ||
          (await this.ensureEnvConfiguredCompanyAdmin(normalizedEmail, dto.password)))) ||
      (userRes.rows[0]?.is_super_admin &&
        (normalizedEmail === (process.env.GSIGN_TEAM_ADMIN_EMAIL || 'genemaxit@gmail.com').trim().toLowerCase() ||
          normalizedEmail === process.env.GSIGN_COMPANY_ADMIN_EMAIL?.trim().toLowerCase()) &&
        (await this.ensureEnvConfiguredCompanyAdmin(normalizedEmail, dto.password)))
    ) {
      userRes = await this.db.query(
        `SELECT id, email, password_hash, full_name, is_super_admin, is_active 
         FROM users WHERE email = $1`,
        [normalizedEmail]
      );
    }

    if (userRes.rows.length === 0) {
      await this.redis.incr(rateLimitKey);
      await this.redis.expire(rateLimitKey, 900); // 15 mins
      throw new UnauthorizedException('Invalid email or password');
    }

    const user = userRes.rows[0];

    if (!user.is_active) {
      throw new ForbiddenException('User account has been deactivated. Please contact your administrator.');
    }

    // 3. Verify Argon2id Password Hash
    const isPasswordValid = await this.crypto.verifyPassword(dto.password, user.password_hash);
    if (!isPasswordValid) {
      await this.redis.incr(rateLimitKey);
      await this.redis.expire(rateLimitKey, 900);
      throw new UnauthorizedException('Invalid email or password');
    }

    // Clear failed login attempts counter on successful password match
    await this.redis.del(rateLimitKey);

    // 4. Check if Administrator MFA is configured & enabled
    const mfaRes = await this.db.query(
      `SELECT is_enabled FROM user_mfa_configs WHERE user_id = $1`,
      [user.id]
    );

    const isMfaEnabled = mfaRes.rows.length > 0 && mfaRes.rows[0].is_enabled;

    if (isMfaEnabled) {
      // Create ephemeral 5-minute MFA verification token in Redis
      const mfaToken = `mfa_tok_${this.crypto.generateToken(24)}`;
      await this.redis.setex(
        `mfa:pending:${mfaToken}`,
        300, // 5 min TTL
        JSON.stringify({ userId: user.id, email: user.email })
      );

      return {
        mfa_required: true,
        mfa_token: mfaToken,
      };
    }

    // 5. If MFA not enabled, establish session immediately
    const tenantId = await this.resolveDefaultTenantId(user.id, user.is_super_admin);
    const session = await this.sessionService.createSession(
      user.id,
      tenantId,
      ipAddress,
      userAgent
    );

    return {
      mfa_required: false,
      session,
    };
  }

  /**
   * Verify TOTP code during 2-Step Login
   */
  async verifyMfaLogin(
    dto: VerifyMfaDto,
    ipAddress: string,
    userAgent: string
  ): Promise<ActiveSession> {
    const rawPending = await this.redis.get(`mfa:pending:${dto.mfa_token}`);
    if (!rawPending) {
      throw new UnauthorizedException('MFA verification token expired or invalid. Please sign in again.');
    }

    const { userId } = JSON.parse(rawPending);

    // Fetch encrypted secret
    const mfaRes = await this.db.query(
      `SELECT secret_encrypted, is_enabled FROM user_mfa_configs WHERE user_id = $1`,
      [userId]
    );

    if (mfaRes.rows.length === 0 || !mfaRes.rows[0].is_enabled) {
      throw new UnauthorizedException('MFA is not enabled for this user.');
    }

    const secret = this.crypto.decryptAes256Gcm(mfaRes.rows[0].secret_encrypted);

    const isValid = await this.mfaService.verifyTotp(userId, dto.code, secret);
    if (!isValid) {
      throw new UnauthorizedException('Invalid 6-digit MFA verification code.');
    }

    // Invalidate the ephemeral MFA token
    await this.redis.del(`mfa:pending:${dto.mfa_token}`);

    // Create session
    const userRes = await this.db.query(`SELECT is_super_admin FROM users WHERE id = $1`, [userId]);
    const isSuperAdmin = userRes.rows[0]?.is_super_admin || false;
    const tenantId = await this.resolveDefaultTenantId(userId, isSuperAdmin);

    return this.sessionService.createSession(userId, tenantId, ipAddress, userAgent);
  }

  async createSessionForPasskeyUser(
    userId: string,
    ipAddress: string,
    userAgent: string,
  ): Promise<ActiveSession> {
    const userRes = await this.db.query(`SELECT is_super_admin FROM users WHERE id = $1`, [userId]);
    const isSuperAdmin = userRes.rows[0]?.is_super_admin || false;
    const tenantId = await this.resolveDefaultTenantId(userId, isSuperAdmin);
    return this.sessionService.createSession(userId, tenantId, ipAddress, userAgent);
  }

  /**
   * Emergency Login with Single-Use Backup Recovery Code
   */
  async loginWithRecoveryCode(
    dto: RecoveryCodeDto,
    ipAddress: string,
    userAgent: string
  ): Promise<ActiveSession> {
    const rawPending = await this.redis.get(`mfa:pending:${dto.mfa_token}`);
    if (!rawPending) {
      throw new UnauthorizedException('MFA token has expired or is invalid. Please sign in again.');
    }

    const { userId } = JSON.parse(rawPending);

    // Fetch unused recovery codes for this user
    const codesRes = await this.db.query(
      `SELECT id, code_hash FROM mfa_recovery_codes 
       WHERE user_id = $1 AND used_at IS NULL`,
      [userId]
    );

    if (codesRes.rows.length === 0) {
      throw new UnauthorizedException('No active recovery codes remaining for this account.');
    }

    let matchingCodeId: string | null = null;
    for (const record of codesRes.rows) {
      const match = await this.crypto.verifyRecoveryCode(dto.recovery_code, record.code_hash);
      if (match) {
        matchingCodeId = record.id;
        break;
      }
    }

    if (!matchingCodeId) {
      throw new UnauthorizedException('Invalid recovery code.');
    }

    // Single-use enforcement: Mark code as used immediately
    await this.db.query(
      `UPDATE mfa_recovery_codes SET used_at = NOW() WHERE id = $1`,
      [matchingCodeId]
    );

    // Invalidate the ephemeral MFA token
    await this.redis.del(`mfa:pending:${dto.mfa_token}`);

    // Create authenticated session
    const userRes = await this.db.query(`SELECT is_super_admin FROM users WHERE id = $1`, [userId]);
    const isSuperAdmin = userRes.rows[0]?.is_super_admin || false;
    const tenantId = await this.resolveDefaultTenantId(userId, isSuperAdmin);

    return this.sessionService.createSession(userId, tenantId, ipAddress, userAgent);
  }

  /**
   * Enroll Administrator MFA (Step 1: Generate Secret & QR)
   */
  async enrollMfa(userId: string): Promise<{
    secret: string;
    qr_code_data_url: string;
    otpauth_uri: string;
  }> {
    const userRes = await this.db.query(`SELECT email FROM users WHERE id = $1`, [userId]);
    if (userRes.rows.length === 0) {
      throw new NotFoundException('User not found');
    }
    const userEmail = userRes.rows[0].email;

    const secret = this.mfaService.generateSecret();
    const otpauthUri = this.mfaService.generateOtpAuthUri(userEmail, secret);
    const qrCodeDataUrl = await this.mfaService.generateQrCodeDataUrl(otpauthUri);

    // Encrypt secret with AES-256-GCM
    const encryptedSecret = this.crypto.encryptAes256Gcm(secret);

    // Store unconfirmed MFA config
    await this.db.query(
      `INSERT INTO user_mfa_configs (user_id, secret_encrypted, is_enabled, updated_at)
       VALUES ($1, $2, false, NOW())
       ON CONFLICT (user_id) 
       DO UPDATE SET secret_encrypted = EXCLUDED.secret_encrypted, is_enabled = false, updated_at = NOW();`,
      [userId, encryptedSecret]
    );

    return {
      secret,
      qr_code_data_url: qrCodeDataUrl,
      otpauth_uri: otpauthUri,
    };
  }

  /**
   * Confirm Administrator MFA Enrollment (Step 2: Verify Code & Generate Recovery Codes)
   */
  async verifyMfaEnrollment(
    userId: string,
    code: string
  ): Promise<{
    success: boolean;
    recovery_codes: string[];
  }> {
    const mfaRes = await this.db.query(
      `SELECT secret_encrypted FROM user_mfa_configs WHERE user_id = $1`,
      [userId]
    );

    if (mfaRes.rows.length === 0) {
      throw new BadRequestException('MFA enrollment has not been initiated.');
    }

    const secret = this.crypto.decryptAes256Gcm(mfaRes.rows[0].secret_encrypted);
    const isValid = await this.mfaService.verifyTotp(userId, code, secret);
    if (!isValid) {
      throw new BadRequestException('Invalid 6-digit MFA code. Please enter the current code from your authenticator app.');
    }

    // Generate 8 single-use emergency recovery codes
    const recoveryCodes = this.crypto.generateRecoveryCodes(8);

    // Clear old recovery codes
    await this.db.query(`DELETE FROM mfa_recovery_codes WHERE user_id = $1`, [userId]);

    // Hash and store each recovery code
    for (const rCode of recoveryCodes) {
      const codeHash = await this.crypto.hashRecoveryCode(rCode);
      await this.db.query(
        `INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES ($1, $2)`,
        [userId, codeHash]
      );
    }

    // Enable MFA
    await this.db.query(
      `UPDATE user_mfa_configs 
       SET is_enabled = true, confirmed_at = NOW(), updated_at = NOW() 
       WHERE user_id = $1`,
      [userId]
    );

    return {
      success: true,
      recovery_codes: recoveryCodes,
    };
  }

  /**
   * Disables Administrator MFA (requires re-authentication)
   */
  async disableMfa(
    userId: string,
    password: string,
    code?: string
  ): Promise<{ success: boolean; message: string }> {
    const userRes = await this.db.query(
      `SELECT password_hash FROM users WHERE id = $1`,
      [userId]
    );
    if (userRes.rows.length === 0) throw new NotFoundException('User not found');

    const isPasswordValid = await this.crypto.verifyPassword(password, userRes.rows[0].password_hash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Re-authentication failed: incorrect password');
    }

    if (code) {
      const mfaRes = await this.db.query(
        `SELECT secret_encrypted FROM user_mfa_configs WHERE user_id = $1 AND is_enabled = true`,
        [userId]
      );
      if (mfaRes.rows.length > 0) {
        const secret = this.crypto.decryptAes256Gcm(mfaRes.rows[0].secret_encrypted);
        const isValid = await this.mfaService.verifyTotp(userId, code, secret);
        if (!isValid) {
          throw new UnauthorizedException('Invalid MFA verification code');
        }
      }
    }

    await this.db.query(
      `UPDATE user_mfa_configs SET is_enabled = false, confirmed_at = NULL WHERE user_id = $1`,
      [userId]
    );
    await this.db.query(`DELETE FROM mfa_recovery_codes WHERE user_id = $1`, [userId]);

    return {
      success: true,
      message: 'MFA has been successfully disabled.',
    };
  }

  /**
   * User Logout
   */
  async logout(sessionId: string): Promise<void> {
    await this.sessionService.revokeSession(sessionId);
  }

  /**
   * 1. Register Company (Creates pending registration + email verification token)
   */
  async registerCompany(dto: RegisterCompanyDto) {
    if (!dto.terms_accepted) {
      throw new BadRequestException('You must accept the Terms and Privacy Policy to register.');
    }

    const businessEmail = dto.business_email.trim().toLowerCase();
    const adminEmail = dto.admin_email.trim().toLowerCase();

    // Check if admin user already exists
    const existingUser = await this.db.query('SELECT id FROM users WHERE email = $1', [adminEmail]);
    if (existingUser.rows.length > 0) {
      throw new BadRequestException('A user with this work email already exists. Please sign in instead.');
    }

    // Check if company registration already completed
    const existingReg = await this.db.query(
      `SELECT id, status FROM company_registrations WHERE business_email = $1 OR admin_email = $2`,
      [businessEmail, adminEmail]
    );
    if (existingReg.rows.length > 0 && existingReg.rows[0].status === 'COMPLETED') {
      throw new BadRequestException('A company with this business email is already registered.');
    }

    const passwordHash = await this.crypto.hashPassword(dto.password);
    const billingCycle = dto.billing_cycle || 'monthly';

    // Insert or update pending registration
    const regRes = await this.db.query(
      `INSERT INTO company_registrations (
        company_name, display_name, business_email, business_phone, country, state, city,
        address, website, admin_full_name, admin_email, admin_password_hash, selected_plan_id, billing_cycle, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'PENDING_VERIFICATION')
      ON CONFLICT (business_email) DO UPDATE SET
        company_name = EXCLUDED.company_name,
        display_name = EXCLUDED.display_name,
        business_phone = EXCLUDED.business_phone,
        address = EXCLUDED.address,
        admin_full_name = EXCLUDED.admin_full_name,
        admin_email = EXCLUDED.admin_email,
        admin_password_hash = EXCLUDED.admin_password_hash,
        selected_plan_id = EXCLUDED.selected_plan_id,
        billing_cycle = EXCLUDED.billing_cycle,
        status = 'PENDING_VERIFICATION',
        updated_at = NOW()
      RETURNING id;`,
      [
        dto.company_name.trim(),
        dto.display_name.trim(),
        businessEmail,
        dto.business_phone.trim(),
        dto.country.trim(),
        dto.state.trim(),
        dto.city.trim(),
        dto.address.trim(),
        dto.website ? dto.website.trim() : null,
        dto.admin_full_name.trim(),
        adminEmail,
        passwordHash,
        dto.selected_plan_id || null,
        billingCycle,
      ]
    );

    const regId = regRes.rows[0].id;

    // Generate single-use expiring verification token (32 bytes)
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    // Invalidate old tokens for this registration
    await this.db.query('DELETE FROM email_verification_tokens WHERE registration_id = $1', [regId]);

    // Store token valid for 24 hours
    await this.db.query(
      `INSERT INTO email_verification_tokens (registration_id, email, token_hash, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '24 hours');`,
      [regId, adminEmail, tokenHash]
    );

    const appBaseUrl = (process.env.APP_URL || 'https://www.gsign.in').replace(/\/+$/, '');
    const verifyUrl = `${appBaseUrl}/?verify_token=${rawToken}`;
    const delivery = await this.getEmailService().sendNotification({
      template: 'email_verification',
      to: adminEmail,
      idempotencyKey: `email_verify:${regId}`,
      payload: {
        recipientName: dto.admin_full_name.trim(),
        companyName: dto.company_name.trim(),
        verifyUrl,
        verificationToken: rawToken,
      },
      safeMetadata: { registration_id: regId },
    });

    return {
      success: true,
      message: 'Company registration received. An email verification link has been sent.',
      registration_id: regId,
      email_delivery: {
        sent: delivery.delivered,
        status: delivery.deliveryStatus,
        error: delivery.errorCode,
      },
      ...(process.env.NODE_ENV !== 'production' ? { verification_token: rawToken } : {}),
    };
  }

  /**
   * 2. Verify Email via Single-Use Token
   */
  async verifyEmail(token: string) {
    if (!token || typeof token !== 'string') {
      throw new BadRequestException('Verification token is required.');
    }

    const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');

    const tokenRes = await this.db.query(
      `SELECT id, registration_id, expires_at, used_at 
       FROM email_verification_tokens 
       WHERE token_hash = $1`,
      [tokenHash]
    );

    if (tokenRes.rows.length === 0) {
      throw new BadRequestException('Invalid verification token.');
    }

    const tokenRow = tokenRes.rows[0];
    if (tokenRow.used_at) {
      throw new BadRequestException('This verification token has already been used.');
    }

    if (new Date(tokenRow.expires_at) < new Date()) {
      throw new BadRequestException('Verification token has expired. Please request a new registration link.');
    }

    // Mark token used
    await this.db.query('UPDATE email_verification_tokens SET used_at = NOW() WHERE id = $1', [tokenRow.id]);

    // Update company registration status
    const regUpd = await this.db.query(
      `UPDATE company_registrations
       SET status = 'EMAIL_VERIFIED', updated_at = NOW()
       WHERE id = $1
       RETURNING id, company_name, admin_email, admin_full_name`,
      [tokenRow.registration_id],
    );
    const regRow = regUpd.rows[0] || {};

    return {
      success: true,
      message: 'Email address verified successfully. Please choose your subscription plan to complete registration.',
      registration_id: tokenRow.registration_id,
      company_name: regRow.company_name || undefined,
      admin_email: regRow.admin_email || undefined,
      admin_full_name: regRow.admin_full_name || undefined,
    };
  }

  /**
   * 3. Complete Company Setup (Select Plan, Provision Tenant, Create First Admin, Create Subscription Awaiting Payment)
   * NO FREE TRIAL CREATED: Workspace remains in PAYMENT_PENDING state until payment is verified.
   */
  async completeCompanySetup(dto: CompleteCompanySetupDto) {
    const regRes = await this.db.query(
      `SELECT * FROM company_registrations WHERE id = $1`,
      [dto.registration_id]
    );

    if (regRes.rows.length === 0) {
      throw new NotFoundException('Company registration not found.');
    }

    const reg = regRes.rows[0];
    if (reg.status !== 'EMAIL_VERIFIED') {
      throw new BadRequestException(
        `Cannot complete setup: Registration status is '${reg.status}'. Email verification is required first.`
      );
    }

    // Verify paid plan
    const planRes = await this.db.query(
      `SELECT id, name, slug FROM subscription_plans WHERE id = $1 AND is_active = true`,
      [dto.plan_id]
    );
    if (planRes.rows.length === 0) {
      throw new BadRequestException('Selected subscription plan is invalid or inactive.');
    }
    const plan = planRes.rows[0];
    if (plan.slug === 'enterprise') {
      throw new BadRequestException(
        'Enterprise plans require custom sales onboarding and cannot enter self-serve paid checkout.',
      );
    }

    // Create Tenant and first Company Admin
    const slugBase = reg.company_name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').slice(0, 48);
    const tenantSlug = `${slugBase}-${Date.now().toString().slice(-6)}`;

    // Begin isolated provisioning transaction
    const client = await this.db.getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL app.is_super_admin = 'true';");

      // 1. Create Tenant with Payment_Pending status
      const tenantRes = await client.query(
        `INSERT INTO tenants (name, slug, contact_email, contact_phone, status)
         VALUES ($1, $2, $3, $4, 'Payment_Pending')
         RETURNING id;`,
        [reg.company_name, tenantSlug, reg.business_email, reg.business_phone]
      );
      const tenantId = tenantRes.rows[0].id;

      // 2. Create First Company Administrator (CANNOT BE SUPER ADMIN OR PLATFORM OWNER)
      const userRes = await client.query(
        `INSERT INTO users (
           email, password_hash, full_name, phone_number, is_super_admin, is_platform_owner, is_active, email_verified_at
         ) VALUES ($1, $2, $3, $4, false, false, true, NOW())
         ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
         RETURNING id;`,
        [reg.admin_email, reg.admin_password_hash, reg.admin_full_name, reg.business_phone]
      );
      const adminUserId = userRes.rows[0].id;

      // 3. Link Company Admin role in tenant_memberships
      const roleRes = await client.query(`SELECT id FROM roles WHERE name = 'Company Admin' LIMIT 1;`);
      const companyAdminRoleId = roleRes.rows[0].id;

      await client.query(
        `INSERT INTO tenant_memberships (tenant_id, user_id, role_id, department, status)
         VALUES ($1, $2, $3, 'Executive', 'Active')
         ON CONFLICT (tenant_id, user_id) DO NOTHING;`,
        [tenantId, adminUserId, companyAdminRoleId]
      );

      // 4. Create Subscription with status 'PAYMENT_PENDING' (NO FREE TRIAL)
      await client.query(
        `INSERT INTO tenant_subscriptions (tenant_id, plan_id, billing_cycle, status)
         VALUES ($1, $2, $3, 'PAYMENT_PENDING')
         ON CONFLICT (tenant_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = 'PAYMENT_PENDING';`,
        [tenantId, plan.id, dto.billing_cycle || 'monthly']
      );

      // 5. Update registration record
      await client.query(
        `UPDATE company_registrations 
         SET status = 'PAYMENT_PENDING', tenant_id = $1, admin_user_id = $2, selected_plan_id = $3, billing_cycle = $4, updated_at = NOW()
         WHERE id = $5;`,
        [tenantId, adminUserId, plan.id, dto.billing_cycle || 'monthly', reg.id]
      );

      await client.query('COMMIT');

      await this.getEmailService()
        .sendNotification({
          template: 'company_registration_ack',
          to: reg.admin_email,
          tenantId,
          idempotencyKey: `reg_ack:${reg.id}`,
          payload: {
            recipientName: reg.admin_full_name || 'Administrator',
            companyName: reg.company_name,
          },
          safeMetadata: { registration_id: reg.id },
        })
        .catch(() => {});

      return {
        success: true,
        message: 'Company workspace provisioned. Paid subscription payment required to activate access.',
        tenant_id: tenantId,
        admin_email: reg.admin_email,
        subscription_status: 'PAYMENT_PENDING',
        plan_name: plan.name,
        checkout_access_token: createCheckoutAccessToken(reg.id, reg.admin_email),
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * 4. Change Password (enforces password change on first login or user request)
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const userRes = await this.db.query(
      `SELECT id, password_hash FROM users WHERE id = $1`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      throw new NotFoundException('User not found.');
    }

    const user = userRes.rows[0];
    const isCurrentValid = await this.crypto.verifyPassword(dto.current_password, user.password_hash);
    if (!isCurrentValid) {
      throw new UnauthorizedException('Current password does not match.');
    }

    const newHash = await this.crypto.hashPassword(dto.new_password);
    await this.db.query(
      `UPDATE users SET password_hash = $1, must_change_password = false, updated_at = NOW() WHERE id = $2`,
      [newHash, userId]
    );

    return {
      success: true,
      message: 'Password updated successfully. You may now continue using your account.',
    };
  }

  /**
   * 4.1 Request 6-digit Email OTP for Forgot Password
   */
  async requestPasswordResetOtp(emailInput: string) {
    const email = emailInput.trim().toLowerCase();

    // Enforce 60s cooldown and 15-minute request cap per email
    const cooldownKey = `pwd_reset_cooldown:${email}`;
    const inCooldown = await this.redis.get(cooldownKey).catch(() => null);
    if (inCooldown) {
      throw new HttpException(
        'Please wait 60 seconds before requesting another password reset code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const rateKey = `rate:pwd_reset:${email}`;
    const count = await this.redis.incr(rateKey).catch(() => 1);
    if (count === 1) {
      await this.redis.expire(rateKey, 900).catch(() => {});
    }
    if (count > 5) {
      throw new HttpException(
        'Too many password reset requests. Please try again in 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.redis.setex(cooldownKey, 60, '1').catch(() => {});

    // Check active user by email (or company_registrations admin_user_id)
    const userRes = await this.db.query(
      `SELECT u.id, u.email, u.full_name, u.is_active
       FROM users u
       WHERE LOWER(u.email) = $1
       LIMIT 1`,
      [email]
    );

    let user = userRes.rows[0];
    if (!user) {
      const regRes = await this.db.query(
        `SELECT u.id, u.email, u.full_name, u.is_active
         FROM company_registrations cr
         JOIN users u ON cr.admin_user_id = u.id
         WHERE LOWER(cr.business_email) = $1 OR LOWER(cr.admin_email) = $1
         LIMIT 1`,
        [email]
      );
      user = regRes.rows[0];
    }

    if (user && user.is_active) {
      const otp = crypto.randomInt(100000, 1000000).toString();
      const otpHash = crypto.createHash('sha256').update(otp).digest('hex');

      await this.redis.setex(
        `pwd_reset_otp:${email}`,
        600,
        JSON.stringify({ userId: user.id, otpHash, attempts: 0 })
      );

      await this.getEmailService().sendNotification({
        template: 'password_reset',
        to: user.email,
        payload: {
          recipientName: user.full_name || 'User',
          otp,
          expiresMinutes: 10,
        },
        safeMetadata: { user_id: user.id },
      });

      if (process.env.NODE_ENV !== 'production') {
        return {
          success: true,
          message: 'A 6-digit verification OTP has been sent to your registered email.',
          dev_otp_preview: otp,
        };
      }
    }

    return {
      success: true,
      message: 'If an active account exists for that email, a 6-digit verification OTP has been sent.',
    };
  }

  /**
   * 4.2 Verify 6-digit Email OTP and issue single-use reset token
   */
  async verifyPasswordResetOtp(emailInput: string, otpInput: string) {
    const email = emailInput.trim().toLowerCase();
    const otp = otpInput.trim();
    const redisKey = `pwd_reset_otp:${email}`;
    const raw = await this.redis.get(redisKey);

    if (!raw) {
      throw new BadRequestException('OTP expired or not requested. Please request a new code.');
    }

    const record = JSON.parse(raw) as { userId: string; otpHash: string; attempts: number };
    if (record.attempts >= 5) {
      await this.redis.del(redisKey);
      throw new BadRequestException('Too many invalid OTP attempts. Please request a new code.');
    }

    const candidateHash = crypto.createHash('sha256').update(otp).digest('hex');
    const valid =
      candidateHash.length === record.otpHash.length &&
      crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(record.otpHash, 'hex'));

    if (!valid) {
      record.attempts += 1;
      const ttl = await this.redis.ttl(redisKey);
      await this.redis.setex(redisKey, ttl > 0 ? ttl : 300, JSON.stringify(record));
      throw new BadRequestException('Invalid verification OTP. Please check the code and try again.');
    }

    // Consume OTP and issue single-use reset token (10 min TTL)
    await this.redis.del(redisKey);
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    await this.redis.setex(`pwd_reset_token:${resetTokenHash}`, 600, record.userId);

    return {
      verified: true,
      reset_token: resetToken,
      message: 'OTP verified. You may now set a new password.',
    };
  }

  /**
   * 4.3 Reset Password using verified single-use reset token
   */
  async resetPasswordWithOtp(resetToken: string, newPassword: string) {
    const tokenHash = crypto.createHash('sha256').update(resetToken.trim()).digest('hex');
    const tokenKey = `pwd_reset_token:${tokenHash}`;
    const userId = await this.redis.get(tokenKey);

    if (!userId) {
      throw new BadRequestException('Password reset session expired or invalid. Please restart the OTP flow.');
    }

    await this.redis.del(tokenKey);
    const newHash = await this.crypto.hashPassword(newPassword);

    const updated = await this.db.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = false, updated_at = NOW()
       WHERE id = $2
       RETURNING email`,
      [newHash, userId]
    );

    if (updated.rows.length === 0) {
      throw new NotFoundException('User account not found.');
    }

    await this.sessionService.revokeAllUserSessions(userId);

    await this.db.executeAsSuperAdmin(async (client) => {
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, reason)
         VALUES ($1, $2, 'USER', 'PASSWORD_RESET_OTP', 'USER', $3, 'Password reset completed via verified email OTP');`,
        [userId, updated.rows[0].email, userId]
      );
    });

    return {
      success: true,
      message: 'Your password has been updated successfully. Please sign in with your new password.',
    };
  }

  /**
   * 5. Invite Employee to Company Workspace
   */
  async inviteMember(inviter: any, dto: InviteMemberDto) {
    if (!inviter.tenantId) {
      throw new BadRequestException('Invitations must be sent from within an active company tenant context.');
    }

    // SECURITY CHECK: Company admins CANNOT assign PLATFORM_OWNER or Super Admin roles
    if (dto.role_name === 'PLATFORM_OWNER' || dto.role_name === 'Super Admin') {
      throw new ForbiddenException('Company administrators cannot assign platform administration privileges.');
    }

    const roleRes = await this.db.query(
      `SELECT id, name FROM roles
       WHERE name = $1 AND (is_system_role = true OR tenant_id = $2::uuid)
       LIMIT 1`,
      [dto.role_name, inviter.tenantId],
    );
    if (roleRes.rows.length === 0) {
      throw new BadRequestException(`Role '${dto.role_name}' does not exist.`);
    }
    const role = roleRes.rows[0];

    const inviteeEmail = dto.email.trim().toLowerCase();
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const tenantName = await this.db.executeWithTenantContext(inviter.tenantId, async (client) => {
      const tRes = await client.query(
        `SELECT name, status, (to_jsonb(t)->>'deleted_at') AS deleted_at FROM tenants t WHERE t.id = $1 FOR UPDATE;`,
        [inviter.tenantId],
      );
      const tRow = tRes.rows[0];
      if (!tRow || tRow.deleted_at || tRow.status === 'Archived') {
        throw new ForbiddenException('Cannot send invitations for an archived workspace.');
      }

      const existingActiveMember = await client.query(
        `SELECT tm.id
         FROM tenant_memberships tm
         JOIN users u ON u.id = tm.user_id
         WHERE tm.tenant_id = $1::uuid AND LOWER(u.email) = LOWER($2) AND tm.status = 'Active'
         LIMIT 1`,
        [inviter.tenantId, inviteeEmail],
      );
      if (existingActiveMember.rows.length > 0) {
        throw new BadRequestException('This user is already an active member of this workspace.');
      }

      if (!inviter?.isPlatformOwner) {
        const subRes = await client.query(
          `SELECT sp.name AS plan_name, sp.max_users
           FROM tenant_subscriptions ts
           JOIN subscription_plans sp ON sp.id = ts.plan_id
           WHERE ts.tenant_id = $1::uuid
             AND UPPER(ts.status) = 'ACTIVE'
             AND (ts.current_period_end IS NULL OR ts.current_period_end > NOW())
           ORDER BY ts.updated_at DESC NULLS LAST, ts.created_at DESC
           LIMIT 1`,
          [inviter.tenantId],
        );
        const activeSub = subRes.rows[0];
        if (!activeSub) {
          throw new ForbiddenException('An active subscription plan is required to invite team members.');
        }
        const maxUsers = Number(activeSub.max_users);
        if (maxUsers !== -1) {
          const seatRes = await client.query(
            `SELECT
               (SELECT COUNT(*)::int FROM tenant_memberships WHERE tenant_id = $1::uuid AND status = 'Active') AS active_users,
               (SELECT COUNT(*)::int FROM invitations WHERE tenant_id = $1::uuid AND accepted_at IS NULL AND expires_at > NOW() AND email <> $2) AS pending_invites`,
            [inviter.tenantId, inviteeEmail],
          );
          const usedSeats = Number(seatRes.rows[0]?.active_users ?? 0) + Number(seatRes.rows[0]?.pending_invites ?? 0);
          if (usedSeats >= maxUsers) {
            throw new ConflictException({
              message: `Seat limit (${maxUsers}) reached for the ${activeSub.plan_name} plan (including pending invitations). Please upgrade your subscription or revoke an unused invitation.`,
              error_code: 'USER_LIMIT_EXCEEDED',
              limit: maxUsers,
              used: usedSeats,
            });
          }
        }
      }

      // Expire any previous unaccepted invitations for the same email in this tenant
      await client.query(
        `DELETE FROM invitations WHERE tenant_id = $1 AND email = $2 AND accepted_at IS NULL;`,
        [inviter.tenantId, inviteeEmail],
      );
      await client.query(
        `INSERT INTO invitations (tenant_id, email, role_id, department, token_hash, expires_at, created_by)
         VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '7 days', $6);`,
        [inviter.tenantId, inviteeEmail, role.id, dto.department.trim(), tokenHash, inviter.id]
      );
      return tRow.name || 'your company workspace';
    });

    const appBaseUrl = (process.env.APP_URL || 'https://www.gsign.in').replace(/\/+$/, '');
    const inviteUrl = `${appBaseUrl}/?invite_token=${rawToken}`;
    const delivery = await this.getEmailService().sendNotification({
      template: 'employee_invitation',
      to: inviteeEmail,
      tenantId: inviter.tenantId,
      idempotencyKey: `emp_invite:${tokenHash.slice(0, 24)}`,
      payload: {
        tenantName,
        roleName: role.name,
        department: dto.department.trim(),
        inviteUrl,
      },
      safeMetadata: { role_name: role.name, department: dto.department.trim() },
    });

    return {
      success: true,
      message: 'Employee invitation created successfully.',
      email_delivery: {
        sent: delivery.delivered,
        status: delivery.deliveryStatus,
        error: delivery.errorCode,
      },
      ...(process.env.NODE_ENV !== 'production' ? { invitation_token: rawToken } : {}),
    };
  }

  /**
   * 5.1 List pending/recent invitations for current tenant
   */
  async listInvitations(tenantId: string | null) {
    if (!tenantId) {
      return [];
    }
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT i.id, i.email, r.name AS role_name, i.department, i.expires_at, i.accepted_at, i.created_at
         FROM invitations i
         JOIN roles r ON r.id = i.role_id
         WHERE i.tenant_id = $1::uuid
         ORDER BY i.created_at DESC
         LIMIT 50`,
        [tenantId],
      );
      return res.rows;
    });
  }

  /**
   * 5.2 Validate invitation token metadata (public, read-only, never exposes token)
   */
  async getInviteInfo(rawToken: string) {
    if (!rawToken || rawToken.trim().length < 16) {
      throw new BadRequestException('Invalid invitation token.');
    }
    const tokenHash = crypto.createHash('sha256').update(rawToken.trim()).digest('hex');

    const inviteRes = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `SELECT i.email, i.department, i.expires_at, i.accepted_at,
                r.name AS role_name,
                t.name AS workspace_name, t.status AS tenant_status,
                (to_jsonb(t)->>'deleted_at') AS tenant_deleted_at
         FROM invitations i
         JOIN roles r ON r.id = i.role_id
         JOIN tenants t ON t.id = i.tenant_id
         WHERE i.token_hash = $1
         LIMIT 1`,
        [tokenHash],
      );
    });

    if (inviteRes.rows.length === 0) {
      throw new BadRequestException('Invalid or revoked invitation token.');
    }
    const invite = inviteRes.rows[0];
    if (invite.tenant_deleted_at || invite.tenant_status === 'Archived') {
      throw new ForbiddenException('This company workspace has been archived.');
    }
    if (invite.accepted_at) {
      throw new BadRequestException('This invitation has already been accepted.');
    }
    if (new Date(invite.expires_at) < new Date()) {
      throw new BadRequestException('Invitation has expired. Please request a new invitation.');
    }

    return {
      valid: true,
      email: invite.email,
      workspace_name: invite.workspace_name,
      role_name: invite.role_name,
      department: invite.department,
      expires_at: invite.expires_at,
    };
  }

  /**
   * 6. Accept Employee Invitation (atomic, single-use, establishes authenticated session)
   */
  async acceptInvite(
    dto: AcceptInviteDto,
    ipAddress = '127.0.0.1',
    userAgent = 'Unknown',
  ) {
    const tokenHash = crypto.createHash('sha256').update(dto.token.trim()).digest('hex');

    const inviteRes = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `SELECT i.id, i.tenant_id, i.email, i.role_id, i.department, i.expires_at, i.accepted_at,
                t.status as tenant_status, (to_jsonb(t)->>'deleted_at') as tenant_deleted_at
         FROM invitations i
         JOIN tenants t ON t.id = i.tenant_id
         WHERE i.token_hash = $1
         LIMIT 1`,
        [tokenHash]
      );
    });

    if (inviteRes.rows.length === 0) {
      throw new BadRequestException('Invalid invitation token.');
    }

    const initialInvite = inviteRes.rows[0];
    if (initialInvite.tenant_deleted_at || initialInvite.tenant_status === 'Archived') {
      throw new ForbiddenException('This company workspace has been archived and can no longer accept invitations.');
    }

    const acceptedUserId = await this.db.executeWithTenantContext(initialInvite.tenant_id, async (client) => {
      // Lock tenant row to serialize concurrent seat activation checks
      await client.query(`SELECT id FROM tenants WHERE id = $1::uuid FOR UPDATE`, [initialInvite.tenant_id]);

      // Lock invitation row inside transaction to prevent concurrent reuse
      const lockedRes = await client.query(
        `SELECT id, tenant_id, email, role_id, department, expires_at, accepted_at
         FROM invitations
         WHERE id = $1::uuid
         FOR UPDATE`,
        [initialInvite.id],
      );
      const invite = lockedRes.rows[0];
      if (!invite) {
        throw new BadRequestException('Invalid invitation token.');
      }
      if (invite.accepted_at) {
        throw new BadRequestException('This invitation has already been accepted.');
      }
      if (new Date(invite.expires_at) < new Date()) {
        throw new BadRequestException('Invitation has expired. Please contact your company administrator.');
      }

      // Check if user already exists (never overwrite existing password or reactivate disabled account)
      let userId: string;
      let isExistingUser = false;
      const userRes = await client.query(
        'SELECT id, is_active FROM users WHERE email = $1',
        [invite.email],
      );
      if (userRes.rows.length === 0) {
        const passwordHash = await this.crypto.hashPassword(dto.password);
        const newUser = await client.query(
          `INSERT INTO users (email, password_hash, full_name, is_super_admin, is_platform_owner, is_active, email_verified_at)
           VALUES ($1, $2, $3, false, false, true, NOW())
           RETURNING id;`,
          [invite.email, passwordHash, dto.full_name.trim()],
        );
        userId = newUser.rows[0].id;
      } else {
        isExistingUser = true;
        const existingUser = userRes.rows[0];
        if (!existingUser.is_active) {
          throw new ForbiddenException(
            'This account has been deactivated and cannot accept workspace invitations.',
          );
        }
        userId = existingUser.id;
      }

      // Enforce max_users seat limit before activating membership
      const subRes = await client.query(
        `SELECT sp.name AS plan_name, sp.max_users
         FROM tenant_subscriptions ts
         JOIN subscription_plans sp ON sp.id = ts.plan_id
         WHERE ts.tenant_id = $1::uuid
           AND UPPER(ts.status) = 'ACTIVE'
           AND (ts.current_period_end IS NULL OR ts.current_period_end > NOW())
         ORDER BY ts.updated_at DESC NULLS LAST, ts.created_at DESC
         LIMIT 1`,
        [invite.tenant_id],
      );
      const activeSub = subRes.rows[0];
      if (!activeSub) {
        throw new ForbiddenException('This workspace does not have an active subscription plan.');
      }
      const maxUsers = Number(activeSub.max_users);
      if (maxUsers !== -1) {
        const activeRes = await client.query(
          `SELECT COUNT(*)::int AS active_users
           FROM tenant_memberships
           WHERE tenant_id = $1::uuid AND status = 'Active' AND user_id <> $2::uuid`,
          [invite.tenant_id, userId],
        );
        const activeCount = Number(activeRes.rows[0]?.active_users ?? 0);
        if (activeCount >= maxUsers) {
          throw new ConflictException({
            message: `Workspace seat limit (${maxUsers}) has been reached for the ${activeSub.plan_name} plan. Please contact your administrator.`,
            error_code: 'USER_LIMIT_EXCEEDED',
            limit: maxUsers,
            used: activeCount,
          });
        }
      }

      // Add or activate membership in tenant_memberships
      await client.query(
        `INSERT INTO tenant_memberships (tenant_id, user_id, role_id, department, status)
         VALUES ($1, $2, $3, $4, 'Active')
         ON CONFLICT (tenant_id, user_id) DO UPDATE SET
           role_id = EXCLUDED.role_id,
           department = EXCLUDED.department,
           status = 'Active',
           updated_at = NOW();`,
        [invite.tenant_id, userId, invite.role_id, invite.department],
      );

      // Mark invitation accepted atomically
      await client.query('UPDATE invitations SET accepted_at = NOW() WHERE id = $1::uuid', [invite.id]);

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, reason, ip_address)
         VALUES ($1::uuid, $2, 'USER', 'INVITATION_ACCEPTED', 'USER', $3, $4::uuid, 'Employee accepted workspace invitation', $5)`,
        [userId, invite.email, userId, invite.tenant_id, ipAddress],
      );

      return { userId, isExistingUser };
    });

    const { userId, isExistingUser } = acceptedUserId;

    // Enforce MFA if existing user has MFA enabled (never bypass MFA)
    if (isExistingUser) {
      const mfaRes = await this.db.query(
        `SELECT is_enabled FROM user_mfa_configs WHERE user_id = $1::uuid LIMIT 1`,
        [userId],
      );
      if (mfaRes.rows[0]?.is_enabled) {
        try {
          const mfaToken = `mfa_tok_${this.crypto.generateToken(24)}`;
          await this.redis.setex(
            `mfa:pending:${mfaToken}`,
            300,
            JSON.stringify({ userId, email: initialInvite.email }),
          );
          return {
            success: true,
            mfa_required: true,
            mfa_token: mfaToken,
            message: 'Invitation accepted. Complete MFA verification to access your workspace.',
          };
        } catch (err: any) {
          this.logger.warn(`MFA pending token creation failed after invite acceptance: ${err?.message || 'Redis error'}`);
          return {
            success: true,
            session_pending: true,
            message: 'Invitation accepted. Please sign in normally to complete MFA verification.',
          };
        }
      }
    }

    try {
      const session = await this.sessionService.createSession(
        userId,
        initialInvite.tenant_id,
        ipAddress,
        userAgent,
      );

      return {
        success: true,
        message: 'Invitation accepted successfully. Welcome to your company workspace.',
        session,
      };
    } catch (err: any) {
      this.logger.warn(`Session creation failed after invite acceptance: ${err?.message || 'Session store error'}`);
      return {
        success: true,
        session_pending: true,
        message: 'Invitation accepted, but automatic sign-in is temporarily unavailable. Please sign in with your credentials.',
      };
    }
  }

  /**
   * Helper to resolve default active tenant for user
   */
  private async resolveDefaultTenantId(
    userId: string,
    isSuperAdmin: boolean
  ): Promise<string | null> {
    const memberRes = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `SELECT tm.tenant_id
         FROM tenant_memberships tm
         JOIN tenants t ON t.id = tm.tenant_id
         WHERE tm.user_id = $1
           AND tm.status = 'Active'
           AND (to_jsonb(t)->>'deleted_at') IS NULL
           AND t.status <> 'Archived'
         ORDER BY tm.created_at ASC
         LIMIT 1`,
        [userId]
      );
    });

    if (memberRes.rows.length > 0) {
      return memberRes.rows[0].tenant_id;
    }

    if (isSuperAdmin) {
      return null; // Super Admin has global scope
    }

    const archivedCheck = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `SELECT 1
         FROM tenant_memberships tm
         JOIN tenants t ON t.id = tm.tenant_id
         WHERE tm.user_id = $1 AND ((to_jsonb(t)->>'deleted_at') IS NOT NULL OR t.status = 'Archived')
         LIMIT 1`,
        [userId],
      );
    });

    if (archivedCheck.rows.length > 0) {
      throw new ForbiddenException(
        'Your company workspace has been archived. Access is denied.',
      );
    }

    return null;
  }
}
