import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { StorageService } from '../documents/storage.service';

export const VAULT_CATEGORIES = [
  'Identity documents',
  'Address proof',
  'PAN and tax documents',
  'Employment documents',
  'Educational certificates',
  'Signed Offer Letters',
  'Agreements',
  'Experience certificates',
  'Other supporting documents',
] as const;

const SENSITIVE_CATEGORIES = new Set(['Identity documents', 'PAN and tax documents']);

@Injectable()
export class VaultService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
  ) {}

  private canAccessSensitive(user: any, permissions: string[] = []): boolean {
    return Boolean(
      user?.isPlatformOwner ||
        user?.isSuperAdmin ||
        permissions.includes('team:manage'),
    );
  }

  private detectMimeFromMagicBytes(buffer: Buffer, declaredMime?: string): string {
    if (!buffer || buffer.length < 4) {
      throw new BadRequestException('Uploaded file is empty or corrupted.');
    }
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
    if (buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      declaredMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      return declaredMime;
    }
    if (declaredMime === 'text/plain' && !buffer.includes(0x00)) return 'text/plain';
    throw new BadRequestException(
      'Unsupported file format. Allowed: valid PDF, PNG, JPEG, DOCX, or UTF-8 TXT.',
    );
  }

  private resolveAllowedContentType(fileName: string, declaredMime?: string): string {
    const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf' || declaredMime === 'application/pdf') return 'application/pdf';
    if (ext === 'png' || declaredMime === 'image/png') return 'image/png';
    if (ext === 'jpg' || ext === 'jpeg' || declaredMime === 'image/jpeg') return 'image/jpeg';
    if (
      ext === 'docx' ||
      declaredMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (ext === 'txt' || declaredMime === 'text/plain') return 'text/plain';
    throw new BadRequestException(
      'Unsupported file format. Allowed: valid PDF, PNG, JPEG, DOCX, or UTF-8 TXT.',
    );
  }

  async presignUpload(
    tenantId: string,
    body: { file_name?: string; mime_type?: string; byte_size?: number; owner_type?: string },
  ) {
    const fileName = body.file_name?.trim() || '';
    if (!fileName) {
      throw new BadRequestException('file_name is required.');
    }
    const byteSize = Number(body.byte_size || 0);
    if (!Number.isFinite(byteSize) || byteSize <= 0 || byteSize > 15 * 1024 * 1024) {
      throw new BadRequestException('File must be between 1 byte and 15 MB.');
    }
    const contentType = this.resolveAllowedContentType(fileName, body.mime_type);
    const ownerType = ['employee', 'client', 'agreement', 'company'].includes(body.owner_type || '')
      ? (body.owner_type as string)
      : 'company';
    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `tenants/${tenantId}/vault/${ownerType}/${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeFileName}`;
    const presigned = await this.storage.createPresignedUploadUrl(key, contentType, 120);
    if (!presigned) {
      return { mode: 'multipart' as const };
    }
    return {
      mode: 'presigned' as const,
      uploadUrl: presigned.uploadUrl,
      storageKey: key,
      bucket: presigned.bucket,
      contentType,
    };
  }

  async completePresignedUpload(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string; role?: string },
    body: {
      storage_key?: string;
      storage_bucket?: string;
      file_name?: string;
      mime_type?: string;
      owner_type?: string;
      employee_id?: string;
      agreement_id?: string;
      client_name?: string;
      client_email?: string;
      category?: string;
      folder_name?: string;
      title?: string;
      description?: string;
      expiry_date?: string;
      is_sensitive?: boolean | string;
    },
    ip?: string,
  ) {
    const key = body.storage_key?.trim() || '';
    if (!key || !key.startsWith(`tenants/${tenantId}/vault/`)) {
      throw new ForbiddenException('Invalid vault storage key for current tenant.');
    }
    const bucket = body.storage_bucket?.trim() || '';
    if (!bucket) {
      throw new BadRequestException('storage_bucket is required.');
    }
    const buffer = await this.storage.getPrivateObjectBuffer('s3', bucket, key);
    if (buffer.length > 15 * 1024 * 1024) {
      await this.storage.deletePrivateObject('s3', bucket, key).catch(() => undefined);
      throw new BadRequestException('File exceeds maximum 15 MB limit.');
    }
    let mimeType: string;
    try {
      mimeType = this.detectMimeFromMagicBytes(buffer, body.mime_type);
    } catch (err) {
      await this.storage.deletePrivateObject('s3', bucket, key).catch(() => undefined);
      throw err;
    }

    const category = body.category?.trim() || 'Other supporting documents';
    const ownerType = ['employee', 'client', 'agreement', 'company'].includes(body.owner_type || '')
      ? (body.owner_type as string)
      : body.employee_id
        ? 'employee'
        : body.client_name || body.client_email
          ? 'client'
          : 'company';
    const isSensitive =
      body.is_sensitive === true ||
      body.is_sensitive === 'true' ||
      SENSITIVE_CATEGORIES.has(category);
    const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
    const safeFileName = (body.file_name || 'document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO vault_documents (
           tenant_id, owner_type, employee_id, agreement_id, client_name, client_email,
           category, folder_name, title, description, file_name, mime_type, byte_size,
           sha256_hash, storage_provider, storage_bucket, storage_key, expiry_date,
           is_sensitive, uploaded_by_user_id, uploaded_by_name
         ) VALUES (
           $1::uuid, $2, $3::uuid, $4::uuid, $5, $6,
           $7, $8, $9, $10, $11, $12, $13::bigint,
           $14, 's3', $15, $16, $17::date,
           $18, $19::uuid, $20
         )
         RETURNING *`,
        [
          tenantId,
          ownerType,
          body.employee_id || null,
          body.agreement_id || null,
          body.client_name?.trim() || null,
          body.client_email?.trim().toLowerCase() || null,
          category,
          body.folder_name?.trim() || 'General',
          body.title?.trim() || safeFileName,
          body.description?.trim() || '',
          safeFileName,
          mimeType,
          buffer.length,
          sha256Hash,
          bucket,
          key,
          body.expiry_date || null,
          isSensitive,
          user?.id || null,
          user?.fullName || user?.email || 'Workspace User',
        ],
      );
      const doc = res.rows[0];
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'VAULT_DOCUMENT_UPLOADED', 'vault_document', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'unknown',
          user?.role || 'Member',
          doc.id,
          tenantId,
          JSON.stringify({ category, owner_type: ownerType, file_name: safeFileName, sha256_hash: sha256Hash, presigned: true }),
          ip || null,
        ],
      );
      return doc;
    });
  }

  async uploadDocument(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string; role?: string },
    file: { originalname: string; mimetype?: string; size: number; buffer: Buffer },
    body: {
      owner_type?: string;
      employee_id?: string;
      agreement_id?: string;
      client_name?: string;
      client_email?: string;
      category?: string;
      folder_name?: string;
      title?: string;
      description?: string;
      expiry_date?: string;
      is_sensitive?: boolean | string;
    },
    ip?: string,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException('File upload is required.');
    }
    if (file.size > 15 * 1024 * 1024) {
      throw new BadRequestException('File exceeds maximum 15 MB limit.');
    }

    const mimeType = this.detectMimeFromMagicBytes(file.buffer, file.mimetype);
    const category = body.category?.trim() || 'Other supporting documents';
    const ownerType = ['employee', 'client', 'agreement', 'company'].includes(body.owner_type || '')
      ? (body.owner_type as string)
      : body.employee_id
        ? 'employee'
        : body.client_name || body.client_email
          ? 'client'
          : 'company';
    const isSensitive =
      body.is_sensitive === true ||
      body.is_sensitive === 'true' ||
      SENSITIVE_CATEGORIES.has(category);

    const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const safeFileName = (file.originalname || 'document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `tenants/${tenantId}/vault/${ownerType}/${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeFileName}`;
    const stored = await this.storage.putPrivateObject(key, file.buffer, mimeType);

    try {
      return await this.db.executeWithTenantContext(tenantId, async (client) => {
        const res = await client.query(
          `INSERT INTO vault_documents (
             tenant_id, owner_type, employee_id, agreement_id, client_name, client_email,
             category, folder_name, title, description, file_name, mime_type, byte_size,
             sha256_hash, storage_provider, storage_bucket, storage_key, expiry_date,
             is_sensitive, uploaded_by_user_id, uploaded_by_name
           ) VALUES (
             $1::uuid, $2, $3::uuid, $4::uuid, $5, $6,
             $7, $8, $9, $10, $11, $12, $13::bigint,
             $14, $15, $16, $17, $18::date,
             $19, $20::uuid, $21
           )
           RETURNING *`,
          [
            tenantId,
            ownerType,
            body.employee_id || null,
            body.agreement_id || null,
            body.client_name?.trim() || null,
            body.client_email?.trim().toLowerCase() || null,
            category,
            body.folder_name?.trim() || 'General',
            body.title?.trim() || safeFileName,
            body.description?.trim() || '',
            safeFileName,
            mimeType,
            stored.byteSize,
            sha256Hash,
            stored.provider,
            stored.bucket,
            stored.key,
            body.expiry_date || null,
            isSensitive,
            user?.id || null,
            user?.fullName || user?.email || 'Workspace User',
          ],
        );
        const doc = res.rows[0];

        await client.query(
          `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
           VALUES ($1::uuid, $2, $3, 'VAULT_DOCUMENT_UPLOADED', 'vault_document', $4, $5::uuid, $6::jsonb, $7)`,
          [
            user?.id || null,
            user?.email || 'system@gsign.in',
            user?.role || 'System',
            doc.id,
            tenantId,
            JSON.stringify({ category, owner_type: ownerType, file_name: safeFileName, is_sensitive: isSensitive }),
            ip || null,
          ],
        );

        return doc;
      });
    } catch (err) {
      await this.storage.deletePrivateObject(stored.provider, stored.bucket, stored.key).catch(() => {});
      throw err;
    }
  }

  async listDocuments(
    tenantId: string,
    user: any,
    permissions: string[] = [],
    filters: {
      owner_type?: string;
      employee_id?: string;
      agreement_id?: string;
      category?: string;
      folder_name?: string;
      verification_status?: string;
      expiring_within_days?: number;
      search?: string;
    } = {},
  ) {
    const allowSensitive = this.canAccessSensitive(user, permissions);
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const params: any[] = [tenantId];
      const where: string[] = ['v.tenant_id = $1::uuid', 'v.deleted_at IS NULL'];

      if (!allowSensitive) {
        where.push('v.is_sensitive = false');
      }
      if (filters.owner_type) {
        params.push(filters.owner_type);
        where.push(`v.owner_type = $${params.length}`);
      }
      if (filters.employee_id) {
        params.push(filters.employee_id);
        where.push(`v.employee_id = $${params.length}::uuid`);
      }
      if (filters.agreement_id) {
        params.push(filters.agreement_id);
        where.push(`v.agreement_id = $${params.length}::uuid`);
      }
      if (filters.category) {
        params.push(filters.category);
        where.push(`v.category = $${params.length}`);
      }
      if (filters.folder_name) {
        params.push(filters.folder_name);
        where.push(`v.folder_name = $${params.length}`);
      }
      if (filters.verification_status) {
        params.push(filters.verification_status);
        where.push(`v.verification_status = $${params.length}`);
      }
      if (filters.expiring_within_days && filters.expiring_within_days > 0) {
        params.push(filters.expiring_within_days);
        where.push(`v.expiry_date IS NOT NULL AND v.expiry_date <= (CURRENT_DATE + ($${params.length}::int * INTERVAL '1 day'))`);
      }
      if (filters.search?.trim()) {
        params.push(`%${filters.search.trim().toLowerCase()}%`);
        const idx = params.length;
        where.push(
          `(LOWER(v.title) LIKE $${idx} OR LOWER(v.file_name) LIKE $${idx} OR LOWER(COALESCE(v.client_name, '')) LIKE $${idx} OR LOWER(COALESCE(e.full_name, '')) LIKE $${idx})`,
        );
      }

      const res = await client.query(
        `SELECT v.*, e.full_name AS employee_name, e.employee_code, a.agreement_number
         FROM vault_documents v
         LEFT JOIN employee_records e ON e.id = v.employee_id
         LEFT JOIN agreements a ON a.id = v.agreement_id
         WHERE ${where.join(' AND ')}
         ORDER BY v.created_at DESC
         LIMIT 500`,
        params,
      );
      return res.rows;
    });
  }

  async downloadDocument(
    tenantId: string,
    id: string,
    user: any,
    permissions: string[] = [],
    ip?: string,
  ) {
    const allowSensitive = this.canAccessSensitive(user, permissions);
    const doc = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM vault_documents WHERE tenant_id = $1::uuid AND id = $2::uuid AND deleted_at IS NULL LIMIT 1`,
        [tenantId, id],
      );
      const row = res.rows[0];
      if (!row) {
        throw new NotFoundException('Vault document not found.');
      }
      if (row.is_sensitive && !allowSensitive) {
        throw new ForbiddenException('You do not have permission to access sensitive identity or tax documents.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'VAULT_DOCUMENT_DOWNLOADED', 'vault_document', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          id,
          tenantId,
          JSON.stringify({ file_name: row.file_name, category: row.category }),
          ip || null,
        ],
      );
      return row;
    });

    const buffer = await this.storage.getPrivateObjectBuffer(
      doc.storage_provider,
      doc.storage_bucket,
      doc.storage_key,
    );
    return {
      buffer,
      fileName: doc.file_name as string,
      mimeType: doc.mime_type as string,
      sha256Hash: doc.sha256_hash as string,
    };
  }

  async verifyDocument(
    tenantId: string,
    user: any,
    id: string,
    dto: { status: 'verified' | 'rejected'; comment?: string },
    ip?: string,
  ) {
    if (!['verified', 'rejected'].includes(dto.status)) {
      throw new BadRequestException('Verification status must be verified or rejected.');
    }
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE vault_documents
         SET verification_status = $3,
             reviewer_user_id = $4::uuid,
             reviewer_name = $5,
             reviewer_comment = $6,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid AND deleted_at IS NULL
         RETURNING *`,
        [
          tenantId,
          id,
          dto.status,
          user?.id || null,
          user?.fullName || user?.email || 'Reviewer',
          dto.comment?.trim() || null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Vault document not found.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'VAULT_DOCUMENT_VERIFIED', 'vault_document', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          id,
          tenantId,
          JSON.stringify({ status: dto.status, comment: dto.comment || null }),
          ip || null,
        ],
      );
      return res.rows[0];
    });
  }

  async bulkVerify(
    tenantId: string,
    user: any,
    ids: string[],
    status: 'verified' | 'rejected',
    comment?: string,
    ip?: string,
  ) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new BadRequestException('At least one document ID is required.');
    }
    const uniqueIds = Array.from(new Set(ids));
    const updated = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE vault_documents
         SET verification_status = $3,
             reviewer_user_id = $4::uuid,
             reviewer_name = $5,
             reviewer_comment = $6,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = ANY($2::uuid[]) AND deleted_at IS NULL
         RETURNING *`,
        [
          tenantId,
          uniqueIds,
          status,
          user?.id || null,
          user?.fullName || user?.email || 'Reviewer',
          comment?.trim() || null,
        ],
      );
      if (res.rows.length !== uniqueIds.length) {
        throw new NotFoundException('One or more vault documents were not found.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         SELECT $1::uuid, $2, $3, 'VAULT_DOCUMENT_VERIFIED', 'vault_document', u.target_id, $5::uuid, $6::jsonb, $7
         FROM UNNEST($4::text[]) AS u(target_id)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          uniqueIds,
          tenantId,
          JSON.stringify({ status, comment: comment || null, bulk: true }),
          ip || null,
        ],
      );
      return res.rows;
    });
    return { updated_count: updated.length, documents: updated };
  }

  async deleteDocument(tenantId: string, user: any, id: string, ip?: string) {
    const doc = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE vault_documents
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid AND deleted_at IS NULL
         RETURNING *`,
        [tenantId, id],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Vault document not found.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'VAULT_DOCUMENT_DELETED', 'vault_document', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          id,
          tenantId,
          JSON.stringify({ file_name: res.rows[0].file_name }),
          ip || null,
        ],
      );
      return res.rows[0];
    });
    await this.storage
      .deletePrivateObject(doc.storage_provider, doc.storage_bucket, doc.storage_key)
      .catch(() => {});
    return { deleted: true, id };
  }

  async getHistory(tenantId: string, id: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, action, actor_email, actor_role, metadata, ip_address, created_at
         FROM audit_logs
         WHERE tenant_id = $1::uuid AND target_type = 'vault_document' AND target_id = $2
         ORDER BY created_at DESC
         LIMIT 500`,
        [tenantId, id],
      );
      return res.rows;
    });
  }
}
