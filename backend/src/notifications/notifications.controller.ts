import {
  Controller,
  Get,
  Headers,
  Optional,
  Post,
  Query,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, SkipSubscription } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { PlatformOwnerGuard } from '../common/guards/platform-owner.guard';
import { EmailService } from './email.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { PendingWorkService } from '../pending-work/pending-work.service';
import { InterviewAppointmentsService } from '../interview-forms/interview-appointments.service';

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly emailService: EmailService,
    @Optional() private readonly webhooksService?: WebhooksService,
    @Optional() private readonly pendingWorkService?: PendingWorkService,
    @Optional() private readonly interviewAppointmentsService?: InterviewAppointmentsService,
  ) {}

  @Public()
  @Get('cron/retry')
  @ApiOperation({ summary: 'Vercel Cron handler for durable notification outbox retries' })
  async handleCronRetry(
    @Headers('authorization') authHeader?: string,
    @Query('limit') limit?: string,
  ) {
    const expectedSecret = process.env.CRON_SECRET?.trim();
    if (!expectedSecret) {
      throw new ServiceUnavailableException('CRON_SECRET is not configured.');
    }

    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';

    const expectedBuf = Buffer.from(expectedSecret, 'utf8');
    const tokenBuf = Buffer.from(token, 'utf8');
    if (
      !token ||
      expectedBuf.length !== tokenBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, tokenBuf)
    ) {
      throw new UnauthorizedException('Invalid cron authorization.');
    }

    const parsedLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const summary = await this.emailService.processRetryableOutbox(parsedLimit);
    const webhookSummary = this.webhooksService
      ? await this.webhooksService.processRetryableDeliveries(parsedLimit).catch(() => ({
          processed: 0,
          delivered: 0,
          failed: 0,
        }))
      : { processed: 0, delivered: 0, failed: 0 };
    const pendingWorkSummary = this.pendingWorkService
      ? await this.pendingWorkService.processDueReminders(25).catch(() => ({
          tenants_scanned: 0,
          reminders_sent: 0,
          reminders_completed: 0,
          reminders_failed: 0,
        }))
      : { tenants_scanned: 0, reminders_sent: 0, reminders_completed: 0, reminders_failed: 0 };
    const interviewReminderSummary = this.interviewAppointmentsService
      ? await this.interviewAppointmentsService.processDueReminders().catch(() => ({
          appointments_scanned: 0,
          reminders_due: 0,
          reminders_sent: 0,
          reminders_failed: 0,
          reminders_skipped_already_sent: 0,
        }))
      : {
          appointments_scanned: 0,
          reminders_due: 0,
          reminders_sent: 0,
          reminders_failed: 0,
          reminders_skipped_already_sent: 0,
        };
    return {
      ok: true,
      ...summary,
      webhooks: webhookSummary,
      pending_work: pendingWorkSummary,
      interview_reminders: interviewReminderSummary,
      executed_at: new Date().toISOString(),
    };
  }

  @SkipSubscription()
  @UseGuards(AuthGuard, PlatformOwnerGuard)
  @Post('outbox/retry')
  @ApiOperation({ summary: 'Manually trigger notification outbox retry sweep (Platform Owner only)' })
  async triggerManualRetry(@Query('limit') limit?: string) {
    const parsedLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const summary = await this.emailService.processRetryableOutbox(parsedLimit);
    const webhookSummary = this.webhooksService
      ? await this.webhooksService.processRetryableDeliveries(parsedLimit).catch(() => ({
          processed: 0,
          delivered: 0,
          failed: 0,
        }))
      : { processed: 0, delivered: 0, failed: 0 };
    const pendingWorkSummary = this.pendingWorkService
      ? await this.pendingWorkService.processDueReminders(25).catch(() => ({
          tenants_scanned: 0,
          reminders_sent: 0,
          reminders_completed: 0,
          reminders_failed: 0,
        }))
      : { tenants_scanned: 0, reminders_sent: 0, reminders_completed: 0, reminders_failed: 0 };
    const interviewReminderSummary = this.interviewAppointmentsService
      ? await this.interviewAppointmentsService.processDueReminders().catch(() => ({
          appointments_scanned: 0,
          reminders_due: 0,
          reminders_sent: 0,
          reminders_failed: 0,
          reminders_skipped_already_sent: 0,
        }))
      : {
          appointments_scanned: 0,
          reminders_due: 0,
          reminders_sent: 0,
          reminders_failed: 0,
          reminders_skipped_already_sent: 0,
        };
    return {
      ok: true,
      ...summary,
      webhooks: webhookSummary,
      pending_work: pendingWorkSummary,
      interview_reminders: interviewReminderSummary,
      executed_at: new Date().toISOString(),
    };
  }

  @SkipSubscription()
  @UseGuards(AuthGuard, PlatformOwnerGuard)
  @Get('outbox/status')
  @ApiOperation({ summary: 'Inspect aggregate notification outbox status (Platform Owner only)' })
  async getOutboxStatus() {
    return this.emailService.getOutboxSummary();
  }
}
