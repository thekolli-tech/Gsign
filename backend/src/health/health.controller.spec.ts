import { HealthController } from './health.controller';
import { AiService } from '../ai/ai.service';

describe('HealthController & AI Readiness Validation', () => {
  const origOpenAi = process.env.OPENAI_API_KEY;
  const origGemini = process.env.GEMINI_API_KEY;
  const origResend = process.env.RESEND_API_KEY;
  const origEmailFrom = process.env.EMAIL_FROM;
  const origRzpKey = process.env.RAZORPAY_KEY_ID;
  const origRzpSecret = process.env.RAZORPAY_KEY_SECRET;
  const origRzpMode = process.env.RAZORPAY_MODE;

  afterEach(() => {
    const restore = (k: string, v: string | undefined) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    };
    restore('OPENAI_API_KEY', origOpenAi);
    restore('GEMINI_API_KEY', origGemini);
    restore('RESEND_API_KEY', origResend);
    restore('EMAIL_FROM', origEmailFrom);
    restore('RAZORPAY_KEY_ID', origRzpKey);
    restore('RAZORPAY_KEY_SECRET', origRzpSecret);
    restore('RAZORPAY_MODE', origRzpMode);
  });

  it('reports degraded when storage is configured but not operationally available, and omits diagnostics on public /health', async () => {
    process.env.OPENAI_API_KEY = '';
    process.env.GEMINI_API_KEY = 'gem-only';
    process.env.RESEND_API_KEY = 're_test';
    process.env.EMAIL_FROM = 'no-reply@gsign.in';
    process.env.RAZORPAY_KEY_ID = 'rzp_test_123';
    process.env.RAZORPAY_KEY_SECRET = 'sec_test';
    process.env.RAZORPAY_MODE = 'test';

    const dbMock: any = { query: jest.fn().mockResolvedValue({ rows: [{ healthy: 1 }] }) };
    const redisMock: any = { ping: jest.fn().mockResolvedValue('PONG') };
    const storageMock: any = {
      getDiagnostics: jest.fn().mockReturnValue({
        driver: 's3',
        productionMode: true,
        configured: true,
        bucketConfigured: true,
        endpointConfigured: true,
        credentialsConfigured: true,
      }),
      checkOperationalAvailability: jest.fn().mockResolvedValue({
        driver: 's3',
        productionMode: true,
        configured: true,
        operational: false,
        error: 'AccessDenied',
      }),
    };

    const controller = new HealthController(dbMock, redisMock, storageMock);
    const pub = await controller.getHealth();
    expect(pub.status).toBe('degraded');
    expect(pub.storage.configured).toBe(true);
    expect(pub.storage.operational).toBe(false);
    expect(pub.email).toEqual({ provider: 'resend', configured: true });
    expect(pub.payments).toEqual({ provider: 'razorpay', configured: true, mode: 'test' });
    expect(pub.ai).toEqual({ provider: 'openai', configured: false, model: 'gpt-4.1-mini' });
    expect((pub as any).diagnostics).toBeUndefined();

    const diag = await controller.getDiagnostics();
    expect((diag as any).diagnostics.storageError).toBe('AccessDenied');
    expect((diag as any).diagnostics.aiGeminiKeyIgnoredWithoutOpenAi).toBe(true);
  });

  it('reports ok when db, redis, and storage operational availability succeed, and AiService reports readiness mismatch', async () => {
    process.env.OPENAI_API_KEY = '';
    process.env.GEMINI_API_KEY = 'gem-only';

    const dbMock: any = { query: jest.fn().mockResolvedValue({ rows: [{ healthy: 1 }] }) };
    const redisMock: any = { ping: jest.fn().mockResolvedValue('PONG') };
    const storageMock: any = {
      getDiagnostics: jest.fn().mockReturnValue({
        driver: 's3',
        productionMode: true,
        configured: true,
        bucketConfigured: true,
        endpointConfigured: true,
        credentialsConfigured: true,
      }),
      checkOperationalAvailability: jest.fn().mockResolvedValue({
        driver: 's3',
        productionMode: true,
        configured: true,
        operational: true,
      }),
    };

    const controller = new HealthController(dbMock, redisMock, storageMock);
    const pub = await controller.getHealth();
    expect(pub.status).toBe('ok');
    expect(pub.storage.operational).toBe(true);

    const aiService = new AiService(dbMock, {} as any);
    const warnSpy = jest.spyOn((aiService as any).logger, 'warn').mockImplementation(() => {});
    aiService.onModuleInit();
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('GEMINI_API_KEY is set'));
    expect(aiService.getReadiness()).toEqual({
      provider: 'openai',
      configured: false,
      model: 'gpt-4.1-mini',
      geminiKeyPresentWithoutOpenAi: true,
    });
  });
});
