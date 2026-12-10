import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { DatabaseService } from '../database/database.service';
import { StorageService } from '../documents/storage.service';
import { RedisService } from '../redis/redis.service';
import { Public, Roles, SkipSubscription } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
  ) {}

  private async collectReadiness(includeDiagnostics: boolean) {
    const [dbCheck, redisCheck, storageAvail] = await Promise.all([
      (async (): Promise<{ status: 'connected' | 'disconnected' | 'error'; error?: string }> => {
        try {
          const res = await this.db.query('SELECT 1 as healthy');
          return res.rows[0]?.healthy === 1 ? { status: 'connected' } : { status: 'disconnected' };
        } catch (e) {
          return { status: 'error', error: (e as Error).message };
        }
      })(),
      (async (): Promise<{ status: 'connected' | 'disconnected' | 'error'; error?: string }> => {
        try {
          const pong = await this.redis.ping();
          return pong === 'PONG' ? { status: 'connected' } : { status: 'disconnected' };
        } catch (e) {
          return { status: 'error', error: (e as Error).message };
        }
      })(),
      this.storage.checkOperationalAvailability(),
    ]);

    const dbStatus = dbCheck.status;
    const dbError = dbCheck.error;
    const redisStatus = redisCheck.status;
    const redisError = redisCheck.error;
    const storageDiag = this.storage.getDiagnostics();

    const emailConfigured = Boolean(
      (process.env.RESEND_API_KEY || '').trim() && (process.env.EMAIL_FROM || '').trim(),
    );

    const razorpayKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const razorpayKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    const razorpayConfigured = Boolean(razorpayKeyId && razorpayKeySecret);
    const rawRazorpayMode = (process.env.RAZORPAY_MODE || '').trim().toLowerCase();
    const razorpayMode =
      rawRazorpayMode ||
      (razorpayKeyId.startsWith('rzp_live_')
        ? 'live'
        : razorpayKeyId.startsWith('rzp_test_')
          ? 'test'
          : 'unconfigured');

    const aiConfigured = Boolean((process.env.OPENAI_API_KEY || '').trim());
    const geminiPresent = Boolean((process.env.GEMINI_API_KEY || '').trim());

    const coreHealthy =
      dbStatus === 'connected' &&
      redisStatus === 'connected' &&
      storageAvail.configured &&
      storageAvail.operational;

    const basePayload = {
      status: coreHealthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: '1.0.0',
      database: dbStatus,
      redis: redisStatus,
      storage: {
        driver: storageDiag.driver,
        productionMode: storageDiag.productionMode,
        configured: storageDiag.configured,
        operational: storageAvail.operational,
        bucketConfigured: storageDiag.bucketConfigured,
        endpointConfigured: storageDiag.endpointConfigured,
        credentialsConfigured: storageDiag.credentialsConfigured,
      },
      email: {
        provider: 'resend',
        configured: emailConfigured,
      },
      payments: {
        provider: 'razorpay',
        configured: razorpayConfigured,
        mode: razorpayMode,
      },
      ai: {
        provider: 'openai',
        configured: aiConfigured,
        model: (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim(),
      },
    };

    if (!includeDiagnostics) {
      return basePayload;
    }

    return {
      ...basePayload,
      diagnostics: {
        databaseError: dbError,
        redisError,
        storageError: storageAvail.error,
        aiGeminiKeyIgnoredWithoutOpenAi: !aiConfigured && geminiPresent,
        cronSecretConfigured: Boolean((process.env.CRON_SECRET || '').trim()),
        corsConfigured: Boolean((process.env.CORS_ORIGINS || '').trim()),
        razorpayWebhookSecretConfigured: Boolean(
          (
            process.env.RAZORPAY_WEBHOOK_SECRET_LIVE ||
            process.env.RAZORPAY_WEBHOOK_SECRET_TEST ||
            process.env.RAZORPAY_WEBHOOK_SECRET ||
            process.env.PAYMENT_WEBHOOK_SECRET ||
            ''
          ).trim(),
        ),
      },
    };
  }

  @Public()
  @Get('live')
  @ApiOperation({ summary: 'Fast process liveness check' })
  @ApiResponse({ status: 200, description: 'Process is alive' })
  getLiveness() {
    return {
      status: 'alive',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: '1.0.0',
    };
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Platform health status check' })
  @ApiResponse({ status: 200, description: 'Service is healthy' })
  async getHealth() {
    return this.collectReadiness(false);
  }

  @UseGuards(AuthGuard, RolesGuard)
  @SkipSubscription()
  @Roles('Platform Owner', 'Super Admin')
  @ApiBearerAuth()
  @Get('diagnostics')
  @ApiOperation({ summary: 'Admin-only detailed integration readiness diagnostics (redacted)' })
  async getDiagnostics() {
    return this.collectReadiness(true);
  }
}
