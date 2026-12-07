import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiProviderOrchestrator } from './ai-provider';
import { validateAndProcessAiAttachment } from './ai-attachments';
import {
  executeGsignTool,
  GSIGN_AI_TOOLS,
  verifyAndConsumeConfirmationToken,
} from './ai-tools';

describe('GSIGN General-Purpose OpenAI Assistant — Scenarios A–J, Attachments & Security', () => {
  const tenantA = '11111111-1111-1111-1111-111111111111';
  const tenantB = '22222222-2222-2222-2222-222222222222';
  const adminUser = {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    email: 'admin@tenanta.com',
    fullName: 'Asha Admin',
    role: 'Company Admin',
    permissions: ['agreement:read', 'agreement:create', 'template:read', 'user:read', 'tenant:manage'],
  };
  const viewerUser = {
    id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    email: 'viewer@tenanta.com',
    fullName: 'Vijay Viewer',
    role: 'Viewer',
    permissions: ['template:read'],
  };

  const createDbMock = (initialHistory: Array<{ role: string; content: string }> = []) => {
    const savedMessages: any[] = [];
    const mockDb: any = {
      savedMessages,
      query: jest.fn(async (sql: string, params: any[] = []) => {
        if (sql.includes('INSERT INTO ai_conversations')) {
          return { rows: [{ id: 'conv-1' }] };
        }
        if (sql.includes('UPDATE ai_conversations')) {
          if (params[1] === 'conv-tenant-b' && params[2] === tenantA) {
            return { rows: [] };
          }
          return { rows: [{ id: params[1] }] };
        }
        if (sql.includes('INSERT INTO ai_messages')) {
          savedMessages.push({
            conversationId: params[0],
            tenantId: params[1],
            role: params[2],
            content: params[3],
            actionType: params[4],
          });
          return { rows: [{ id: `msg-${savedMessages.length}` }] };
        }
        if (sql.includes('FROM tenant_knowledge_base')) {
          return {
            rows: [
              {
                category: 'policy',
                title: 'Standard Notice Period',
                content: 'All employment offers include a 30-day notice period.',
              },
            ],
          };
        }
        if (sql.includes('SELECT role, content FROM ai_messages')) {
          return { rows: [...initialHistory].reverse() };
        }
        if (sql.includes('FROM agreements') && sql.includes('date_trunc')) {
          return { rows: [{ used_this_month: 7 }] };
        }
        if (sql.includes('FROM agreements')) {
          return {
            rows: [
              {
                id: 'ag-1',
                agreement_number: 'AGR-2026-0001',
                template_type: 'NDA',
                department: 'Legal',
                recipient_name: 'Priya Nair',
                status: 'Awaiting signature',
                fee_amount: 0,
              },
            ],
          };
        }
        return { rows: [] };
      }),
    };
    return mockDb;
  };

  afterEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_MODEL;
    jest.restoreAllMocks();
  });

  // Scenarios A, B, C, D, E: General-purpose intelligence without artificial restrictions
  it.each([
    ['A: Quantum computing for beginners', 'Explain quantum computing to a beginner', 'Qubits can exist in superposition...'],
    ['B: Professional business proposal', 'Write a professional business proposal for a SaaS rollout', '# Business Proposal\n\n## Executive Summary...'],
    ['C: Complex programming debugging', 'Debug this TypeScript async race condition in Promise.all', '```ts\n// Use an AbortController or mutex...\n```'],
    ['D: Financial calculation analysis', 'Calculate NPV for cashflows [-100000, 40000, 50000, 60000] at 10% discount rate', 'Using 10% discount rate, PV = ₹1,22,464, NPV = +₹22,464.'],
    ['E: Marketing strategy', 'Create a B2B SaaS launch marketing strategy for Indian SMBs', '## Go-To-Market Strategy\n1. LinkedIn founder-led content...'],
  ])('handles general-purpose scenario %s via OpenAI Responses API (store:false)', async (_label, prompt, mockReply) => {
    process.env.OPENAI_API_KEY = 'sk-test-mock';
    process.env.OPENAI_MODEL = 'gpt-4.1';
    const createMock = jest.fn().mockResolvedValue({
      output_text: mockReply,
      output: [],
      usage: { input_tokens: 150, output_tokens: 220, total_tokens: 370 },
    });
    const aiService = new AiService(
      createDbMock(),
      {} as any,
      new AiProviderOrchestrator({ responses: { create: createMock } } as any),
    );

    const res = await aiService.processChatMessage(tenantA, adminUser, { message: prompt, language: 'en' });

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-4.1',
        store: false,
        max_output_tokens: 4096,
      }),
    );
    expect(res.provider).toBe('openai');
    expect(res.model).toBe('gpt-4.1');
    expect(res.reply).toBe(mockReply);
  });

  // Scenario F: Explain a GSIGN agreement workflow
  it('Scenario F: explains GSIGN agreement workflow with grounded product knowledge', async () => {
    process.env.OPENAI_API_KEY = 'sk-test-mock';
    const createMock = jest.fn().mockResolvedValue({
      output_text: 'GSIGN agreements move from Draft -> Awaiting signature -> Fully signed with SHA-256 hashing.',
      output: [],
    });
    const aiService = new AiService(
      createDbMock(),
      {} as any,
      new AiProviderOrchestrator({ responses: { create: createMock } } as any),
    );

    const res = await aiService.processChatMessage(tenantA, adminUser, {
      message: 'How does the GSIGN agreement signing workflow work?',
      language: 'en',
    });

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        instructions: expect.stringContaining('SHA-256'),
      }),
    );
    expect(res.reply).toContain('Draft');
  });

  // Scenario G: Analyse an uploaded PDF (+ magic-byte validation for PDF/TXT/CSV/PNG/invalid)
  it('Scenario G: validates PDF/text/image attachments and sends PDF as input_file to OpenAI Responses API', async () => {
    const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
    const processedPdf = await validateAndProcessAiAttachment({
      originalname: 'contract.pdf',
      mimetype: 'application/pdf',
      size: pdfBuf.length,
      buffer: pdfBuf,
    });
    expect(processedPdf.kind).toBe('pdf');
    expect(processedPdf.dataUrl).toContain('data:application/pdf;base64,');

    // Reject spoofed PDF magic bytes
    await expect(
      validateAndProcessAiAttachment({
        originalname: 'fake.pdf',
        mimetype: 'application/pdf',
        size: 12,
        buffer: Buffer.from('NOT_A_PDF_123'),
      }),
    ).rejects.toThrow(BadRequestException);

    // Reject unsupported executable
    await expect(
      validateAndProcessAiAttachment({
        originalname: 'malware.exe',
        mimetype: 'application/octet-stream',
        size: 10,
        buffer: Buffer.from('MZ12345678'),
      }),
    ).rejects.toThrow(BadRequestException);

    process.env.OPENAI_API_KEY = 'sk-test-mock';
    const createMock = jest.fn().mockResolvedValue({
      output_text: 'This PDF is a 12-month SaaS agreement with a 30-day termination clause.',
      output: [],
    });
    const aiService = new AiService(
      createDbMock(),
      {} as any,
      new AiProviderOrchestrator({ responses: { create: createMock } } as any),
    );

    const res = await aiService.processChatMessage(tenantA, adminUser, {
      message: 'Summarize the key terms in this PDF',
      attachments: [processedPdf],
      language: 'en',
    });

    const callArg = createMock.mock.calls[0][0];
    const lastInput = callArg.input[callArg.input.length - 1];
    expect(Array.isArray(lastInput.content)).toBe(true);
    expect(lastInput.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'input_text', text: 'Summarize the key terms in this PDF' }),
        expect.objectContaining({ type: 'input_file', filename: 'contract.pdf' }),
      ]),
    );
    expect(res.reply).toContain('30-day termination clause');
  });

  // Scenario H: Multiple follow-up questions referencing earlier messages
  it('Scenario H: preserves multi-turn history and condenses long conversations', async () => {
    process.env.OPENAI_API_KEY = 'sk-test-mock';
    const createMock = jest.fn().mockResolvedValue({
      output_text: 'Based on our earlier NPV calculation of +₹22,464, the project is financially viable.',
      output: [],
    });
    const priorHistory = [
      { role: 'user', content: 'Calculate NPV for [-100000, 40000, 50000, 60000] at 10%.' },
      { role: 'assistant', content: 'NPV is +₹22,464.' },
    ];
    const aiService = new AiService(
      createDbMock(priorHistory),
      {} as any,
      new AiProviderOrchestrator({ responses: { create: createMock } } as any),
    );

    const res = await aiService.processChatMessage(tenantA, adminUser, {
      conversationId: 'conv-1',
      message: 'Should we approve it based on that number?',
      language: 'en',
    });

    const sentInput = createMock.mock.calls[0][0].input;
    expect(sentInput.length).toBeGreaterThanOrEqual(3);
    expect(res.reply).toContain('+₹22,464');
  });

  // Scenario I: Switch between English and Telugu
  it('Scenario I: switches naturally between English and Telugu', async () => {
    process.env.OPENAI_API_KEY = 'sk-test-mock';
    const createMock = jest.fn().mockResolvedValue({
      output_text: 'క్వాంటం కంప్యూటింగ్ అనేది క్విబిట్‌లను ఉపయోగించి సమస్యలను వేగంగా పరిష్కరించే సాంకేతికత.',
      output: [],
    });
    const aiService = new AiService(
      createDbMock(),
      {} as any,
      new AiProviderOrchestrator({ responses: { create: createMock } } as any),
    );

    const res = await aiService.processChatMessage(tenantA, adminUser, {
      message: 'తెలుగులో క్వాంటం కంప్యూటింగ్ గురించి వివరించు',
      language: 'te',
    });

    expect(res.reply).toContain('క్వాంటం');
  });

  // Scenario J: Ambiguous request asks for clarification
  it('Scenario J: handles ambiguous request by asking for clarification', async () => {
    process.env.OPENAI_API_KEY = 'sk-test-mock';
    const createMock = jest.fn().mockResolvedValue({
      output_text: 'Could you clarify what you would like to draft—an employment offer, NDA, or service contract?',
      output: [],
    });
    const aiService = new AiService(
      createDbMock(),
      {} as any,
      new AiProviderOrchestrator({ responses: { create: createMock } } as any),
    );

    const res = await aiService.processChatMessage(tenantA, adminUser, {
      message: 'Make it ready for tomorrow',
      language: 'en',
    });

    expect(res.reply).toContain('clarify');
  });

  // Exclusive OpenAI error handling (no silent downgrade / no fake deterministic AI)
  it('returns clear actionable error when OPENAI_API_KEY is missing or OpenAI API fails', async () => {
    delete process.env.OPENAI_API_KEY;
    const aiServiceNoKey = new AiService(createDbMock(), {} as any);
    await expect(
      aiServiceNoKey.processChatMessage(tenantA, adminUser, { message: 'Hello', language: 'en' }),
    ).rejects.toThrow(ServiceUnavailableException);

    process.env.OPENAI_API_KEY = 'sk-invalid';
    const invalidClient = {
      responses: { create: jest.fn().mockRejectedValue(Object.assign(new Error('Incorrect API key'), { status: 401 })) },
    } as any;
    const aiServiceInvalid = new AiService(createDbMock(), {} as any, new AiProviderOrchestrator(invalidClient));
    await expect(
      aiServiceInvalid.processChatMessage(tenantA, adminUser, { message: 'Hello', language: 'en' }),
    ).rejects.toThrow(/OpenAI authentication failed/);
  });

  // Tool RBAC, cross-tenant isolation & confirmation tokens
  it('enforces RBAC, cross-tenant isolation, and single-use confirmation tokens', async () => {
    const mockDb = createDbMock();
    const unauthorized = await executeGsignTool(
      'create_agreement_draft',
      { title: 'NDA', recipientName: 'Priya', recipientEmail: 'p@a.com', content: 'Body' },
      { tenantId: tenantA, user: viewerUser, runWithTenant: (_t, fn) => fn({ query: mockDb.query }) },
    );
    expect(unauthorized.ok).toBe(false);
    expect(unauthorized.error).toContain('Unauthorized');

    const conf = await executeGsignTool(
      'request_action_confirmation',
      { actionName: 'send_agreement', targetLabel: 'AGR-1', summary: 'Send link' },
      { tenantId: tenantA, user: adminUser, runWithTenant: (_t, fn) => fn({ query: mockDb.query }) },
    );
    const token = conf.actionHint?.payload.confirmationToken;
    expect(verifyAndConsumeConfirmationToken(token, tenantB, adminUser.id, 'send_agreement').valid).toBe(false);
    expect(verifyAndConsumeConfirmationToken(token, tenantA, adminUser.id, 'send_agreement').valid).toBe(true);
    expect(verifyAndConsumeConfirmationToken(token, tenantA, adminUser.id, 'send_agreement').valid).toBe(false);

    const aiService = new AiService(mockDb, {} as any, new AiProviderOrchestrator({ responses: { create: jest.fn() } } as any));
    await expect(aiService.getConversationMessages(tenantA, 'conv-1', viewerUser.id)).rejects.toThrow(NotFoundException);
    expect(GSIGN_AI_TOOLS.length).toBe(10);
  });
});
