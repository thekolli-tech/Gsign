import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface AiUserMemoryItem {
    id: string;
    category: string;
    memoryKey: string;
    content: string;
    source: string;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface SaveMemoryInput {
    category?: string;
    memoryKey?: string;
    content: string;
    source?: 'user' | 'assistant';
}

const MAX_ACTIVE_MEMORIES = 20;
const MAX_MEMORY_CONTENT_CHARS = 500;
const MAX_MEMORY_KEY_CHARS = 100;
const ALLOWED_CATEGORIES = new Set(['general', 'preference', 'workflow', 'style', 'language', 'role']);

@Injectable()
export class AiMemoryService {
    constructor(private readonly db: DatabaseService) {}

    private async runWithTenantAndUser<T>(
        tenantId: string,
        userId: string,
        fn: (client: any) => Promise<T>,
    ): Promise<T> {
        return this.db.executeWithTenantContext(tenantId, async (client) => {
            await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [userId]);
            return fn(client);
        });
    }

    private normalizeCategory(raw?: string): string {
        const cleaned = String(raw || 'general').trim().toLowerCase();
        return ALLOWED_CATEGORIES.has(cleaned) ? cleaned : 'general';
    }

    private normalizeKey(rawKey: string | undefined, content: string): string {
        const base = (rawKey || content)
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '');
        return (base || `memory_${Date.now()}`).slice(0, MAX_MEMORY_KEY_CHARS);
    }

    private normalizeContent(raw: string): string {
        const trimmed = String(raw || '').trim();
        if (!trimmed) {
            throw new BadRequestException('Memory content cannot be empty.');
        }
        return trimmed.slice(0, MAX_MEMORY_CONTENT_CHARS);
    }

    private mapRow(row: any): AiUserMemoryItem {
        return {
            id: row.id,
            category: row.category,
            memoryKey: row.memory_key,
            content: row.content,
            source: row.source,
            isActive: Boolean(row.is_active),
            createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
            updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
        };
    }

    async listMemories(tenantId: string, userId: string): Promise<AiUserMemoryItem[]> {
        if (!tenantId || !userId) return [];
        try {
            return await this.runWithTenantAndUser(tenantId, userId, async (client) => {
                const res = await client.query(
                    `SELECT id, category, memory_key, content, source, is_active, created_at, updated_at
                     FROM ai_user_memories
                     WHERE tenant_id = $1 AND user_id = $2 AND is_active = true
                     ORDER BY updated_at DESC
                     LIMIT $3`,
                    [tenantId, userId, MAX_ACTIVE_MEMORIES],
                );
                return (res.rows || []).map((r: any) => this.mapRow(r));
            });
        } catch {
            // Gracefully return empty if table not yet migrated in isolated unit tests
            return [];
        }
    }

    async saveMemory(tenantId: string, userId: string, input: SaveMemoryInput): Promise<AiUserMemoryItem> {
        const content = this.normalizeContent(input.content);
        const category = this.normalizeCategory(input.category);
        const memoryKey = this.normalizeKey(input.memoryKey, content);
        const source = input.source === 'assistant' ? 'assistant' : 'user';

        return this.runWithTenantAndUser(tenantId, userId, async (client) => {
            const countRes = await client.query(
                `SELECT COUNT(*)::int AS cnt FROM ai_user_memories WHERE tenant_id = $1 AND user_id = $2 AND is_active = true`,
                [tenantId, userId],
            );
            const activeCount = countRes.rows[0]?.cnt || 0;

            const existingRes = await client.query(
                `SELECT id FROM ai_user_memories WHERE tenant_id = $1 AND user_id = $2 AND memory_key = $3`,
                [tenantId, userId, memoryKey],
            );
            if (!existingRes.rows[0] && activeCount >= MAX_ACTIVE_MEMORIES) {
                throw new BadRequestException(
                    `Maximum of ${MAX_ACTIVE_MEMORIES} saved memories reached. Delete or edit an existing memory first.`,
                );
            }

            const res = await client.query(
                `INSERT INTO ai_user_memories (tenant_id, user_id, category, memory_key, content, source, is_active, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, true, CURRENT_TIMESTAMP)
                 ON CONFLICT (tenant_id, user_id, memory_key)
                 DO UPDATE SET
                     category = EXCLUDED.category,
                     content = EXCLUDED.content,
                     source = EXCLUDED.source,
                     is_active = true,
                     updated_at = CURRENT_TIMESTAMP
                 RETURNING id, category, memory_key, content, source, is_active, created_at, updated_at`,
                [tenantId, userId, category, memoryKey, content, source],
            );
            return this.mapRow(res.rows[0]);
        });
    }

    async updateMemory(
        tenantId: string,
        userId: string,
        memoryId: string,
        updates: { content?: string; category?: string },
    ): Promise<AiUserMemoryItem> {
        const fields: string[] = [];
        const params: any[] = [tenantId, userId, memoryId];

        if (updates.content !== undefined) {
            params.push(this.normalizeContent(updates.content));
            fields.push(`content = $${params.length}`);
        }
        if (updates.category !== undefined) {
            params.push(this.normalizeCategory(updates.category));
            fields.push(`category = $${params.length}`);
        }

        if (fields.length === 0) {
            throw new BadRequestException('No valid memory fields provided for update.');
        }

        fields.push('updated_at = CURRENT_TIMESTAMP');

        return this.runWithTenantAndUser(tenantId, userId, async (client) => {
            const res = await client.query(
                `UPDATE ai_user_memories
                 SET ${fields.join(', ')}
                 WHERE tenant_id = $1 AND user_id = $2 AND id = $3
                 RETURNING id, category, memory_key, content, source, is_active, created_at, updated_at`,
                params,
            );
            if (!res.rows[0]) {
                throw new NotFoundException('Memory item not found.');
            }
            return this.mapRow(res.rows[0]);
        });
    }

    async deleteMemory(tenantId: string, userId: string, memoryId: string): Promise<{ deleted: true }> {
        return this.runWithTenantAndUser(tenantId, userId, async (client) => {
            const res = await client.query(
                `DELETE FROM ai_user_memories WHERE tenant_id = $1 AND user_id = $2 AND id = $3 RETURNING id`,
                [tenantId, userId, memoryId],
            );
            if (!res.rows[0]) {
                throw new NotFoundException('Memory item not found.');
            }
            return { deleted: true };
        });
    }
}
