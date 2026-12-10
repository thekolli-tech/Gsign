import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { PdfGeneratorService } from '../documents/pdf-generator.service';
import { StorageService } from '../documents/storage.service';
import { EmailService } from '../notifications/email.service';

export type DraftReviewStatus =
  | 'Draft'
  | 'Under Review'
  | 'Changes Requested'
  | 'Approved'
  | 'Finalised';

@Injectable()
export class DraftReviewService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
    private readonly pdfGenerator: PdfGeneratorService,
    private readonly emailService: EmailService,
  ) {}

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private detectAllowedFileMime(buffer: Buffer, declaredMime?: string): string {
    if (!buffer || buffer.length < 4) {
      throw new BadRequestException('Uploaded file is empty or corrupted.');
    }
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
    if (buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (declaredMime === 'application/pdf') return 'application/pdf';
    throw new BadRequestException('Allowed formats: PDF, PNG, or JPEG.');
  }

  async listDraftReviews(tenantId: string, status?: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const params: any[] = [tenantId];
      let where = 'r.tenant_id = $1::uuid';
      if (status && status !== 'all') {
        params.push(status);
        where += ` AND r.status = $${params.length}`;
      }
      const res = await client.query(
        `SELECT r.*, a.agreement_number, a.title AS agreement_title
         FROM draft_reviews r
         LEFT JOIN agreements a ON a.id = r.agreement_id
         WHERE ${where}
         ORDER BY r.updated_at DESC
         LIMIT 200`,
        params,
      );
      return res.rows;
    });
  }

  async getDraftReview(tenantId: string, reviewId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT r.*, a.agreement_number, a.title AS agreement_title
         FROM draft_reviews r
         LEFT JOIN agreements a ON a.id = r.agreement_id
         WHERE r.tenant_id = $1::uuid AND r.id = $2::uuid
         LIMIT 1`,
        [tenantId, reviewId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Draft review not found.');
      }
      const comments = await client.query(
        `SELECT * FROM draft_review_comments
         WHERE tenant_id = $1::uuid AND review_id = $2::uuid
         ORDER BY created_at ASC`,
        [tenantId, reviewId],
      );
      return { ...res.rows[0], comments: comments.rows };
    });
  }

  async createDraftReview(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string },
    input: {
      agreement_id?: string;
      title: string;
      description?: string;
      draft_source?: 'prepared' | 'uploaded_pdf';
    },
  ) {
    const title = input.title?.trim();
    if (!title) {
      throw new BadRequestException('Draft review title is required.');
    }
    const source = input.draft_source === 'uploaded_pdf' ? 'uploaded_pdf' : 'prepared';

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      if (input.agreement_id) {
        const ag = await client.query(
          `SELECT id FROM agreements WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`,
          [tenantId, input.agreement_id],
        );
        if (ag.rows.length === 0) {
          throw new NotFoundException('Linked agreement not found.');
        }
      }

      const res = await client.query(
        `INSERT INTO draft_reviews (
           tenant_id, agreement_id, title, description, status, revision_number, draft_source, created_by
         ) VALUES (
           $1::uuid, $2::uuid, $3, $4, 'Draft', 1, $5, $6::uuid
         )
         RETURNING *`,
        [
          tenantId,
          input.agreement_id || null,
          title,
          input.description?.trim() || '',
          source,
          user?.id || null,
        ],
      );
      return res.rows[0];
    });
  }

  async attachFile(
    tenantId: string,
    reviewId: string,
    kind: 'draft' | 'scanned',
    file: { originalname: string; mimetype?: string; size: number; buffer: Buffer },
  ) {
    if (!file?.buffer) {
      throw new BadRequestException('File upload is required.');
    }
    if (file.size > 15 * 1024 * 1024) {
      throw new BadRequestException('File exceeds 15 MB limit.');
    }
    const mimeType = this.detectAllowedFileMime(file.buffer, file.mimetype);
    if (kind === 'draft' && mimeType !== 'application/pdf') {
      throw new BadRequestException('Draft document must be a PDF.');
    }

    const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const safeName = (file.originalname || `${kind}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `tenants/${tenantId}/draft-reviews/${reviewId}/${kind}_${Date.now()}_${safeName}`;
    const stored = await this.storage.putPrivateObject(key, file.buffer, mimeType);

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const colPrefix = kind === 'draft' ? 'draft' : 'scanned';
      const sourceClause = kind === 'draft' ? `, draft_source = 'uploaded_pdf'` : '';
      const res = await client.query(
        `UPDATE draft_reviews
         SET ${colPrefix}_storage_provider = $3,
             ${colPrefix}_storage_bucket = $4,
             ${colPrefix}_storage_key = $5,
             ${colPrefix}_file_name = $6,
             ${colPrefix}_sha256 = $7${sourceClause},
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, reviewId, stored.provider, stored.bucket, stored.key, safeName, sha256],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Draft review not found.');
      }
      return res.rows[0];
    });
  }

  async generateDraftPdfFromAgreement(tenantId: string, reviewId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const revRes = await client.query(
        `SELECT r.*, a.agreement_number, a.title AS ag_title, a.category, a.content, a.offer_details, t.name AS company_name
         FROM draft_reviews r
         JOIN agreements a ON a.id = r.agreement_id
         JOIN tenants t ON t.id = r.tenant_id
         WHERE r.tenant_id = $1::uuid AND r.id = $2::uuid
         LIMIT 1`,
        [tenantId, reviewId],
      );
      if (revRes.rows.length === 0) {
        throw new BadRequestException('Draft review must be linked to an existing agreement to generate its draft PDF.');
      }
      const row = revRes.rows[0];
      const buffer = await this.pdfGenerator.generateAgreementPdf({
        agreement: {
          agreement_number: row.agreement_number || 'DRAFT',
          title: row.ag_title || row.title,
          category: row.category || 'Agreement',
          content: row.content || '',
          offer_details: row.offer_details || undefined,
        },
        tenantName: row.company_name || 'GSIGN',
      });
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      const fileName = `${row.agreement_number || 'draft'}-rev${row.revision_number}.pdf`;
      const key = `tenants/${tenantId}/draft-reviews/${reviewId}/draft_${Date.now()}_${fileName}`;
      const stored = await this.storage.putPrivateObject(key, buffer, 'application/pdf');

      const upd = await client.query(
        `UPDATE draft_reviews
         SET draft_storage_provider = $3,
             draft_storage_bucket = $4,
             draft_storage_key = $5,
             draft_file_name = $6,
             draft_sha256 = $7,
             draft_source = 'prepared',
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, reviewId, stored.provider, stored.bucket, stored.key, fileName, sha256],
      );
      return upd.rows[0];
    });
  }

  async sendForReview(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string },
    reviewId: string,
    input: {
      reviewers: Array<{ name: string; email: string }>;
      message?: string;
      send_emails?: boolean;
    },
    origin?: string,
  ) {
    const reviewersInput = (Array.isArray(input.reviewers) ? input.reviewers : [])
      .map((r) => ({
        name: String(r.name || '').trim(),
        email: String(r.email || '').trim().toLowerCase(),
      }))
      .filter((r) => r.name && r.email);

    if (reviewersInput.length === 0) {
      throw new BadRequestException('At least one reviewer with name and email is required.');
    }

    const baseUrl = (origin || 'https://www.gsign.in').replace(/\/+$/, '');
    const enrichedReviewers = reviewersInput.map((r) => {
      const rawToken = crypto.randomBytes(20).toString('hex');
      return {
        name: r.name,
        email: r.email,
        token_hash: this.hashToken(rawToken),
        token_encrypted: rawToken,
        review_url: `${baseUrl}/?draft_review=${rawToken}`,
        status: 'pending',
        responded_at: null,
      };
    });

    const { review, companyName } = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT r.*, t.name AS company_name
         FROM draft_reviews r
         JOIN tenants t ON t.id = r.tenant_id
         WHERE r.tenant_id = $1::uuid AND r.id = $2::uuid
         LIMIT 1`,
        [tenantId, reviewId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException('Draft review not found.');
      }
      const existing = existingRes.rows[0];
      if (existing.status === 'Finalised') {
        throw new BadRequestException('Finalised drafts cannot be sent for review.');
      }
      if (!existing.draft_storage_key && !existing.scanned_storage_key) {
        throw new BadRequestException('Please upload or generate a draft PDF or upload a scanned document before sending for review.');
      }

      const upd = await client.query(
        `UPDATE draft_reviews
         SET status = 'Under Review',
             reviewers_json = $3::jsonb,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, reviewId, JSON.stringify(enrichedReviewers)],
      );

      await client.query(
        `INSERT INTO draft_review_comments (tenant_id, review_id, revision_number, author_name, author_email, action_type, comment)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'comment', $6)`,
        [
          tenantId,
          reviewId,
          existing.revision_number,
          user?.fullName || user?.email || 'Sender',
          user?.email || null,
          input.message?.trim() || `Sent Revision ${existing.revision_number} to ${enrichedReviewers.length} reviewer(s).`,
        ],
      );

      return { review: upd.rows[0], companyName: existing.company_name || 'GSIGN Workspace' };
    });

    if (input.send_emails !== false) {
      await Promise.all(
        enrichedReviewers.map((r) =>
          this.emailService
            .sendNotification({
              tenantId,
              template: 'draft_review_invitation',
              to: r.email,
              payload: {
                reviewerName: r.name,
                senderName: user?.fullName || user?.email || 'GSIGN User',
                companyName,
                reviewTitle: review.title,
                revisionNumber: review.revision_number,
                reviewUrl: r.review_url,
                hasScannedCopy: Boolean(review.scanned_storage_key),
                message: input.message?.trim() || undefined,
              },
            })
            .catch(() => undefined),
        ),
      );
    }

    return review;
  }

  async addReviewerFeedback(
    tenantId: string,
    reviewId: string,
    input: {
      author_name: string;
      author_email?: string;
      action: 'comment' | 'changes_requested' | 'approved';
      comment: string;
    },
  ) {
    const commentText = input.comment?.trim();
    if (!commentText) {
      throw new BadRequestException('Comment or feedback is required.');
    }
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM draft_reviews WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`,
        [tenantId, reviewId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Draft review not found.');
      }
      const review = res.rows[0];
      if (review.status === 'Finalised') {
        throw new BadRequestException('Draft is already finalised.');
      }

      const nextStatus: DraftReviewStatus =
        input.action === 'changes_requested'
          ? 'Changes Requested'
          : input.action === 'approved'
            ? 'Approved'
            : review.status;

      const updatedReviewers = (Array.isArray(review.reviewers_json) ? review.reviewers_json : []).map((r: any) => {
        if (input.author_email && String(r.email || '').toLowerCase() === input.author_email.toLowerCase()) {
          return { ...r, status: input.action, responded_at: new Date().toISOString() };
        }
        return r;
      });

      const upd = await client.query(
        `UPDATE draft_reviews
         SET status = $3,
             reviewers_json = $4::jsonb,
             approved_at = CASE WHEN $3 = 'Approved' THEN NOW() ELSE approved_at END,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, reviewId, nextStatus, JSON.stringify(updatedReviewers)],
      );

      await client.query(
        `INSERT INTO draft_review_comments (tenant_id, review_id, revision_number, author_name, author_email, action_type, comment)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7)`,
        [
          tenantId,
          reviewId,
          review.revision_number,
          input.author_name?.trim() || input.author_email || 'Reviewer',
          input.author_email?.trim().toLowerCase() || null,
          input.action,
          commentText,
        ],
      );

      return upd.rows[0];
    });
  }

  async reviseDraft(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string },
    reviewId: string,
    note?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM draft_reviews WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`,
        [tenantId, reviewId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Draft review not found.');
      }
      const review = res.rows[0];
      if (review.status === 'Finalised') {
        throw new BadRequestException('Finalised drafts cannot be revised.');
      }
      const nextRev = Number(review.revision_number || 1) + 1;

      const upd = await client.query(
        `UPDATE draft_reviews
         SET revision_number = $3,
             status = 'Draft',
             approved_at = NULL,
             approved_by = NULL,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, reviewId, nextRev],
      );

      await client.query(
        `INSERT INTO draft_review_comments (tenant_id, review_id, revision_number, author_name, author_email, action_type, comment)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'revised', $6)`,
        [
          tenantId,
          reviewId,
          nextRev,
          user?.fullName || user?.email || 'Author',
          user?.email || null,
          note?.trim() || `Created Revision ${nextRev} for further review.`,
        ],
      );
      return upd.rows[0];
    });
  }

  async approveOrFinalise(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string },
    reviewId: string,
    target: 'Approved' | 'Finalised',
    note?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM draft_reviews WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`,
        [tenantId, reviewId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Draft review not found.');
      }
      const review = res.rows[0];
      if (target === 'Finalised' && review.status !== 'Approved') {
        throw new BadRequestException('Draft must be Approved before it can be Finalised for signing.');
      }

      const upd = await client.query(
        `UPDATE draft_reviews
         SET status = $3,
             approved_by = CASE WHEN $3 = 'Approved' THEN $4::uuid ELSE approved_by END,
             approved_at = CASE WHEN $3 = 'Approved' THEN NOW() ELSE approved_at END,
             finalised_at = CASE WHEN $3 = 'Finalised' THEN NOW() ELSE finalised_at END,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, reviewId, target, user?.id || null],
      );

      await client.query(
        `INSERT INTO draft_review_comments (tenant_id, review_id, revision_number, author_name, author_email, action_type, comment)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7)`,
        [
          tenantId,
          reviewId,
          review.revision_number,
          user?.fullName || user?.email || 'Approver',
          user?.email || null,
          target === 'Approved' ? 'approved' : 'finalised',
          note?.trim() || `Draft marked ${target}.`,
        ],
      );
      return upd.rows[0];
    });
  }

  async downloadReviewFile(tenantId: string, reviewId: string, kind: 'draft' | 'scanned') {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM draft_reviews WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`,
        [tenantId, reviewId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Draft review not found.');
      }
      const row = res.rows[0];
      const prefix = kind === 'draft' ? 'draft' : 'scanned';
      const key = row[`${prefix}_storage_key`];
      if (!key) {
        throw new NotFoundException(`No ${kind} file attached to this review.`);
      }
      const buffer = await this.storage.getPrivateObjectBuffer(
        row[`${prefix}_storage_provider`],
        row[`${prefix}_storage_bucket`],
        key,
      );
      const fileName = row[`${prefix}_file_name`] || `${kind}.pdf`;
      const mimeType = fileName.toLowerCase().endsWith('.png')
        ? 'image/png'
        : fileName.toLowerCase().endsWith('.jpg') || fileName.toLowerCase().endsWith('.jpeg')
          ? 'image/jpeg'
          : 'application/pdf';
      return { buffer, fileName, mimeType };
    });
  }

  // --- PUBLIC REVIEWER ACCESS (TOKEN-BASED) ---

  private async findReviewByPublicToken(token: string) {
    if (!token || token.length < 16) {
      throw new NotFoundException('Invalid draft review link.');
    }
    const tokenHash = this.hashToken(token);
    const match = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT r.*, t.name AS company_name
         FROM draft_reviews r
         JOIN tenants t ON t.id = r.tenant_id
         WHERE EXISTS (
           SELECT 1 FROM jsonb_array_elements(r.reviewers_json) elem
           WHERE elem->>'token_hash' = $1
         )
         LIMIT 1`,
        [tokenHash],
      );
      return res.rows[0] || null;
    });
    if (!match) {
      throw new NotFoundException('Draft review link not found or expired.');
    }
    const reviewer = (Array.isArray(match.reviewers_json) ? match.reviewers_json : []).find(
      (r: any) => r.token_hash === tokenHash,
    );
    return { review: match, reviewer };
  }

  async getPublicDraftReview(token: string) {
    const { review, reviewer } = await this.findReviewByPublicToken(token);
    const comments = await this.db.executeWithTenantContext(review.tenant_id, async (client) => {
      const res = await client.query(
        `SELECT id, revision_number, author_name, action_type, comment, created_at
         FROM draft_review_comments
         WHERE tenant_id = $1::uuid AND review_id = $2::uuid
         ORDER BY created_at ASC`,
        [review.tenant_id, review.id],
      );
      return res.rows;
    });

    return {
      id: review.id,
      title: review.title,
      description: review.description,
      status: review.status,
      revision_number: review.revision_number,
      company_name: review.company_name,
      has_draft_pdf: Boolean(review.draft_storage_key),
      draft_file_name: review.draft_file_name,
      has_scanned_copy: Boolean(review.scanned_storage_key),
      scanned_file_name: review.scanned_file_name,
      reviewer: reviewer ? { name: reviewer.name, email: reviewer.email, status: reviewer.status } : null,
      comments,
    };
  }

  async downloadPublicReviewFile(token: string, kind: 'draft' | 'scanned') {
    const { review } = await this.findReviewByPublicToken(token);
    return this.downloadReviewFile(review.tenant_id, review.id, kind);
  }

  async submitPublicReviewFeedback(
    token: string,
    input: { action: 'comment' | 'changes_requested' | 'approved'; comment: string },
  ) {
    const { review, reviewer } = await this.findReviewByPublicToken(token);
    return this.addReviewerFeedback(review.tenant_id, review.id, {
      author_name: reviewer?.name || 'External Reviewer',
      author_email: reviewer?.email || undefined,
      action: input.action,
      comment: input.comment,
    });
  }
}
