import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';

interface StoredChallenge {
  challenge: string;
  userId?: string;
  rpId: string;
  expiresAt: number;
}

@Injectable()
export class PasskeysService {
  private readonly fallbackChallenges = new Map<string, StoredChallenge>();

  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  resolveRpConfig(requestOrigin?: string, requestHost?: string): {
    rpID: string;
    rpName: string;
    expectedOrigins: string[];
  } {
    const envRpId = process.env.WEBAUTHN_RP_ID?.trim();
    const envOrigins = (process.env.WEBAUTHN_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const defaultOrigins = [
      'https://www.gsign.in',
      'https://gsign.in',
      'https://gsign01.vercel.app',
      'http://localhost:5173',
      'http://localhost:3000',
    ];
    const expectedOrigins = envOrigins.length > 0 ? envOrigins : defaultOrigins;

    let rpID = envRpId || 'www.gsign.in';
    if (!envRpId && requestHost) {
      const hostOnly = requestHost.split(':')[0].trim().toLowerCase();
      if (hostOnly === 'localhost' || hostOnly === '127.0.0.1') {
        rpID = hostOnly;
      } else if (hostOnly.endsWith('gsign.in')) {
        rpID = 'gsign.in';
      } else if (hostOnly.endsWith('.vercel.app')) {
        rpID = hostOnly;
      } else if (/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(hostOnly)) {
        rpID = hostOnly;
      }
    }

    if (requestOrigin && !expectedOrigins.includes(requestOrigin)) {
      if (process.env.NODE_ENV !== 'production' && requestOrigin.startsWith('http://localhost:')) {
        expectedOrigins.push(requestOrigin);
      } else if (requestOrigin === `https://${rpID}`) {
        expectedOrigins.push(requestOrigin);
      }
    }

    return {
      rpID,
      rpName: 'GSIGN Enterprise',
      expectedOrigins,
    };
  }

  private async saveChallenge(key: string, payload: StoredChallenge): Promise<void> {
    if (this.redis && typeof this.redis.set === 'function') {
      await this.redis.set(key, JSON.stringify(payload));
      if (typeof this.redis.expire === 'function') {
        await this.redis.expire(key, 300);
      }
      return;
    }
    this.fallbackChallenges.set(key, payload);
  }

  private async consumeChallenge(key: string): Promise<StoredChallenge | null> {
    let raw: string | null = null;
    if (this.redis && typeof (this.redis as any).getdel === 'function') {
      raw = await (this.redis as any).getdel(key);
    } else if (this.redis && typeof this.redis.get === 'function') {
      raw = await this.redis.get(key);
      if (raw && typeof this.redis.del === 'function') {
        await this.redis.del(key);
      }
    } else {
      const entry = this.fallbackChallenges.get(key) || null;
      this.fallbackChallenges.delete(key);
      if (!entry || entry.expiresAt < Date.now()) return null;
      return entry;
    }

    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as StoredChallenge;
      if (!parsed || parsed.expiresAt < Date.now()) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async listUserPasskeys(userId: string) {
    return this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT id, credential_id, device_name, transports, backed_up, last_used_at, created_at
         FROM user_passkeys
         WHERE user_id = $1::uuid AND revoked_at IS NULL
         ORDER BY created_at DESC`,
        [userId],
      );
      return res.rows;
    });
  }

  async generateRegisterOptions(
    user: { id: string; email: string; fullName?: string; tenantId?: string | null },
    requestOrigin?: string,
    requestHost?: string,
  ) {
    const { rpID, rpName } = this.resolveRpConfig(requestOrigin, requestHost);
    const existing = await this.listUserPasskeys(user.id);

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: Buffer.from(user.id, 'utf8'),
      userName: user.email,
      userDisplayName: user.fullName || user.email,
      attestationType: 'none',
      excludeCredentials: existing.map((p) => ({
        id: p.credential_id,
        transports: Array.isArray(p.transports) ? p.transports : undefined,
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });

    const challengeId = crypto.randomUUID();
    await this.saveChallenge(`webauthn:reg:${challengeId}`, {
      challenge: options.challenge,
      userId: user.id,
      rpId: rpID,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    return {
      challenge_id: challengeId,
      options,
    };
  }

  async verifyRegisterResponse(
    user: { id: string; email: string; tenantId?: string | null },
    body: {
      challenge_id: string;
      device_name?: string;
      response: any;
    },
    requestOrigin?: string,
    requestHost?: string,
  ) {
    if (!body?.challenge_id || !body?.response) {
      throw new BadRequestException('challenge_id and WebAuthn registration response are required.');
    }

    const stored = await this.consumeChallenge(`webauthn:reg:${body.challenge_id}`);
    if (!stored || stored.userId !== user.id) {
      throw new UnauthorizedException('Passkey registration challenge is invalid or expired.');
    }

    const { expectedOrigins } = this.resolveRpConfig(requestOrigin, requestHost);
    const verification = await verifyRegistrationResponse({
      response: body.response,
      expectedChallenge: stored.challenge,
      expectedOrigin: expectedOrigins,
      expectedRPID: stored.rpId,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      throw new UnauthorizedException('Passkey registration verification failed.');
    }

    const { credentialID, credentialPublicKey, counter, aaguid, credentialBackedUp } =
      verification.registrationInfo;
    const credentialIdStr =
      typeof credentialID === 'string'
        ? credentialID
        : Buffer.from(credentialID).toString('base64url');
    const publicKeyB64 = Buffer.from(credentialPublicKey).toString('base64url');
    const transports = Array.isArray(body.response?.response?.transports)
      ? body.response.response.transports.map((t: any) => String(t))
      : [];
    const deviceName = String(body.device_name || 'Passkey').trim().slice(0, 120) || 'Passkey';

    return this.db.executeAsSuperAdmin(async (client) => {
      const insRes = await client.query(
        `INSERT INTO user_passkeys (
           user_id, tenant_id, credential_id, public_key_b64, counter,
           transports, device_name, aaguid, backed_up
         )
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::text[], $7, $8, $9)
         RETURNING id, credential_id, device_name, transports, backed_up, created_at`,
        [
          user.id,
          user.tenantId || null,
          credentialIdStr,
          publicKeyB64,
          counter,
          transports,
          deviceName,
          aaguid || null,
          Boolean(credentialBackedUp),
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, tenant_id, metadata)
         VALUES ($1::uuid, $2, 'PASSKEY_REGISTERED', 'user_passkey', $3, $4::uuid, $5::jsonb)`,
        [
          user.id,
          user.email,
          insRes.rows[0].id,
          user.tenantId || null,
          JSON.stringify({ device_name: deviceName, backed_up: Boolean(credentialBackedUp) }),
        ],
      );

      return insRes.rows[0];
    });
  }

  async revokePasskey(userId: string, email: string, passkeyId: string) {
    return this.db.executeAsSuperAdmin(async (client) => {
      const updRes = await client.query(
        `UPDATE user_passkeys
         SET revoked_at = NOW()
         WHERE id = $1::uuid AND user_id = $2::uuid AND revoked_at IS NULL
         RETURNING id, device_name`,
        [passkeyId, userId],
      );
      if (!updRes.rows[0]) {
        throw new NotFoundException('Passkey not found or already revoked.');
      }

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, metadata)
         VALUES ($1::uuid, $2, 'PASSKEY_REVOKED', 'user_passkey', $3, $4::jsonb)`,
        [userId, email, passkeyId, JSON.stringify({ device_name: updRes.rows[0].device_name })],
      );

      return { revoked: true, id: passkeyId };
    });
  }

  async generateLoginOptions(
    email?: string,
    requestOrigin?: string,
    requestHost?: string,
  ) {
    const { rpID } = this.resolveRpConfig(requestOrigin, requestHost);
    let allowCredentials: Array<{ id: string; transports?: any }> | undefined;

    if (email && email.trim()) {
      const cleanEmail = email.trim().toLowerCase();
      const rows = await this.db.executeAsSuperAdmin(async (client) => {
        const res = await client.query(
          `SELECT up.credential_id, up.transports
           FROM user_passkeys up
           JOIN users u ON u.id = up.user_id
           WHERE LOWER(u.email) = $1
             AND u.is_active = true
             AND up.revoked_at IS NULL`,
          [cleanEmail],
        );
        return res.rows;
      });
      if (rows.length === 0) {
        throw new NotFoundException('No active passkeys registered for this email.');
      }
      allowCredentials = rows.map((r) => ({
        id: r.credential_id,
        transports: Array.isArray(r.transports) ? r.transports : undefined,
      }));
    }

    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'preferred',
      allowCredentials,
    });

    const challengeId = crypto.randomUUID();
    await this.saveChallenge(`webauthn:auth:${challengeId}`, {
      challenge: options.challenge,
      rpId: rpID,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    return {
      challenge_id: challengeId,
      options,
    };
  }

  async verifyLoginAssertion(
    body: { challenge_id: string; response: any },
    requestOrigin?: string,
    requestHost?: string,
  ): Promise<{ userId: string; email: string; passkeyId: string }> {
    if (!body?.challenge_id || !body?.response?.id) {
      throw new BadRequestException('challenge_id and WebAuthn authentication response are required.');
    }

    const stored = await this.consumeChallenge(`webauthn:auth:${body.challenge_id}`);
    if (!stored) {
      throw new UnauthorizedException('Passkey login challenge is invalid or expired.');
    }

    const credentialId = String(body.response.id);
    const passkeyRow = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT up.*, u.email, u.is_active
         FROM user_passkeys up
         JOIN users u ON u.id = up.user_id
         WHERE up.credential_id = $1 AND up.revoked_at IS NULL
         LIMIT 1`,
        [credentialId],
      );
      return res.rows[0] || null;
    });

    if (!passkeyRow || !passkeyRow.is_active) {
      throw new UnauthorizedException('Passkey is invalid, revoked, or user account is inactive.');
    }

    const { expectedOrigins } = this.resolveRpConfig(requestOrigin, requestHost);
    const verification = await verifyAuthenticationResponse({
      response: body.response,
      expectedChallenge: stored.challenge,
      expectedOrigin: expectedOrigins,
      expectedRPID: stored.rpId,
      authenticator: {
        credentialID: passkeyRow.credential_id,
        credentialPublicKey: Buffer.from(passkeyRow.public_key_b64, 'base64url'),
        counter: Number(passkeyRow.counter || 0),
        transports: Array.isArray(passkeyRow.transports) ? passkeyRow.transports : undefined,
      },
      requireUserVerification: false,
    });

    if (!verification.verified) {
      throw new UnauthorizedException('Passkey authentication verification failed.');
    }

    const existingCounter = Number(passkeyRow.counter || 0);
    const newCounter = Number(verification.authenticationInfo.newCounter || 0);
    if (existingCounter > 0 && newCounter <= existingCounter) {
      throw new UnauthorizedException('Passkey signature counter replay detected.');
    }

    await this.db.executeAsSuperAdmin(async (client) => {
      await client.query(
        `UPDATE user_passkeys
         SET counter = $2,
             last_used_at = NOW()
         WHERE id = $1::uuid`,
        [passkeyRow.id, newCounter],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, metadata)
         VALUES ($1::uuid, $2, 'PASSKEY_LOGIN_SUCCESS', 'user_passkey', $3, $4::jsonb)`,
        [passkeyRow.user_id, passkeyRow.email, passkeyRow.id, JSON.stringify({ new_counter: newCounter })],
      );
    });

    return {
      userId: passkeyRow.user_id,
      email: passkeyRow.email,
      passkeyId: passkeyRow.id,
    };
  }

  async renamePasskey(userId: string, passkeyId: string, deviceName: string) {
    const cleanName = (deviceName || '').trim().slice(0, 120);
    if (!cleanName) {
      throw new BadRequestException('Passkey name cannot be empty.');
    }
    const res = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `UPDATE user_passkeys
         SET device_name = $3
         WHERE id = $1::uuid AND user_id = $2::uuid AND revoked_at IS NULL
         RETURNING id, device_name, created_at, last_used_at, backed_up, transports`,
        [passkeyId, userId, cleanName],
      );
    });
    if (res.rows.length === 0) {
      throw new NotFoundException('Passkey not found.');
    }
    return res.rows[0];
  }
}
