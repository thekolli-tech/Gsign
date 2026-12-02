import * as assert from 'node:assert/strict';
import * as crypto from 'crypto';
import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { WhatsAppService } from './whatsapp.service';
import { AiController } from './ai.controller';
import { PERMISSIONS_KEY } from '../common/decorators/auth.decorators';

async function runTests() {
  const messages: any[] = [];
  const auditLogs: any[] = [];
  const webhookEvents = new Set<string>();
  let savedConfig: any = null;
  let savedTemplate: any = null;

  const mockDb = {
    executeWithTenantContext: async (_tid: string, fn: any) =>
      fn({
        query: async (sql: string, params: any[] = []) => {
          if (sql.includes('FROM whatsapp_configs')) {
            return { rows: savedConfig ? [savedConfig] : [] };
          }
          if (sql.includes('INSERT INTO whatsapp_configs')) {
            savedConfig = {
              tenant_id: params[0],
              phone_number_id: params[1],
              business_account_id: params[2],
              webhook_verify_token: params[3],
              is_enabled: params[4],
              status: params[5],
              api_version: params[6],
              access_token_ciphertext: params[7],
              app_secret_ciphertext: params[8],
              has_tenant_token: Boolean(params[7]),
              has_tenant_secret: Boolean(params[8]),
              fallback_to_email: true,
            };
            return { rows: [savedConfig] };
          }
          if (sql.includes('INSERT INTO whatsapp_templates')) {
            savedTemplate = {
              template_key: params[1],
              meta_template_name: params[2],
              language_code: params[3],
              approval_status: params[5],
              variable_order: params[7],
              is_active: params[8],
            };
            return { rows: [savedTemplate] };
          }
          if (sql.includes('FROM whatsapp_templates')) {
            return { rows: savedTemplate ? [savedTemplate] : [] };
          }
          if (sql.includes('FROM whatsapp_messages') && sql.includes('idempotency_key')) {
            const found = messages.find((m) => m.idempotency_key === params[1]);
            return { rows: found ? [found] : [] };
          }
          if (sql.includes('INSERT INTO whatsapp_messages')) {
            const isFail = sql.includes("'failed'");
            const row = {
              id: `wamsg-${messages.length + 1}`,
              tenant_id: params[0],
              template_key: params[3],
              recipient_phone_e164: params[4],
              meta_message_id: isFail ? null : params[5],
              idempotency_key: isFail ? params[5] : params[6],
              status: isFail ? 'failed' : 'sent',
            };
            messages.push(row);
            return { rows: [row] };
          }
          return { rows: [] };
        },
      }),
    executeAsSuperAdmin: async (fn: any) =>
      fn({
        query: async (sql: string, params: any[] = []) => {
          if (sql.includes('FROM whatsapp_configs')) {
            if (sql.includes('phone_number_id')) {
              return {
                rows: savedConfig?.phone_number_id === params[0] ? [savedConfig] : [],
              };
            }
            return {
              rows: savedConfig?.webhook_verify_token === params[0] ? [savedConfig] : [],
            };
          }
          if (sql.includes('INSERT INTO audit_logs')) {
            auditLogs.push({
              tenant_id: params[0],
              actor_email: params[1],
              action: 'WHATSAPP_INBOUND_MESSAGE',
              target_id: params[2],
              metadata: JSON.parse(params[3]),
            });
            return { rows: [] };
          }
          if (sql.includes('INSERT INTO whatsapp_webhook_events')) {
            if (webhookEvents.has(params[0])) return { rows: [] };
            webhookEvents.add(params[0]);
            return { rows: [{ id: 'evt-1' }] };
          }
          if (sql.includes('UPDATE whatsapp_messages')) {
            const target = messages.find((m) => m.meta_message_id === params[0]);
            if (target) target.status = params[1];
            return { rows: [] };
          }
          return { rows: [] };
        },
      }),
  } as any;

  const svc = new WhatsAppService(mockDb);

  // 1. Phone E.164 normalization & validation
  assert.equal(svc.normalizePhoneE164('9876543210'), '+919876543210');
  assert.equal(svc.normalizePhoneE164('+1 (415) 555-2671'), '+14155552671');
  assert.throws(() => svc.normalizePhoneE164('123'), BadRequestException);

  // 2. Template parameter rendering
  const rendered = svc.renderTemplateParameters(
    ['recipient_name', 'company_name', 'agreement_title', 'signing_url'],
    {
      recipient_name: 'Aarav',
      company_name: 'Genemax',
      agreement_title: 'Offer Letter',
      signing_url: 'https://www.gsign.in/?token=abc',
    },
  );
  assert.equal(rendered.length, 4);
  assert.equal(rendered[0].text, 'Aarav');

  // 3. Config encryption (never returns raw accessToken)
  const updatedCfg = await svc.updateConfig('tenant-1', {
    phoneNumberId: '1029384756',
    businessAccountId: '99887766',
    webhookVerifyToken: 'verify_tok_123',
    accessToken: 'EAAG_SECRET_TOKEN',
    isEnabled: true,
  });
  assert.equal((updatedCfg as any).access_token, undefined);

  // 4. Reject dispatch when template not approved (recommends email fallback)
  const unapprovedRes = (await svc.sendTemplateMessage('tenant-1', {
    templateKey: 'agreement_invitation',
    recipientPhone: '+919876543210',
    variables: { recipient_name: 'Aarav', company_name: 'Genemax', agreement_title: 'NDA', signing_url: 'https://www.gsign.in/?t=1' },
    idempotencyKey: 'wa-unapproved-1',
  })) as any;
  assert.equal(unapprovedRes.delivered, false);
  assert.equal(unapprovedRes.error_code, 'TEMPLATE_NOT_APPROVED');
  assert.equal(unapprovedRes.fallback_recommended, true);

  // 5. Approve template + mock Meta Cloud API fetch success + idempotency
  await svc.upsertTemplate('tenant-1', {
    template_key: 'agreement_invitation',
    meta_template_name: 'gsign_agreement_invitation',
    approval_status: 'approved',
    variable_order: ['recipient_name', 'company_name', 'agreement_title', 'signing_url'],
  });

  const origFetch = global.fetch;
  global.fetch = (async () => ({
    ok: true,
    status: 200,
    json: async () => ({ messages: [{ id: 'wamid.HBgMOTE5ODc2NTQzMjEw' }] }),
  })) as any;

  try {
    const sent = (await svc.sendTemplateMessage('tenant-1', {
      templateKey: 'agreement_invitation',
      recipientPhone: '+919876543210',
      variables: { recipient_name: 'Aarav', company_name: 'Genemax', agreement_title: 'NDA', signing_url: 'https://www.gsign.in/?t=1' },
      idempotencyKey: 'wa-invite-1',
    })) as any;
    assert.equal(sent.delivered, true);
    assert.equal(sent.meta_message_id, 'wamid.HBgMOTE5ODc2NTQzMjEw');

    // Duplicate idempotencyKey returns deduplicated=true without second fetch
    const dup = (await svc.sendTemplateMessage('tenant-1', {
      templateKey: 'agreement_invitation',
      recipientPhone: '+919876543210',
      variables: { recipient_name: 'Aarav', company_name: 'Genemax', agreement_title: 'NDA', signing_url: 'https://www.gsign.in/?t=1' },
      idempotencyKey: 'wa-invite-1',
    })) as any;
    assert.equal(dup.deduplicated, true);
  } finally {
    global.fetch = origFetch;
  }

  // 6. Webhook challenge verification & HMAC signature verification
  const challenge = await svc.verifyWebhookChallenge('subscribe', 'verify_tok_123', 'chal_999');
  assert.equal(challenge, 'chal_999');
  await assert.rejects(
    () => svc.verifyWebhookChallenge('subscribe', 'wrong_token', 'chal_999'),
    ForbiddenException,
  );

  const rawPayload = JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: '1029384756' },
              statuses: [
                { id: 'wamid.HBgMOTE5ODc2NTQzMjEw', status: 'delivered', timestamp: '1700000000' },
              ],
            },
          },
        ],
      },
    ],
  });
  const secret = 'meta_app_secret_test';
  const validSig = `sha256=${crypto.createHmac('sha256', secret).update(rawPayload).digest('hex')}`;
  assert.equal(svc.verifyWebhookSignature(rawPayload, validSig, secret), true);
  assert.throws(() => svc.verifyWebhookSignature(rawPayload, 'sha256=bad', secret), UnauthorizedException);

  // 7. Webhook status update & duplicate event idempotency
  const hookRes1 = await svc.processWebhookPayload(JSON.parse(rawPayload));
  assert.equal(hookRes1.updated, 1);
  assert.equal(messages.find((m) => m.meta_message_id === 'wamid.HBgMOTE5ODc2NTQzMjEw')?.status, 'delivered');

  const hookRes2 = await svc.processWebhookPayload(JSON.parse(rawPayload));
  assert.equal(hookRes2.duplicates_ignored, 1);

  // 8. Inbound WhatsApp message webhook & deduplication
  const inboundPayload = {
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: '1029384756' },
              messages: [
                {
                  id: 'wamid.INBOUND_001',
                  from: '919876543210',
                  timestamp: '1700000100',
                  type: 'text',
                  text: { body: 'Please resend the link' },
                },
              ],
            },
          },
        ],
      },
    ],
  };
  const inboundRes1 = await svc.processWebhookPayload(inboundPayload);
  assert.equal(inboundRes1.inbound_received, 1);
  assert.equal(auditLogs.length, 1);
  assert.equal(auditLogs[0].action, 'WHATSAPP_INBOUND_MESSAGE');
  assert.equal(auditLogs[0].target_id, 'wamid.INBOUND_001');

  const inboundRes2 = await svc.processWebhookPayload(inboundPayload);
  assert.equal(inboundRes2.duplicates_ignored, 1);
  assert.equal(inboundRes2.inbound_received, 0);

  // 9. Controller RBAC metadata verification for WhatsApp routes
  const sendPerms = Reflect.getMetadata(PERMISSIONS_KEY, AiController.prototype.sendWhatsAppAgreementMessage);
  const configUpdatePerms = Reflect.getMetadata(PERMISSIONS_KEY, AiController.prototype.updateWhatsAppConfig);
  const configReadPerms = Reflect.getMetadata(PERMISSIONS_KEY, AiController.prototype.getWhatsAppConfig);
  assert.deepEqual(sendPerms, ['agreement:update']);
  assert.deepEqual(configUpdatePerms, ['tenant:manage']);
  assert.deepEqual(configReadPerms, ['agreement:read']);

  if (typeof describe !== 'function') {
    console.log('ALL WHATSAPP BUSINESS TESTS PASSED');
  }
}

if (typeof describe === 'function') {
  describe('WhatsAppService', () => {
    it('passes all WhatsApp Business Cloud API, template, and webhook tests', async () => {
      await runTests();
    });
  });
} else {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
