import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  CurrentTenant,
  CurrentUser,
  Public,
  SkipSubscription,
} from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import {
  CreateOrUpdateInterviewFormInput,
  InterviewFormsService,
} from './interview-forms.service';
import {
  InterviewAppointmentsService,
  RescheduleInterviewInput,
  ScheduleInterviewInput,
} from './interview-appointments.service';
import { InterviewSubmissionStatus, MAX_RESUME_SIZE_BYTES } from './interview-forms.types';

@ApiTags('Interview Forms')
@Controller('interview-forms')
@UseGuards(AuthGuard, SubscriptionGuard)
export class InterviewFormsController {
  constructor(
    private readonly interviewFormsService: InterviewFormsService,
    private readonly interviewAppointmentsService: InterviewAppointmentsService,
  ) {}

  private requireTenant(tenantId: string | null): string {
    if (!tenantId) {
      throw new BadRequestException('Workspace tenant context is required.');
    }
    return tenantId;
  }

  private resolveOrigin(req: Request): string {
    const originHeader = req.headers.origin as string | undefined;
    const hostHeader = req.headers.host as string | undefined;
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    return originHeader || (hostHeader ? `${proto}://${hostHeader}` : 'https://www.gsign.in');
  }

  // =========================================================================
  // PUBLIC CANDIDATE ENDPOINTS (NO AUTHENTICATION REQUIRED)
  // =========================================================================

  @Public()
  @SkipSubscription()
  @Get('public/:token')
  @ApiOperation({ summary: 'Get published interview form definition by public token' })
  async getPublicForm(@Param('token') token: string, @Req() req: Request) {
    return this.interviewFormsService.getPublicFormByToken(token, req.ip);
  }

  @Public()
  @SkipSubscription()
  @Post('public/:token/submit')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('resume', {
      limits: { fileSize: MAX_RESUME_SIZE_BYTES },
    }),
  )
  @ApiOperation({ summary: 'Submit candidate interview form response with optional resume upload' })
  async submitPublicForm(
    @Param('token') token: string,
    @Body() body: any,
    @UploadedFile() file: any,
    @Req() req: Request,
  ) {
    return this.interviewFormsService.submitPublicForm(
      token,
      body,
      file,
      req.ip,
      req.headers['user-agent'],
      this.resolveOrigin(req),
    );
  }

  // =========================================================================
  // COMPANY DASHBOARD ENDPOINTS (TENANT-ISOLATED)
  // =========================================================================

  @ApiBearerAuth()
  @Get('forms')
  @ApiOperation({ summary: 'List all interview forms for the active tenant' })
  async listForms(@CurrentTenant() tenantId: string | null, @Req() req: Request) {
    return this.interviewFormsService.listForms(
      this.requireTenant(tenantId),
      this.resolveOrigin(req),
    );
  }

  @ApiBearerAuth()
  @Post('forms')
  @ApiOperation({ summary: 'Create a new interview form' })
  async createForm(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id?: string } | null,
    @Body() body: CreateOrUpdateInterviewFormInput,
    @Req() req: Request,
  ) {
    return this.interviewFormsService.createForm(
      this.requireTenant(tenantId),
      user?.id || null,
      body,
      this.resolveOrigin(req),
    );
  }

  @ApiBearerAuth()
  @Patch('forms/:formId')
  @ApiOperation({ summary: 'Update an interview form without losing previous submissions' })
  async updateForm(
    @CurrentTenant() tenantId: string | null,
    @Param('formId') formId: string,
    @Body() body: Partial<CreateOrUpdateInterviewFormInput>,
    @Req() req: Request,
  ) {
    return this.interviewFormsService.updateForm(
      this.requireTenant(tenantId),
      formId,
      body,
      this.resolveOrigin(req),
    );
  }

  @ApiBearerAuth()
  @Post('forms/:formId/regenerate-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Regenerate public link/QR token and invalidate the previous token' })
  async regenerateToken(
    @CurrentTenant() tenantId: string | null,
    @Param('formId') formId: string,
    @Req() req: Request,
  ) {
    return this.interviewFormsService.regeneratePublicToken(
      this.requireTenant(tenantId),
      formId,
      this.resolveOrigin(req),
    );
  }

  @ApiBearerAuth()
  @Delete('forms/:formId')
  @ApiOperation({ summary: 'Delete an interview form' })
  async deleteForm(@CurrentTenant() tenantId: string | null, @Param('formId') formId: string) {
    return this.interviewFormsService.deleteForm(this.requireTenant(tenantId), formId);
  }

  @ApiBearerAuth()
  @Get('submissions')
  @ApiOperation({ summary: 'List candidate submissions with filtering' })
  async listSubmissions(
    @CurrentTenant() tenantId: string | null,
    @Query('formId') formId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.interviewFormsService.listSubmissions(this.requireTenant(tenantId), {
      formId,
      status,
      search,
      fromDate,
      toDate,
    });
  }

  @ApiBearerAuth()
  @Get('submissions/export/csv')
  @ApiOperation({ summary: 'Export filtered candidate submissions to CSV / Excel' })
  async exportSubmissionsCsv(
    @CurrentTenant() tenantId: string | null,
    @Res() res: Response,
    @Query('formId') formId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const csv = await this.interviewFormsService.exportSubmissionsCsv(
      this.requireTenant(tenantId),
      { formId, status, search, fromDate, toDate },
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="gsign-interview-submissions-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    return res.send(csv);
  }

  @ApiBearerAuth()
  @Patch('submissions/:submissionId')
  @ApiOperation({ summary: 'Update candidate submission status or internal notes' })
  async updateSubmission(
    @CurrentTenant() tenantId: string | null,
    @Param('submissionId') submissionId: string,
    @Body() body: { status?: InterviewSubmissionStatus; internal_notes?: string },
  ) {
    return this.interviewFormsService.updateSubmission(
      this.requireTenant(tenantId),
      submissionId,
      body,
    );
  }

  @ApiBearerAuth()
  @Delete('submissions/:submissionId')
  @ApiOperation({ summary: 'Delete a candidate submission and its stored resume' })
  async deleteSubmission(
    @CurrentTenant() tenantId: string | null,
    @Param('submissionId') submissionId: string,
  ) {
    return this.interviewFormsService.deleteSubmission(this.requireTenant(tenantId), submissionId);
  }

  @ApiBearerAuth()
  @Get('submissions/:submissionId/resume')
  @ApiOperation({ summary: 'Securely download a candidate uploaded resume' })
  async downloadResume(
    @CurrentTenant() tenantId: string | null,
    @Param('submissionId') submissionId: string,
    @Res() res: Response,
  ) {
    const file = await this.interviewFormsService.downloadSubmissionResume(
      this.requireTenant(tenantId),
      submissionId,
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(file.buffer);
  }

  // =========================================================================
  // INTERVIEW APPOINTMENT SCHEDULING (RECRUITMENT)
  // =========================================================================

  @ApiBearerAuth()
  @Get('appointments')
  @ApiOperation({ summary: 'List recruitment interview appointments' })
  async listAppointments(
    @CurrentTenant() tenantId: string | null,
    @Query('status') status?: string,
    @Query('submissionId') submissionId?: string,
  ) {
    return this.interviewAppointmentsService.listAppointments(
      this.requireTenant(tenantId),
      { status, submissionId },
    );
  }

  @ApiBearerAuth()
  @Get('appointments/:appointmentId/history')
  @ApiOperation({ summary: 'Get appointment audit & change history' })
  async getAppointmentHistory(
    @CurrentTenant() tenantId: string | null,
    @Param('appointmentId') appointmentId: string,
  ) {
    return this.interviewAppointmentsService.getAppointmentHistory(
      this.requireTenant(tenantId),
      appointmentId,
    );
  }

  @ApiBearerAuth()
  @Post('appointments')
  @ApiOperation({ summary: 'Schedule a new recruitment interview appointment' })
  async scheduleAppointment(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Body() body: ScheduleInterviewInput,
  ) {
    return this.interviewAppointmentsService.scheduleAppointment(
      this.requireTenant(tenantId),
      user,
      body,
    );
  }

  @ApiBearerAuth()
  @Patch('appointments/:appointmentId/reschedule')
  @ApiOperation({ summary: 'Reschedule an existing interview appointment' })
  async rescheduleAppointment(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Param('appointmentId') appointmentId: string,
    @Body() body: RescheduleInterviewInput,
  ) {
    return this.interviewAppointmentsService.rescheduleAppointment(
      this.requireTenant(tenantId),
      user,
      appointmentId,
      body,
    );
  }

  @ApiBearerAuth()
  @Post('appointments/:appointmentId/cancel')
  @ApiOperation({ summary: 'Cancel an interview appointment' })
  async cancelAppointment(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Param('appointmentId') appointmentId: string,
    @Body() body: { reason?: string },
  ) {
    return this.interviewAppointmentsService.cancelAppointment(
      this.requireTenant(tenantId),
      user,
      appointmentId,
      body?.reason,
    );
  }

  @ApiBearerAuth()
  @Post('appointments/:appointmentId/complete')
  @ApiOperation({ summary: 'Mark an interview appointment as completed' })
  async completeAppointment(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Param('appointmentId') appointmentId: string,
    @Body() body: { notes?: string },
  ) {
    return this.interviewAppointmentsService.completeAppointment(
      this.requireTenant(tenantId),
      user,
      appointmentId,
      body?.notes,
    );
  }

  @ApiBearerAuth()
  @Post('appointments/:appointmentId/remind')
  @ApiOperation({ summary: 'Send interview reminder to candidate and interviewers' })
  async sendAppointmentReminder(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: any,
    @Param('appointmentId') appointmentId: string,
  ) {
    return this.interviewAppointmentsService.sendReminder(
      this.requireTenant(tenantId),
      user,
      appointmentId,
    );
  }
}
