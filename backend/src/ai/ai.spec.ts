import { ServiceUnavailableException } from '@nestjs/common';
import { AiService, normalizeLanguageCode } from './ai.service';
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

  describe('AiService - Multilingual OpenAI Primary + Gemini Fallback', () => {
    const originalGeminiEnv = process.env.GEMINI_API_KEY;
    const originalOpenAiEnv = process.env.OPENAI_API_KEY;
    const originalFetch = global.fetch;

    afterEach(() => {
      process.env.GEMINI_API_KEY = originalGeminiEnv;
      process.env.OPENAI_API_KEY = originalOpenAiEnv;
      global.fetch = originalFetch;
    });

    it('normalizes unsupported language codes safely to English', () => {
      expect(normalizeLanguageCode('te')).toBe('te');
      expect(normalizeLanguageCode('hi')).toBe('hi');
      expect(normalizeLanguageCode('ta')).toBe('ta');
      expect(normalizeLanguageCode('kn')).toBe('kn');
      expect(normalizeLanguageCode('en')).toBe('en');
      expect(normalizeLanguageCode('xx')).toBe('en');
      expect(normalizeLanguageCode(undefined)).toBe('en');
    });

    it('sends selected language instructions to Gemini, preserves conversationId on language switch, and returns provider=gemini', async () => {
      delete process.env.OPENAI_API_KEY;
      process.env.GEMINI_API_KEY = 'test-key-not-real';
      const capturedBodies: any[] = [];
      global.fetch = jest.fn(async (_url: any, init: any) => {
        const body = JSON.parse(init.body);
        capturedBodies.push(body);
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        reply: 'నమస్కారం! నేను మీకు తెలుగులో సహాయం చేయగలను.',
                        action: { type: 'general' },
                        suggestedPrompts: ['కొత్త ఒప్పಂದం తయారు చేయి'],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        } as any;
      });

      const mockDb: any = {
        query: jest.fn(async (sql: string) => {
          if (sql.includes('FROM tenant_knowledge_base')) return { rows: [] };
          if (sql.includes('FROM ai_messages')) {
            return {
              rows: [
                { role: 'user', content: 'Hello' },
                { role: 'assistant', content: 'Hi there!' },
                { role: 'user', content: 'Explain NDA' },
              ],
            };
          }
          return { rows: [] };
        }),
      };

      const aiService = new AiService(mockDb, {} as any);
      const res = await aiService.processChatMessage(tenantA, user, {
        conversationId: 'conv-existing-1',
        message: 'Explain NDA',
        language: 'te',
        agreementLanguage: 'en',
      });

      expect(res.conversationId).toBe('conv-existing-1');
      expect(res.provider).toBe('gemini');
      expect(res.reply).toContain('తెలుగు');
      expect(capturedBodies[0].systemInstruction.parts[0].text).toContain('Telugu (తెలుగు)');
    });

    it('throws ServiceUnavailableException instead of silently fabricating a response when Gemini fails', async () => {
      process.env.GEMINI_API_KEY = 'test-key-not-real';
      global.fetch = jest.fn(async () => ({
        ok: false,
        status: 503,
        text: async () => 'Service Unavailable',
      })) as any;

      const mockDb: any = {
        query: jest.fn(async (sql: string) => {
          if (sql.includes('INSERT INTO ai_conversations')) return { rows: [{ id: 'conv-fail' }] };
          if (sql.includes('FROM tenant_knowledge_base')) return { rows: [] };
          if (sql.includes('FROM ai_messages')) return { rows: [{ role: 'user', content: 'Help' }] };
          return { rows: [] };
        }),
      };

      const aiService = new AiService(mockDb, {} as any);
      await expect(
        aiService.processChatMessage(tenantA, user, { message: 'Help', language: 'hi' }),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('uses OpenAI as primary provider when OPENAI_API_KEY is configured and tracks usage', async () => {
      process.env.OPENAI_API_KEY = 'test-openai-key';
      process.env.GEMINI_API_KEY = 'test-gemini-key';
      const calledUrls: string[] = [];

      global.fetch = jest.fn(async (url: any) => {
        calledUrls.push(String(url));
        return {
          ok: true,
          json: async () => ({
            model: 'gpt-4o-mini',
            usage: { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165 },
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    reply: 'నమస్కారం! OpenAI ద్వారా నేను మీకు సహాయం చేయగలను.',
                    action: { type: 'general' },
                    suggestedPrompts: ['కొత్త ఒప్పందం'],
                  }),
                },
              },
            ],
          }),
        } as any;
      });

      const mockDb: any = {
        query: jest.fn(async (sql: string) => {
          if (sql.includes('INSERT INTO ai_conversations')) return { rows: [{ id: 'conv-openai' }] };
          if (sql.includes('FROM tenant_knowledge_base')) return { rows: [] };
          if (sql.includes('FROM ai_messages')) return { rows: [{ role: 'user', content: 'Hello' }] };
          return { rows: [] };
        }),
      };

      const aiService = new AiService(mockDb, {} as any);
      const res = await aiService.processChatMessage(tenantA, user, {
        message: 'Hello',
        language: 'te',
      });

      expect(calledUrls[0]).toContain('api.openai.com/v1/chat/completions');
      expect(calledUrls.length).toBe(1);
      expect(res.provider).toBe('openai');
      expect(res.model).toBe('gpt-4o-mini');
      expect(res.usage?.totalTokens).toBe(165);
    });

    it('falls back to Gemini when OpenAI fails and marks fallbackFrom=openai', async () => {
      process.env.OPENAI_API_KEY = 'test-openai-key';
      process.env.GEMINI_API_KEY = 'test-gemini-key';

      global.fetch = jest.fn(async (url: any) => {
        const u = String(url);
        if (u.includes('api.openai.com')) {
          return { ok: false, status: 503, text: async () => 'OpenAI Overloaded' } as any;
        }
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        reply: 'Gemini fallback response in Hindi.',
                        action: { type: 'general' },
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        } as any;
      });

      const mockDb: any = {
        query: jest.fn(async (sql: string) => {
          if (sql.includes('INSERT INTO ai_conversations')) return { rows: [{ id: 'conv-fb' }] };
          if (sql.includes('FROM tenant_knowledge_base')) return { rows: [] };
          if (sql.includes('FROM ai_messages')) return { rows: [{ role: 'user', content: 'Help' }] };
          return { rows: [] };
        }),
      };

      const aiService = new AiService(mockDb, {} as any);
      const res = await aiService.processChatMessage(tenantA, user, {
        message: 'Help',
        language: 'hi',
      });

      expect(res.provider).toBe('gemini');
      expect(res.fallbackFrom).toBe('openai');
    });
  });
});
