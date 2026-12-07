import { ArgumentsHost, BadRequestException, HttpException, HttpStatus, Logger, ServiceUnavailableException } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter (HTTP 500 Information Disclosure Prevention)', () => {
  let filter: HttpExceptionFilter;
  let statusMock: jest.Mock;
  let jsonMock: jest.Mock;
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  const createHost = (url = '/api/v1/agreements'): ArgumentsHost =>
    ({
      switchToHttp: () => ({
        getResponse: () => ({ status: statusMock }),
        getRequest: () => ({ method: 'POST', url }),
      }),
    }) as unknown as ArgumentsHost;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    jsonMock = jest.fn();
    statusMock = jest.fn().mockReturnValue({ json: jsonMock });
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('never exposes raw JavaScript Error.message for unexpected 500 errors and preserves response format', () => {
    const internalErr = new Error(
      'relation "tenant_secrets" does not exist at postgres://admin:supersecret@10.0.0.5:5432/gsign',
    );
    filter.catch(internalErr, createHost('/api/v1/agreements'));

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(jsonMock).toHaveBeenCalledTimes(1);
    const body = jsonMock.mock.calls[0][0];
    expect(body).toEqual(
      expect.objectContaining({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Internal server error',
        path: '/api/v1/agreements',
      }),
    );
    expect(typeof body.timestamp).toBe('string');
    expect(body.message).not.toContain('tenant_secrets');
    expect(body.message).not.toContain('supersecret');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('masks internal message even when an HttpException has status 500', () => {
    const internalHttp = new HttpException(
      'ECONNREFUSED 127.0.0.1:6379 redis password=myredispass',
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
    filter.catch(internalHttp, createHost('/api/v1/auth/login'));

    expect(statusMock).toHaveBeenCalledWith(500);
    const body = jsonMock.mock.calls[0][0];
    expect(body.message).toBe('Internal server error');
    expect(body.message).not.toContain('ECONNREFUSED');
    expect(errorSpy).toHaveBeenCalled();
    const loggedMsg = String(errorSpy.mock.calls[0][0]);
    expect(loggedMsg).not.toContain('myredispass');
    expect(loggedMsg).toContain('[REDACTED]');
  });

  it('preserves expected 4xx HttpException messages', () => {
    const badReq = new BadRequestException('Invalid email format provided');
    filter.catch(badReq, createHost('/api/v1/auth/register'));

    expect(statusMock).toHaveBeenCalledWith(400);
    const body = jsonMock.mock.calls[0][0];
    expect(body).toEqual(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Invalid email format provided',
        path: '/api/v1/auth/register',
      }),
    );
    expect(warnSpy).toHaveBeenCalled();
  });

  it('redacts tokens, session cookies, passwords, and Aadhaar numbers from server logs', () => {
    const err = new Error(
      'Failed for Bearer eyJhbGciOiJIUzI1NiJ9.abc.def cookie=gsign_session=sess123 aadhaar=123456789012',
    );
    filter.catch(err, createHost('/api/v1/signing?token=secret_tok_999'));

    expect(errorSpy).toHaveBeenCalled();
    const loggedMsg = String(errorSpy.mock.calls[0][0]);
    expect(loggedMsg).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(loggedMsg).not.toContain('secret_tok_999');
    expect(loggedMsg).not.toContain('123456789012');
    expect(loggedMsg).toContain('[REDACTED]');
  });

  it('preserves intentional 503 ServiceUnavailableException messages instead of masking as Internal server error', () => {
    const unavailable = new ServiceUnavailableException(
      'OpenAI API key (OPENAI_API_KEY) is not configured on the backend.',
    );
    filter.catch(unavailable, createHost('/api/v1/ai/chat'));

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    const body = jsonMock.mock.calls[0][0];
    expect(body).toEqual(
      expect.objectContaining({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'OpenAI API key (OPENAI_API_KEY) is not configured on the backend.',
      }),
    );
  });
});
