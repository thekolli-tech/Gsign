import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface CreateKnowledgeDto {
  category: 'policy' | 'template' | 'clause' | 'faq' | 'guideline' | 'pricing' | 'company_profile' | string;
  title: string;
  content: string;
  department?: string;
  targetDocumentType?: string;
  keywords?: string;
  enforcementLevel?: string;
  actionGuidance?: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class AiTrainerService {
  constructor(private readonly db: DatabaseService) {}

  private runWithTenant<T = any>(
    tenantId: string,
    fn: (client: { query: (sql: string, params?: any[]) => Promise<{ rows: any[]; rowCount?: number }> }) => Promise<T>,
  ): Promise<T> {
    if (typeof this.db.executeWithTenantContext === 'function') {
      return this.db.executeWithTenantContext(tenantId, fn);
    }
    return fn({ query: this.db.query.bind(this.db) });
  }

  async listKnowledge(tenantId: string, category?: string) {
    return this.runWithTenant(tenantId, async (client) => {
      if (category) {
        const res = await client.query(
          `SELECT id, category, title, content, is_active, metadata, created_at, updated_at
           FROM tenant_knowledge_base
           WHERE tenant_id = $1::uuid AND category = $2
           ORDER BY created_at DESC`,
          [tenantId, category],
        );
        return res.rows;
      }
      const res = await client.query(
        `SELECT id, category, title, content, is_active, metadata, created_at, updated_at
         FROM tenant_knowledge_base
         WHERE tenant_id = $1::uuid
         ORDER BY created_at DESC`,
        [tenantId],
      );
      return res.rows;
    });
  }

  async addKnowledge(tenantId: string, dto: CreateKnowledgeDto) {
    if (!dto.title?.trim() || !dto.content?.trim()) {
      throw new BadRequestException('Title and content are required for company knowledge base.');
    }

    const metadata = {
      ...(dto.metadata || {}),
      department: dto.department || 'All Departments (Global)',
      targetDocumentType: dto.targetDocumentType || 'All Agreement Types',
      keywords: dto.keywords || '',
      enforcementLevel: dto.enforcementLevel || 'Mandatory Rule',
      actionGuidance: dto.actionGuidance || '',
    };

    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `INSERT INTO tenant_knowledge_base (tenant_id, category, title, content, metadata)
         VALUES ($1::uuid, $2, $3, $4, $5::jsonb)
         RETURNING id, category, title, content, is_active, metadata, created_at`,
        [
          tenantId,
          dto.category || 'policy',
          dto.title.trim(),
          dto.content.trim(),
          JSON.stringify(metadata),
        ],
      ),
    );
    return res.rows[0];
  }

  async toggleKnowledgeActive(tenantId: string, id: string, isActive: boolean) {
    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `UPDATE tenant_knowledge_base
         SET is_active = $3, updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING id, is_active`,
        [id, tenantId, isActive],
      ),
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Knowledge base entry not found.');
    }
    return res.rows[0];
  }

  async deleteKnowledge(tenantId: string, id: string) {
    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `DELETE FROM tenant_knowledge_base
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING id`,
        [id, tenantId],
      ),
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Knowledge base entry not found.');
    }
    return { success: true, deleted_id: id };
  }
}
