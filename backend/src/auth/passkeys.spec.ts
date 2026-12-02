import * as assert from 'node:assert/strict';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { PasskeysService } from './passkeys.service';
import { SubmitSignatureDto } from '../signing/dto/signing.dto';

async function runTests() {
  // 1. Validate typed_signature in SubmitSignatureDto
  const sigDto = plainToInstance(SubmitSignatureDto, {
    signature_data_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    consent_accepted: true,
    consent_text: 'I consent to sign electronically using my typed signature.',
    signing_method: 'typed_signature',
  });
  const sigErrors = await validate(sigDto);
  assert.equal(sigErrors.length, 0);

  // 2. PasskeysService registration options, challenge single-use/replay prevention, and revocation
  const passkeys: any[] = [
    {
      id: 'pk-1',
      user_id: 'u1',
      credential_id: 'cred-abc',
      device_name: 'MacBook Pro',
      transports: ['internal'],
      revoked_at: null,
      created_at: new Date().toISOString(),
    },
  ];

  const mockDb = {
    executeAsSuperAdmin: async (fn: any) =>
      fn({
        query: async (sql: string, params: any[] = []) => {
          if (sql.includes('FROM user_passkeys') && sql.includes('revoked_at IS NULL')) {
            return { rows: passkeys.filter((p) => p.user_id === params[0] && !p.revoked_at) };
          }
          if (sql.includes('UPDATE user_passkeys') && sql.includes('SET device_name = $3')) {
            const found = passkeys.find(
              (p) => p.id === params[0] && p.user_id === params[1] && !p.revoked_at,
            );
            if (!found) return { rows: [] };
            found.device_name = params[2];
            return { rows: [found] };
          }
          if (sql.includes('UPDATE user_passkeys') && sql.includes('revoked_at = NOW()')) {
            const found = passkeys.find(
              (p) => p.id === params[0] && p.user_id === params[1] && !p.revoked_at,
            );
            if (!found) return { rows: [] };
            found.revoked_at = new Date().toISOString();
            return { rows: [found] };
          }
          return { rows: [] };
        },
      }),
  } as any;

  const service = new PasskeysService(mockDb);

  // RP config resolution
  const prodRp = service.resolveRpConfig('https://www.gsign.in', 'www.gsign.in');
  assert.equal(prodRp.rpID, 'gsign.in');
  assert.ok(prodRp.expectedOrigins.includes('https://www.gsign.in'));

  const localRp = service.resolveRpConfig('http://localhost:5173', 'localhost:3000');
  assert.equal(localRp.rpID, 'localhost');

  // Generate registration options (excludes existing cred-abc)
  const regOpts = await service.generateRegisterOptions(
    { id: 'u1', email: 'admin@acme.in', fullName: 'Admin' },
    'https://www.gsign.in',
    'www.gsign.in',
  );
  assert.ok(regOpts.challenge_id);
  assert.ok(regOpts.options.challenge);
  assert.equal(regOpts.options.excludeCredentials?.length, 1);

  // Invalid challenge rejected
  await assert.rejects(
    () =>
      service.verifyRegisterResponse(
        { id: 'u1', email: 'admin@acme.in' },
        { challenge_id: 'bad-challenge', response: { id: 'x' } },
      ),
    UnauthorizedException,
  );

  // Login options with no email (discoverable)
  const loginOpts = await service.generateLoginOptions(undefined, 'https://www.gsign.in', 'www.gsign.in');
  assert.ok(loginOpts.challenge_id);
  assert.ok(loginOpts.options.challenge);

  // Invalid login challenge rejected
  await assert.rejects(
    () =>
      service.verifyLoginAssertion({
        challenge_id: 'nonexistent',
        response: { id: 'cred-abc' },
      }),
    UnauthorizedException,
  );

  // Rename passkey succeeds and rejects empty names
  const renamed = await service.renamePasskey('u1', 'pk-1', 'Work Windows Hello');
  assert.equal(renamed.device_name, 'Work Windows Hello');
  await assert.rejects(
    () => service.renamePasskey('u1', 'pk-1', '   '),
    BadRequestException,
  );

  // Revoke passkey succeeds once, then throws NotFoundException on duplicate revoke
  const rev = await service.revokePasskey('u1', 'admin@acme.in', 'pk-1');
  assert.equal(rev.revoked, true);
  await assert.rejects(
    () => service.revokePasskey('u1', 'admin@acme.in', 'pk-1'),
    NotFoundException,
  );

  if (typeof describe !== 'function') {
    console.log('ALL TYPED SIGNATURES & PASSKEYS TESTS PASSED');
  }
}

if (typeof describe === 'function') {
  describe('PasskeysService & Typed Signatures', () => {
    it('passes all typed signature, WebAuthn challenge, rename, and revoke tests', async () => {
      await runTests();
    });
  });
} else {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
