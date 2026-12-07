import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthGuard } from '../common/guards/auth.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions, CurrentTenant, CurrentUser, Public, SkipSubscription } from '../common/decorators/auth.decorators';
import { AgreementsService } from './agreements.service';
import { ModificationRequestsService } from './modification-requests.service';
import { DraftReviewService } from './draft-review.service';
import { DynamicBuilderService } from './dynamic-builder.service';
import {
  CreateAgreementDto,
  TransitionAgreementDto,
  UpdateAgreementDto,
} from './dto/agreement.dto';

@ApiTags('Agreements')
@ApiBearerAuth()
@UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
@Controller('agreements')
export class AgreementsController {
  constructor(
    private readonly agreementsService: AgreementsService,
    private readonly modificationRequestsService: ModificationRequestsService,
    private readonly draftReviewService: DraftReviewService,
    private readonly dynamicBuilderService: DynamicBuilderService,
  ) {}

  private resolveOrigin(req: Request): string {
    const originHeader = req.headers.origin as string | undefined;
    const hostHeader = req.headers.host as string | undefined;
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    return originHeader || (hostHeader ? `${proto}://${hostHeader}` : 'https://www.gsign.in');
  }

  // --- DYNAMIC AGREEMENT BUILDER (15 HANDBOOK CATEGORIES + CUSTOM) ---

  @Get('builder/catalog')
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'Get all 15 handbook categories, Custom option, and agreement types' })
  getBuilderCatalog() {
    return this.dynamicBuilderService.getCatalog();
  }

  @Get('builder/types/:slug/schema')
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'Get dynamic field schema, conditional rules, and legal safeguards for an agreement type' })
  getBuilderTypeSchema(@Param('slug') slug: string) {
    return this.dynamicBuilderService.getTypeSchema(slug);
  }

  @Post('builder/generate')
  @Permissions('agreement:create')
  @ApiOperation({ summary: 'Validate submitted dynamic form data and generate editable agreement draft' })
  generateBuilderDraft(@Body() body: any) {
    return this.dynamicBuilderService.generateDraft(body);
  }

  @Post('builder/attachments')
  @Permissions('agreement:create')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Validate and register a supporting document attachment for builder draft' })
  uploadBuilderAttachment(
    @UploadedFile() file: any,
    @Body('checklistLabel') checklistLabel?: string,
  ) {
    return this.dynamicBuilderService.processAttachment(file, checklistLabel);
  }

  @Get('builder/drafts')
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'List saved Dynamic Agreement Builder drafts for current tenant' })
  listBuilderDrafts(@CurrentTenant() tenantId: string) {
    return this.dynamicBuilderService.listDrafts(tenantId);
  }

  @Get('builder/drafts/:draftId')
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'Restore a saved Dynamic Agreement Builder draft' })
  getBuilderDraft(
    @CurrentTenant() tenantId: string,
    @Param('draftId') draftId: string,
  ) {
    return this.dynamicBuilderService.getDraft(tenantId, draftId);
  }

  @Post('builder/drafts')
  @Permissions('agreement:create')
  @ApiOperation({ summary: 'Save or update a Dynamic Agreement Builder draft' })
  saveBuilderDraft(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: any,
  ) {
    return this.dynamicBuilderService.saveDraft(tenantId, user?.id, body);
  }

  @Post('builder/finalize')
  @Permissions('agreement:create')
  @ApiOperation({ summary: 'Finalize a Dynamic Agreement Builder draft into a GSIGN agreement' })
  finalizeBuilderAgreement(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: any,
    @Req() req: Request,
  ) {
    return this.dynamicBuilderService.finalizeToAgreement(tenantId, user, body, req.ip);
  }

  // --- DRAFT PDF & SCANNED AGREEMENT REVIEW ---

  @Public()
  @SkipSubscription()
  @Get('draft-reviews/public/:token')
  async getPublicDraftReview(@Param('token') token: string) {
    return this.draftReviewService.getPublicDraftReview(token);
  }

  @Public()
  @SkipSubscription()
  @Get('draft-reviews/public/:token/files/:kind')
  async downloadPublicDraftReviewFile(
    @Param('token') token: string,
    @Param('kind') kind: 'draft' | 'scanned',
    @Res() res: Response,
  ) {
    const file = await this.draftReviewService.downloadPublicReviewFile(token, kind);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${file.fileName.replace(/"/g, '')}"`);
    return res.send(file.buffer);
  }

  @Public()
  @SkipSubscription()
  @Post('draft-reviews/public/:token/respond')
  async respondPublicDraftReview(
    @Param('token') token: string,
    @Body() body: { action: 'comment' | 'changes_requested' | 'approved'; comment: string },
  ) {
    return this.draftReviewService.submitPublicReviewFeedback(token, body);
  }

  @Get('draft-reviews')
  @Permissions('agreement:read')
  async listDraftReviews(
    @CurrentTenant() tenantId: string,
    @Query('status') status?: string,
  ) {
    return this.draftReviewService.listDraftReviews(tenantId, status);
  }

  @Get('draft-reviews/:reviewId')
  @Permissions('agreement:read')
  async getDraftReview(
    @CurrentTenant() tenantId: string,
    @Param('reviewId') reviewId: string,
  ) {
    return this.draftReviewService.getDraftReview(tenantId, reviewId);
  }

  @Post('draft-reviews')
  @Permissions('agreement:create')
  async createDraftReview(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: { agreement_id?: string; title: string; description?: string; draft_source?: 'prepared' | 'uploaded_pdf' },
  ) {
    return this.draftReviewService.createDraftReview(tenantId, user, body);
  }

  @Post('draft-reviews/:reviewId/upload/:kind')
  @Permissions('agreement:update')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async uploadDraftReviewFile(
    @CurrentTenant() tenantId: string,
    @Param('reviewId') reviewId: string,
    @Param('kind') kind: 'draft' | 'scanned',
    @UploadedFile() file: any,
  ) {
    return this.draftReviewService.attachFile(tenantId, reviewId, kind, file);
  }

  @Post('draft-reviews/:reviewId/generate-pdf')
  @Permissions('agreement:update')
  async generateDraftReviewPdf(
    @CurrentTenant() tenantId: string,
    @Param('reviewId') reviewId: string,
  ) {
    return this.draftReviewService.generateDraftPdfFromAgreement(tenantId, reviewId);
  }

  @Get('draft-reviews/:reviewId/files/:kind')
  @Permissions('agreement:read')
  async downloadDraftReviewFile(
    @CurrentTenant() tenantId: string,
    @Param('reviewId') reviewId: string,
    @Param('kind') kind: 'draft' | 'scanned',
    @Res() res: Response,
  ) {
    const file = await this.draftReviewService.downloadReviewFile(tenantId, reviewId, kind);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${file.fileName.replace(/"/g, '')}"`);
    return res.send(file.buffer);
  }

  @Post('draft-reviews/:reviewId/send')
  @Permissions('agreement:update')
  async sendDraftForReview(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('reviewId') reviewId: string,
    @Body() body: { reviewers: Array<{ name: string; email: string }>; message?: string; send_emails?: boolean },
    @Req() req: Request,
  ) {
    return this.draftReviewService.sendForReview(tenantId, user, reviewId, body, this.resolveOrigin(req));
  }

  @Post('draft-reviews/:reviewId/feedback')
  @Permissions('agreement:read')
  async addDraftReviewFeedback(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('reviewId') reviewId: string,
    @Body() body: { action: 'comment' | 'changes_requested' | 'approved'; comment: string },
  ) {
    return this.draftReviewService.addReviewerFeedback(tenantId, reviewId, {
      author_name: user?.fullName || user?.email || 'Workspace Reviewer',
      author_email: user?.email,
      action: body.action,
      comment: body.comment,
    });
  }

  @Post('draft-reviews/:reviewId/revise')
  @Permissions('agreement:update')
  async reviseDraftReview(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('reviewId') reviewId: string,
    @Body() body: { note?: string },
  ) {
    return this.draftReviewService.reviseDraft(tenantId, user, reviewId, body?.note);
  }

  @Post('draft-reviews/:reviewId/approve')
  @Permissions('agreement:update')
  async approveDraftReview(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('reviewId') reviewId: string,
    @Body() body: { note?: string },
  ) {
    return this.draftReviewService.approveOrFinalise(tenantId, user, reviewId, 'Approved', body?.note);
  }

  @Post('draft-reviews/:reviewId/finalise')
  @Permissions('agreement:update')
  async finaliseDraftReview(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('reviewId') reviewId: string,
    @Body() body: { note?: string },
  ) {
    return this.draftReviewService.approveOrFinalise(tenantId, user, reviewId, 'Finalised', body?.note);
  }

  @Get('modification-requests/pending')
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'List workspace agreement modification requests for owner dashboard' })
  async listTenantModificationRequests(@CurrentTenant() tenantId: string) {
    return this.modificationRequestsService.listTenantPendingRequests(tenantId);
  }

  @Get()
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'List tenant agreements with optional status/department filters' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query('status') status?: string,
    @Query('department') department?: string
  ) {
    return this.agreementsService.listAgreements(tenantId, { status, department });
  }

  @Get(':id')
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'Get agreement details and immutable audit events' })
  async getOne(@CurrentTenant() tenantId: string, @Param('id') id: string) {
    return this.agreementsService.getAgreement(tenantId, id);
  }

  @Post()
  @Permissions('agreement:create')
  @ApiOperation({ summary: 'Create a new agreement (Draft or dispatched)' })
  async create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateAgreementDto,
    @Req() req: Request
  ) {
    return this.agreementsService.createAgreement(tenantId, user, dto, req.ip);
  }

  @Patch(':id')
  @Permissions('agreement:update')
  @ApiOperation({ summary: 'Update a Draft agreement' })
  async update(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateAgreementDto,
    @Req() req: Request
  ) {
    return this.agreementsService.updateAgreement(tenantId, user, id, dto, req.ip);
  }

  @Post(':id/transition')
  @Permissions('agreement:update')
  @ApiOperation({ summary: 'Transition agreement status with server-side state machine validation' })
  async transition(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: TransitionAgreementDto,
    @Req() req: Request
  ) {
    return this.agreementsService.transitionStatus(tenantId, user, id, dto, req.ip);
  }

  @Delete(':id')
  @Permissions('agreement:delete')
  @ApiOperation({ summary: 'Delete a Draft agreement' })
  async remove(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Req() req: Request
  ) {
    return this.agreementsService.deleteDraft(tenantId, user, id, req.ip);
  }

  @Post(':id/remind')
  @Permissions('agreement:update')
  @ApiOperation({ summary: 'Send a signing reminder to pending signatories for an active agreement' })
  async remind(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    const originHeader = req.headers.origin as string | undefined;
    const hostHeader = req.headers.host as string | undefined;
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const originUrl =
      originHeader || (hostHeader ? `${proto}://${hostHeader}` : 'https://www.gsign.in');
    return this.agreementsService.remindAgreement(tenantId, user, id, originUrl, req.ip);
  }

  @Get(':id/modification-requests')
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'List modification requests and preserved versions for an agreement' })
  async listAgreementModifications(@CurrentTenant() tenantId: string, @Param('id') id: string) {
    return this.modificationRequestsService.listForAgreement(tenantId, id);
  }

  @Post(':id/modification-requests/:requestId/approve')
  @Permissions('agreement:update')
  @ApiOperation({ summary: 'Approve a modification request and optionally apply the correction as a new version' })
  async approveModification(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body()
    body: {
      owner_response?: string;
      apply_correction?: boolean;
      updated_content?: string;
      updated_fee_amount?: number;
      updated_period?: string;
    },
    @Req() req: Request,
  ) {
    return this.modificationRequestsService.approveRequest(tenantId, user, id, requestId, body, req.ip);
  }

  @Post(':id/modification-requests/:requestId/reject')
  @Permissions('agreement:update')
  @ApiOperation({ summary: 'Reject a modification request with a reason' })
  async rejectModification(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: { reason: string },
    @Req() req: Request,
  ) {
    return this.modificationRequestsService.rejectRequest(tenantId, user, id, requestId, body, req.ip);
  }

  @Get(':id/modification-requests/:requestId/attachment')
  @Permissions('agreement:read')
  @ApiOperation({ summary: 'Download supporting attachment for a modification request' })
  async downloadModificationAttachment(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Res() res: Response,
  ) {
    const file = await this.modificationRequestsService.downloadAttachment(tenantId, id, requestId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`);
    return res.send(file.buffer);
  }
}
