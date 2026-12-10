import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';

describe('AuthController Session Cookie Security', () => {
  const originalVercel = process.env.VERCEL;

  afterEach(() => {
    if (originalVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = originalVercel;
    }
  });

  function makeController(nodeEnv: string) {
    const authServiceMock: any = {
      login: jest.fn().mockResolvedValue({
        mfa_required: false,
        session: { sessionId: 'sess-123', userId: 'u-1', email: 'a@acme.in' },
      }),
    };
    const configMock = new ConfigService({
      NODE_ENV: nodeEnv,
      SESSION_COOKIE_NAME: 'gsign_session',
      COOKIE_SAME_SITE: 'lax',
      SESSION_MAX_AGE_SECONDS: 86400,
    });
    const passkeysMock: any = {};
    return new AuthController(authServiceMock, configMock, passkeysMock);
  }

  it('sets secure=true on session cookie when VERCEL is set even if NODE_ENV is not production', async () => {
    process.env.VERCEL = '1';
    const controller = makeController('test');
    const resMock: any = { cookie: jest.fn() };
    const reqMock: any = { headers: {}, ip: '127.0.0.1' };

    await controller.login({ email: 'a@acme.in', password: 'secret' } as any, reqMock, resMock);

    expect(resMock.cookie).toHaveBeenCalledWith(
      'gsign_session',
      'sess-123',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
      }),
    );
  });

  it('sets secure=false locally when NODE_ENV=test and VERCEL is unset', async () => {
    delete process.env.VERCEL;
    const controller = makeController('test');
    const resMock: any = { cookie: jest.fn() };
    const reqMock: any = { headers: {}, ip: '127.0.0.1' };

    await controller.login({ email: 'a@acme.in', password: 'secret' } as any, reqMock, resMock);

    expect(resMock.cookie).toHaveBeenCalledWith(
      'gsign_session',
      'sess-123',
      expect.objectContaining({
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
      }),
    );
  });
});
