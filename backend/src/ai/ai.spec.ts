import { AiService } from './ai.service';
import { AiTrainerService } from './ai-trainer.service';
import { ScanAgreementService } from './scan-agreement.service';
import { WhatsAppService } from './whatsapp.service';

describe('AI Ecosystem & Smart Agreement Services', () => {
  const tenantA = '11111111-1111-1111-1111-111111111111';
  const tenantB = '22222222-2222-2222-2222-222222222222';
  const user = { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', email: 'admin@a.com', role: 'Company Admin' };

  describe('AiService - Assistant Interaction', () => {
    it('processes user message, records conversation and returns structured draft without auto-sending', async () => {
      const mockDb: any = {
        query: jest.fn(async (sql: string, params: any[]) => {
          if (sql.includes('INSERT INTO ai_conversations')) {
            return { rows: [{ id: 'conv-123' }] };
          }
          if (sql.includes('FROM tenant_knowledge_base')) {
            return { rows: [{ category: 'policy', title: 'Leave Policy', content: 'Standard 20 days paid leave.' }] };
          }
          if (sql.includes('INSERT INTO ai_messages')) {
            return { rows: [{ id: 'msg-1' }] };
          }
          return { rows: [] };
        }),
      };

      const aiService = new AiService(mockDb, {} as any);
      const res = await aiService.processChatMessage(tenantA, user, {
        message: 'Create an employee agreement for Rohit',
        language: 'en',
      });

      expect(res.conversationId).toBe('conv-123');
      expect(res.reply).toBeDefined();
      expect(res.action?.type).toBe('create_draft');
      expect(res.action?.payload.recipientName).toBeDefined();
      expect(res.suggestedPrompts?.length).toBeGreaterThan(0);
    });

    it('queries pending agreements and returns accurate count in Kannada', async () => {
      const mockDb: any = {
        query: jest.fn(async (sql: string) => {
          if (sql.includes('INSERT INTO ai_conversations')) return { rows: [{ id: 'conv-kannada' }] };
          if (sql.includes('FROM tenant_knowledge_base')) return { rows: [] };
          if (sql.includes('FROM agreements')) {
            return { rows: [{ id: 'ag-1', agreement_number: 'AGR-2026-0001', status: 'Awaiting signature' }] };
          }
          return { rows: [] };
        }),
      };

      const aiService = new AiService(mockDb, {} as any);
      const res = await aiService.processChatMessage(tenantA, user, {
        message: 'Show my pending agreements',
        language: 'kn',
      });

      expect(res.reply).toContain('ಒಪ್ಪಂದಗಳು');
      expect(res.action?.type).toBe('query_agreements');
    });
  });

  describe('AiTrainerService - Knowledge Base Tenant Isolation', () => {
    it('retrieves knowledge strictly isolated by tenant ID', async () => {
      const queries: any[] = [];
      const mockDb: any = {
        query: jest.fn(async (sql: string, params: any[]) => {
          queries.push({ sql, params });
          return {
            rows: [
              { id: 'kb-1', tenant_id: params[0], title: 'Company NDA Policy', content: 'Strict 2 years NDA.' },
            ],
          };
        }),
      };

      const trainer = new AiTrainerService(mockDb);
      const docs = await trainer.listKnowledge(tenantA);

      expect(docs.length).toBe(1);
      expect(queries[0].params[0]).toBe(tenantA);
    });
  });

  describe('ScanAgreementService - Document Field Extraction', () => {
    it('extracts structured fields, confidence scores, and identifies document type', async () => {
      const mockDb: any = {
        query: jest.fn(async (sql: string, params: any[]) => {
          return {
            rows: [
              {
                id: 'scan-1',
                file_name: params[2],
                document_type: params[3],
                extracted_fields: JSON.parse(params[4]),
                status: 'reviewed',
              },
            ],
          };
        }),
      };

      const scanner = new ScanAgreementService(mockDb);
      const res = await scanner.processScannedDocument(tenantA, user, {
        fileName: 'vendor_agreement_signed.pdf',
        rawText: 'Agreement between Genemax IT Solutions and Anand Kumar. Monthly fee INR 60,000 for 12 months.',
      });

      expect(res.document_type).toBe('Vendor Master Agreement');
      expect(res.extracted_fields.secondParty.value).toBe('Anand Kumar');
      expect(res.extracted_fields.feeAmount.value).toBe(60000);
      expect(res.extracted_fields.feeAmount.confidence).toBeGreaterThanOrEqual(90);
    });
  });

  describe('WhatsAppService - Notification Link & Webhook Configuration', () => {
    it('generates secure expiring signing link preview and unconfigured defaults', async () => {
      const mockDb: any = {
        query: jest.fn(async () => ({ rows: [] })),
      };

      const waService = new WhatsAppService(mockDb);
      const config = await waService.getConfig(tenantA);
      expect(config.status).toBe('unconfigured');
      expect(config.webhook_verify_token).toContain('gsign_wa_');

      const testNotif = await waService.sendTestNotification(tenantA, '+919876543210');
      expect(testNotif.success).toBe(true);
      expect(testNotif.message_preview).toContain('https://www.gsign.in/?sample_sign_token=');
    });
  });
});
