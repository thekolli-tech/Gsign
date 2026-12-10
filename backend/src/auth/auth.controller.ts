import {
  Controller,
  Delete,
  Patch,
  Post,
  Get,
  Body,
  Param,
  Query,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  UseGuards,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { PasskeysService } from './passkeys.service';
import { LoginDto } from './dto/login.dto';
import { RecoveryCodeDto } from './dto/recovery-code.dto';
import { DisableMfaDto } from './dto/disable-mfa.dto';
import { RegisterCompanyDto } from './dto/register-company.dto';
import { CompleteCompanySetupDto } from './dto/complete-company-setup.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import {
  RequestPasswordOtpDto,
  VerifyPasswordOtpDto,
  ResetPasswordWithOtpDto,
} from './dto/forgot-password.dto';
import { Public, CurrentUser, CurrentSession, CurrentTenant, Permissions } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import type { ActiveSession } from './session.service';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  private readonly cookieName: string;
  private readonly cookieSecure: boolean;
  private readonly cookieSameSite: 'lax' | 'strict' | 'none';
  private readonly maxAgeMs: number;

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
    private readonly passkeysService: PasskeysService,
  ) {
    this.cookieName = this.configService.get<string>('SESSION_COOKIE_NAME', 'gsign_session');
    this.cookieSecure =
      this.configService.get<string>('NODE_ENV') === 'production' || Boolean(process.env.VERCEL);
    this.cookieSameSite = (this.configService.get<string>('COOKIE_SAME_SITE', 'lax') as any);
    this.maxAgeMs = Number(this.configService.get<number>('SESSION_MAX_AGE_SECONDS', 86400)) * 1000;
  }

  private setSessionCookie(res: Response, sessionId: string) {
    res.cookie(this.cookieName, sessionId, {
      httpOnly: true,
      secure: this.cookieSecure,
      sameSite: this.cookieSameSite,
      maxAge: this.maxAgeMs,
      path: '/',
    });
  }

  private clearSessionCookie(res: Response) {
    res.clearCookie(this.cookieName, {
      httpOnly: true,
      secure: this.cookieSecure,
      sameSite: this.cookieSameSite,
      path: '/',
    });
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate user with work email and password' })
  @ApiResponse({ status: 200, description: 'Login successful or MFA required' })
  @ApiResponse({ status: 401, description: 'Invalid email or password' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Unknown';

    const result = await this.authService.login(dto, ip, userAgent);

    if (!result.mfa_required && result.session) {
      this.setSessionCookie(res, result.session.sessionId);
    }

    return result;
  }

  @UseGuards(AuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke active session and clear authentication cookie' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  async logout(
    @CurrentSession() session: ActiveSession,
    @Res({ passthrough: true }) res: Response
  ) {
    if (session?.sessionId) {
      await this.authService.logout(session.sessionId);
    }
    this.clearSessionCookie(res);
    return { success: true, message: 'Logged out successfully' };
  }

  @UseGuards(AuthGuard)
  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated user profile and permissions' })
  @ApiResponse({ status: 200, description: 'Current authenticated session profile' })
  async getMe(@CurrentSession() session: ActiveSession) {
    return {
      user: {
        id: session.userId,
        email: session.email,
        fullName: session.fullName,
        isSuperAdmin: session.isSuperAdmin,
        isPlatformOwner: session.isPlatformOwner,
      },
      tenantId: session.tenantId,
      role: session.role,
      permissions: session.permissions,
      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
    };
  }

  @UseGuards(AuthGuard)
  @Get('mfa/status')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check whether MFA is enabled for the current user' })
  async getMfaStatus(@CurrentUser() user: any) {
    const res = await (this.authService as any).db.executeAsSuperAdmin(async (client: any) => {
      return client.query(`SELECT is_enabled FROM user_mfa_configs WHERE user_id = $1::uuid LIMIT 1`, [user.id]);
    });
    return { mfa_enabled: Boolean(res.rows[0]?.is_enabled) };
  }

  @UseGuards(AuthGuard)
  @Post('mfa/enroll')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initiate administrator TOTP MFA enrollment' })
  @ApiResponse({ status: 200, description: 'Returns TOTP secret and QR code Data URL' })
  async enrollMfa(@CurrentUser() user: any) {
    return this.authService.enrollMfa(user.id);
  }

  @UseGuards(AuthGuard)
  @Post('mfa/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Confirm TOTP MFA enrollment with verification code' })
  async confirmMfa(@CurrentUser() user: any, @Body() body: { code: string }) {
    return this.authService.verifyMfaEnrollment(user.id, body?.code);
  }

  @Public()
  @Post('mfa/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify MFA code for login OR confirm initial enrollment' })
  @ApiResponse({ status: 200, description: 'MFA verification successful' })
  async verifyMfa(
    @Body() body: any,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Unknown';

    // Branch A: Login with MFA Token
    if (body.mfa_token) {
      const session = await this.authService.verifyMfaLogin(
        { mfa_token: body.mfa_token, code: body.code },
        ip,
        userAgent
      );
      this.setSessionCookie(res, session.sessionId);
      return {
        mfa_required: false,
        session,
      };
    }

    // Branch B: Enrollment confirmation (requires active session)
    const sessionId = (req.cookies && (req.cookies['__Host-gsign_session'] || req.cookies['gsign_session'])) ||
      (req.headers.authorization && req.headers.authorization.replace('Bearer ', ''));

    if (!sessionId) {
      throw new BadRequestException('Must provide mfa_token for login OR have an active session for enrollment');
    }

    // Verify session
    const session = await (this.authService as any).sessionService.getSession(sessionId);
    if (!session) {
      throw new UnauthorizedException('Active session required to confirm MFA enrollment');
    }

    return this.authService.verifyMfaEnrollment(session.userId, body.code);
  }

  @Public()
  @Post('mfa/recovery')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate using single-use emergency backup recovery code' })
  @ApiResponse({ status: 200, description: 'Recovery login successful' })
  async recoveryLogin(
    @Body() dto: RecoveryCodeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Unknown';

    const session = await this.authService.loginWithRecoveryCode(dto, ip, userAgent);
    this.setSessionCookie(res, session.sessionId);

    return {
      mfa_required: false,
      session,
    };
  }

  @UseGuards(AuthGuard)
  @Post('mfa/disable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Disable administrator MFA (requires re-authentication password)' })
  @ApiResponse({ status: 200, description: 'MFA disabled successfully' })
  async disableMfa(
    @CurrentUser() user: any,
    @Body() dto: DisableMfaDto
  ) {
    return this.authService.disableMfa(user.id, dto.password, dto.code);
  }

  @Public()
  @Post('register-company')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new company (creates pending registration with email verification)' })
  @ApiResponse({ status: 201, description: 'Registration received. Verification email dispatched.' })
  async registerCompany(@Body() dto: RegisterCompanyDto) {
    return this.authService.registerCompany(dto);
  }

  @Public()
  @Get('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify company registration email using single-use secure token' })
  @ApiResponse({ status: 200, description: 'Email address verified successfully' })
  async verifyEmail(@Req() req: Request) {
    const token = req.query.token as string;
    return this.authService.verifyEmail(token);
  }

  @Public()
  @Post('complete-company-setup')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Complete company setup after email verification (provisions tenant awaiting paid subscription)' })
  @ApiResponse({ status: 201, description: 'Tenant provisioned in PAYMENT_PENDING state (No free trial)' })
  async completeCompanySetup(@Body() dto: CompleteCompanySetupDto) {
    return this.authService.completeCompanySetup(dto);
  }

  @UseGuards(AuthGuard)
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change user password (required on first login for Platform Owner)' })
  @ApiResponse({ status: 200, description: 'Password changed successfully' })
  async changePassword(
    @CurrentUser() user: any,
    @Body() dto: ChangePasswordDto
  ) {
    return this.authService.changePassword(user.id, dto);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:invite')
  @Post('invite')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Invite an employee to the company workspace' })
  @ApiResponse({ status: 201, description: 'Employee invitation dispatched' })
  async inviteEmployee(
    @CurrentUser() user: any,
    @CurrentTenant() tenantId: string | null,
    @Body() dto: InviteMemberDto
  ) {
    return this.authService.inviteMember({ ...user, tenantId }, dto);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:invite')
  @Post('team/invite')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Invite an employee to the company workspace (alias)' })
  @ApiResponse({ status: 201, description: 'Employee invitation dispatched' })
  async inviteMember(
    @CurrentUser() user: any,
    @CurrentTenant() tenantId: string | null,
    @Body() dto: InviteMemberDto
  ) {
    return this.authService.inviteMember({ ...user, tenantId }, dto);
  }

  @UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
  @Permissions('team:invite')
  @Get('invitations')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List workspace invitations for current tenant' })
  async listInvitations(@CurrentTenant() tenantId: string | null) {
    return this.authService.listInvitations(tenantId);
  }

  @Public()
  @Get('invite-info')
  @ApiOperation({ summary: 'Validate an employee invitation token and return workspace/email info' })
  async getInviteInfo(@Query('token') token: string) {
    return this.authService.getInviteInfo(token);
  }

  @Public()
  @Post('accept-invite')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept an employee invitation, set password, and establish session' })
  @ApiResponse({ status: 200, description: 'Invitation accepted and account established' })
  async acceptInvite(
    @Body() dto: AcceptInviteDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Unknown';
    const result = await this.authService.acceptInvite(dto, ip, userAgent);
    if (result.session?.sessionId) {
      this.setSessionCookie(res, result.session.sessionId);
    }
    return result;
  }

  @Public()
  @Post('forgot-password/request-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a 6-digit password reset OTP to the registered email' })
  @ApiResponse({ status: 200, description: 'Password reset OTP dispatched if account exists' })
  async requestPasswordOtp(@Body() dto: RequestPasswordOtpDto) {
    return this.authService.requestPasswordResetOtp(dto.email);
  }

  @Public()
  @Post('forgot-password/verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify 6-digit password reset OTP and obtain reset token' })
  @ApiResponse({ status: 200, description: 'OTP verified successfully' })
  async verifyPasswordOtp(@Body() dto: VerifyPasswordOtpDto) {
    return this.authService.verifyPasswordResetOtp(dto.email, dto.otp);
  }

  @Public()
  @Post('forgot-password/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using verified OTP reset token' })
  @ApiResponse({ status: 200, description: 'Password updated successfully' })
  async resetPasswordWithOtp(@Body() dto: ResetPasswordWithOtpDto) {
    return this.authService.resetPasswordWithOtp(dto.reset_token, dto.new_password);
  }

  // =========================================================================
  // WEBAUTHN / PASSKEYS (REGISTRATION, MANAGEMENT & LOGIN)
  // =========================================================================

  @UseGuards(AuthGuard)
  @Get('passkeys')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active WebAuthn passkeys registered for current user' })
  async listPasskeys(@CurrentUser() user: { id: string }) {
    return this.passkeysService.listUserPasskeys(user.id);
  }

  @UseGuards(AuthGuard)
  @Post('passkeys/register/options')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate WebAuthn passkey registration challenge' })
  async registerPasskeyOptions(
    @CurrentUser() user: { id: string; email: string; fullName?: string; tenantId?: string | null },
    @Req() req: Request,
  ) {
    return this.passkeysService.generateRegisterOptions(
      user,
      req.headers.origin as string | undefined,
      req.headers.host as string | undefined,
    );
  }

  @UseGuards(AuthGuard)
  @Post('passkeys/register/verify')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify WebAuthn passkey registration and save public key' })
  async registerPasskeyVerify(
    @CurrentUser() user: { id: string; email: string; tenantId?: string | null },
    @Body() body: { challenge_id: string; device_name?: string; response: any },
    @Req() req: Request,
  ) {
    return this.passkeysService.verifyRegisterResponse(
      user,
      body,
      req.headers.origin as string | undefined,
      req.headers.host as string | undefined,
    );
  }

  @UseGuards(AuthGuard)
  @Patch('passkeys/:id')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Rename a registered WebAuthn passkey' })
  async renamePasskey(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() body: { device_name: string },
  ) {
    return this.passkeysService.renamePasskey(user.id, id, body?.device_name);
  }

  @UseGuards(AuthGuard)
  @Delete('passkeys/:id')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a registered WebAuthn passkey' })
  async revokePasskey(
    @CurrentUser() user: { id: string; email: string },
    @Param('id') id: string,
  ) {
    return this.passkeysService.revokePasskey(user.id, user.email, id);
  }

  @Public()
  @Post('passkeys/login/options')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate WebAuthn passkey login challenge' })
  async loginPasskeyOptions(
    @Body() body: { email?: string },
    @Req() req: Request,
  ) {
    return this.passkeysService.generateLoginOptions(
      body?.email,
      req.headers.origin as string | undefined,
      req.headers.host as string | undefined,
    );
  }

  @Public()
  @Post('passkeys/login/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify WebAuthn passkey assertion and issue GSIGN session' })
  async loginPasskeyVerify(
    @Body() body: { challenge_id: string; response: any },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const verified = await this.passkeysService.verifyLoginAssertion(
      body,
      req.headers.origin as string | undefined,
      req.headers.host as string | undefined,
    );
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Unknown';
    const session = await this.authService.createSessionForPasskeyUser(
      verified.userId,
      ip,
      userAgent,
    );
    this.setSessionCookie(res, session.sessionId);
    return {
      authenticated: true,
      session,
      passkey_id: verified.passkeyId,
    };
  }
}
