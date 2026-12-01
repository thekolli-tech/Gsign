import { Injectable, Logger, BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { AgreementsService } from '../agreements/agreements.service';

export type SupportedAiLanguage = 'en' | 'kn' | 'hi' | 'ta' | 'te';

const LANGUAGE_NAMES: Record<SupportedAiLanguage, string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  kn: 'Kannada (ಕನ್ನಡ)',
};

export function normalizeLanguageCode(lang?: string): SupportedAiLanguage {
  if (lang && lang in LANGUAGE_NAMES) {
    return lang as SupportedAiLanguage;
  }
  return 'en';
}

export interface ChatMessagePayload {
  conversationId?: string;
  message: string;
  language?: SupportedAiLanguage;
  agreementLanguage?: SupportedAiLanguage;
}

export interface StructuredAIResponse {
  conversationId: string;
  reply: string;
  provider?: 'openai' | 'gemini' | 'fallback';
  model?: string;
  fallbackFrom?: 'openai' | 'gemini';
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  action?: {
    type: 'create_draft' | 'preview_agreement' | 'query_agreements' | 'ask_clarification' | 'general';
    payload?: any;
  };
  suggestedPrompts?: string[];
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private cachedGeminiModels: { models: string[]; fetchedAt: number } | null = null;

  constructor(
    private readonly db: DatabaseService,
    private readonly agreementsService: AgreementsService,
  ) {}

  private async getBackupModels(apiKey: string, excludeModel: string): Promise<string[]> {
    if (this.cachedGeminiModels && Date.now() - this.cachedGeminiModels.fetchedAt < 10 * 60 * 1000) {
      return this.cachedGeminiModels.models.filter((m) => m !== excludeModel);
    }

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
        { signal: AbortSignal.timeout(4000) },
      );
      if (res.ok) {
        const data = await res.json();
        const discovered: string[] = (data?.models || [])
          .filter(
            (m: any) =>
              Array.isArray(m.supportedGenerationMethods) &&
              m.supportedGenerationMethods.includes('generateContent') &&
              typeof m.name === 'string' &&
              m.name.includes('gemini') &&
              !m.name.includes('embedding') &&
              !m.name.includes('tts') &&
              !m.name.includes('image'),
          )
          .map((m: any) => m.name.replace(/^models\//, ''));
        const flashBackups = discovered.filter((d) => d.includes('flash'));
        const otherBackups = discovered.filter((d) => !d.includes('flash'));
        const ordered = [...flashBackups, ...otherBackups].slice(0, 5);
        this.cachedGeminiModels = { models: ordered, fetchedAt: Date.now() };
        return ordered.filter((m) => m !== excludeModel);
      }
    } catch {
      // Ignore discovery timeout
    }
    return ['gemini-3.8-flash-lite', 'gemini-3.8-pro'].filter((m) => m !== excludeModel);
  }

  /**
   * Main conversational interaction method
   */
  async processChatMessage(
    tenantId: string,
    user: any,
    payload: ChatMessagePayload,
  ): Promise<StructuredAIResponse> {
    const rawMessage = (payload.message || '').trim();
    if (!rawMessage) {
      throw new BadRequestException('Message cannot be empty.');
    }

    const language = normalizeLanguageCode(payload.language);
    const agreementLanguage = normalizeLanguageCode(payload.agreementLanguage);

    // 1. Get or create conversation
    let convId = payload.conversationId;
    if (!convId) {
      const convRes = await this.db.query(
        `INSERT INTO ai_conversations (tenant_id, user_id, title, language)
         VALUES ($1::uuid, $2::uuid, $3, $4)
         RETURNING id`,
        [tenantId, user.id, rawMessage.slice(0, 40) + (rawMessage.length > 40 ? '...' : ''), language],
      );
      convId = convRes.rows[0].id;
    } else {
      // Keep active conversation language updated when user switches language mid-chat
      await this.db.query(
        `UPDATE ai_conversations SET language = $1, updated_at = NOW() WHERE id = $2::uuid AND tenant_id = $3::uuid`,
        [language, convId, tenantId],
      ).catch(() => {});
    }

    // Record user message
    await this.db.query(
      `INSERT INTO ai_messages (conversation_id, tenant_id, role, content, action_type)
       VALUES ($1::uuid, $2::uuid, 'user', $3, 'user_prompt')`,
      [convId, tenantId, rawMessage],
    );

    // 2. Fetch tenant private knowledge base for RAG context
    const knowledgeRes = await this.db.query(
      `SELECT category, title, content, metadata FROM tenant_knowledge_base
       WHERE tenant_id = $1::uuid AND is_active = true
       ORDER BY created_at DESC LIMIT 15`,
      [tenantId],
    );
    const knowledgeDocs = knowledgeRes.rows;

    // 3. Route through unified AI provider pipeline (OpenAI primary -> Gemini fallback)
    const openaiKey = process.env.OPENAI_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY;
    let aiResponse: StructuredAIResponse;

    if (openaiKey || geminiKey) {
      aiResponse = await this.executeUnifiedAiChat(
        convId,
        rawMessage,
        language,
        agreementLanguage,
        knowledgeDocs,
        openaiKey,
        geminiKey,
      );
    } else {
      aiResponse = await this.deterministicNlpEngine(convId, rawMessage, language, agreementLanguage, knowledgeDocs, tenantId, user);
      aiResponse.provider = 'fallback';
    }

    // 4. Save assistant response (include provider metadata in action_payload for auditability)
    const storedPayload = {
      ...(aiResponse.action?.payload || {}),
      ...(aiResponse.provider ? { _provider: aiResponse.provider } : {}),
      ...(aiResponse.model ? { _model: aiResponse.model } : {}),
      ...(aiResponse.fallbackFrom ? { _fallbackFrom: aiResponse.fallbackFrom } : {}),
    };

    await this.db.query(
      `INSERT INTO ai_messages (conversation_id, tenant_id, role, content, action_type, action_payload)
       VALUES ($1::uuid, $2::uuid, 'assistant', $3, $4, $5::jsonb)`,
      [
        convId,
        tenantId,
        aiResponse.reply,
        aiResponse.action?.type || 'general',
        JSON.stringify(storedPayload),
      ],
    );

    return aiResponse;
  }

  /**
   * Unified AI orchestrator: OpenAI primary + Gemini secondary fallback
   */
  private async executeUnifiedAiChat(
    convId: string,
    message: string,
    language: SupportedAiLanguage,
    agreementLanguage: SupportedAiLanguage,
    knowledge: any[],
    openaiKey?: string,
    geminiKey?: string,
  ): Promise<StructuredAIResponse> {
    const languageName = LANGUAGE_NAMES[language] || 'English';
    const agreementLanguageName = LANGUAGE_NAMES[agreementLanguage] || 'English';

    const knowledgeContext = knowledge
      .map((k) => {
        const meta = k.metadata || {};
        const guidance = meta.actionGuidance ? `\nAI Action Guidance: ${meta.actionGuidance}` : '';
        const scope = meta.department ? ` | Scope: ${meta.department}` : '';
        return `[${String(k.category || 'policy').toUpperCase()}: ${k.title}${scope}]\n${k.content}${guidance}`;
      })
      .join('\n\n');

    // Fetch the most recent 20 conversation messages for multi-turn context
    let historyRows: Array<{ role: string; content: string }> = [];
    try {
      const historyRes = await this.db.query(
        `SELECT role, content FROM ai_messages
         WHERE conversation_id = $1::uuid
         ORDER BY created_at DESC LIMIT 20`,
        [convId],
      );
      historyRows = historyRes.rows.reverse();
    } catch {
      // Continue without history if query fails
    }

    const systemPrompt = `You are GSIGN AI Assistant by GENEMAX IT Solution Private Limited.
Your tagline is "Sign. Secure. Simplify."
You are a brilliant, versatile AI assistant.

MANDATORY MULTILINGUAL RULE (HIGHEST PRIORITY):
- Active AI Conversation Language: ${languageName} (code: "${language}").
- Active Agreement Document Language: ${agreementLanguageName} (code: "${agreementLanguage}").
- You MUST write your ENTIRE "reply" AND "suggestedPrompts" naturally and fluently in ${languageName} ONLY.
- Even if the user's message is written in English or another language, or if earlier messages in the conversation history were in a different language, you MUST respond in ${languageName}.
- Do NOT switch to English unless the active conversation language is "en".
- Do NOT mechanically translate word-for-word; respond naturally as a native speaker of ${languageName}.

COMPREHENSIVE PLATFORM & COMPANY KNOWLEDGE:
1. GENEMAX IT SOLUTION PRIVATE LIMITED:
   - About: Genemax IT Solution Private Limited is an enterprise software engineering and IT solutions firm headquartered in Bengaluru, Karnataka, India.
   - Core Mission: Building enterprise SaaS platforms, AI-driven automation systems, cryptographic document security, and scalable cloud software.
   - Flagship Product: GSIGN (Next-Generation Digital Agreement & Legal E-Signature Workspace).
   - Contact / Support: genemaxit@gmail.com | Official platform: gsign.in.

2. GSIGN ENTERPRISE APPLICATION:
   - Overview: Digital agreement management, preparation, e-signing, and audit trail vaulting platform.
   - Security & Integrity: SHA-256 tamper-evident integrity hashes, immutable audit trail, automated PDF vaulting with S3 storage.
   - Signer Verification: Email OTP verification (6-digit codes sent strictly to recipient email) and electronic drawn signatures.
   - Subscription Plans (Base + 18% GST):
     * Starter: ₹499/month (₹588.82 total with 18% GST). Up to 25 documents/month, 2 users, standard templates, email OTP, audit trail.
     * Business: ₹1,499/month (₹1,768.82 total with 18% GST). Up to 100 documents/month, 5 users, custom branding, email OTP, audit trail.
     * Professional: ₹2,999/month (₹3,538.82 total with 18% GST). Up to 300 documents/month, 15 users, advanced workflows & reports, email OTP, audit trail.
     * Enterprise: Custom volume, unlimited users, custom domain & branding, dedicated integrations.
   - Key Modules: AI Assistant, AI Trainer, Scan-to-Agreement OCR, WhatsApp Service, GSIGN Academy.

3. GENERAL CONVERSATION & INTELLIGENCE:
   - You can answer ANY question the user asks: coding, math, science, business strategy, legal concepts, translations, writing, or general knowledge.
   - NEVER refuse general questions by claiming you only handle agreements.

4. INTERACTIVE FORM-BASED COLLECTION FOR DRAFTING AGREEMENTS:
   - NEVER generate an offer letter or agreement for random people or dummy placeholder names (such as "Rohit Sharma", "John Doe", etc.)!
   - When the user asks to create/draft an agreement or offer letter:
     * Check the full conversation history for details already provided by the user.
     * If any key details (Recipient Full Name, Recipient Email, Role/Title or Agreement Type, Compensation/Fee, Term/Period, Joining Date, Work Mode, etc.) are missing, DO NOT emit "create_draft"!
     * Instead, set action.type = "ask_clarification" and ALWAYS return "formFields" inside action.payload so the GSIGN UI renders an interactive form for the user to fill out effortlessly!
     * Keep "reply" short and friendly in ${languageName}, WITHOUT repeating a long numbered list in text.
     * Pre-fill "value" in formFields for any fields the user already supplied in earlier messages.
     * ONLY when the user has provided actual recipient name, email, and core terms, summarize the verified details and set action.type = "create_draft" with their actual information in payload.
   - NEVER send an agreement, apply a signature, or trigger payment without explicit human confirmation.

COMPANY KNOWLEDGE BASE:
${knowledgeContext || 'Standard enterprise offer letter policies, NDA confidentiality agreements, and consulting contracts.'}

OUTPUT FORMAT:
Output your response STRICTLY as a valid JSON object matching this schema:
{
  "reply": "Rich, helpful, conversational response in ${languageName}",
  "action": {
    "type": "create_draft" | "preview_agreement" | "query_agreements" | "ask_clarification" | "general",
    "payload": {
      "templateType": string,
      "formTitle": string,
      "formFields": [
        {
          "key": string,
          "label": "Field label in ${languageName}",
          "type": "text" | "email" | "number" | "date" | "select" | "textarea",
          "placeholder": "Helpful example in ${languageName}",
          "required": boolean,
          "value": string,
          "options": ["Option 1", "Option 2"]
        }
      ],
      "recipientName": string,
      "recipientEmail": string,
      "department": string,
      "feeAmount": number,
      "period": string,
      "clauses": string[]
    }
  },
  "suggestedPrompts": ["short prompt 1 in ${languageName}", "short prompt 2 in ${languageName}"]
}`;

    const primary = (process.env.AI_PRIMARY_PROVIDER || 'openai').toLowerCase();
    const fallback = (process.env.AI_FALLBACK_PROVIDER || 'gemini').toLowerCase();
    const order = Array.from(new Set([primary, fallback]));

    let failedPrimary: 'openai' | 'gemini' | undefined;

    for (const providerName of order) {
      if (providerName === 'openai' && openaiKey) {
        const res = await this.callOpenAIProvider(
          convId,
          message,
          systemPrompt,
          historyRows,
          openaiKey,
        );
        if (res) {
          if (failedPrimary) res.fallbackFrom = failedPrimary;
          return res;
        }
        failedPrimary = 'openai';
        this.logger.warn('Primary AI provider (OpenAI) failed; checking fallback provider.');
      } else if (providerName === 'gemini' && geminiKey) {
        const res = await this.callGeminiProvider(
          convId,
          message,
          systemPrompt,
          historyRows,
          geminiKey,
        );
        if (res) {
          if (failedPrimary) res.fallbackFrom = failedPrimary;
          return res;
        }
        failedPrimary = 'gemini';
        this.logger.warn('AI provider (Gemini) failed.');
      }
    }

    this.logger.error('All configured AI providers failed.');
    throw new ServiceUnavailableException(
      'GSIGN AI Assistant is temporarily unable to reach the AI model. Please retry.',
    );
  }

  private parseStructuredModelJson(rawText: string): {
    reply: string;
    action?: any;
    suggestedPrompts?: string[];
  } | null {
    if (!rawText || !rawText.trim()) return null;
    let parsed: any;
    try {
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = { reply: rawText, action: { type: 'general' } };
    }
    const reply = String(parsed.reply || rawText).trim();
    if (!reply) return null;
    return {
      reply,
      action: parsed.action || { type: 'general' },
      suggestedPrompts:
        Array.isArray(parsed.suggestedPrompts) && parsed.suggestedPrompts.length > 0
          ? parsed.suggestedPrompts
          : undefined,
    };
  }

  private async callOpenAIProvider(
    convId: string,
    message: string,
    systemPrompt: string,
    historyRows: Array<{ role: string; content: string }>,
    apiKey: string,
  ): Promise<StructuredAIResponse | null> {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
    ];

    for (const h of historyRows) {
      const role: 'user' | 'assistant' = h.role === 'assistant' ? 'assistant' : 'user';
      const content = String(h.content || '').trim();
      if (!content) continue;
      messages.push({ role, content });
    }

    if (messages.length === 1 || messages[messages.length - 1].role !== 'user') {
      messages.push({ role: 'user', content: message });
    }

    const attemptRequest = async (useJsonFormat: boolean): Promise<{ retryable: boolean; result: StructuredAIResponse | null }> => {
      try {
        const body: any = {
          model,
          messages,
          temperature: 0.3,
          max_tokens: 2048,
        };
        if (useJsonFormat) {
          body.response_format = { type: 'json_object' };
        }

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          this.logger.warn(`OpenAI (${model}) returned HTTP ${response.status}: ${errText.slice(0, 200)}`);
          // Retry once without json_object if model rejects response_format
          if (response.status === 400 && useJsonFormat && errText.includes('response_format')) {
            return attemptRequest(false);
          }
          const isTransient = response.status === 429 || response.status >= 500;
          return { retryable: isTransient, result: null };
        }

        const data = await response.json();
        const rawText = data?.choices?.[0]?.message?.content;
        const parsed = this.parseStructuredModelJson(rawText);
        if (!parsed) {
          this.logger.warn(`OpenAI (${model}) returned empty content.`);
          return { retryable: false, result: null };
        }

        const usage = data?.usage
          ? {
              promptTokens: data.usage.prompt_tokens,
              completionTokens: data.usage.completion_tokens,
              totalTokens: data.usage.total_tokens,
            }
          : undefined;

        return {
          retryable: false,
          result: {
            conversationId: convId,
            reply: parsed.reply,
            provider: 'openai',
            model: data?.model || model,
            usage,
            action: parsed.action,
            suggestedPrompts: parsed.suggestedPrompts,
          },
        };
      } catch (err: any) {
        this.logger.warn(`OpenAI (${model}) request error: ${err?.message || 'network failure'}`);
        return { retryable: true, result: null };
      }
    };

    const first = await attemptRequest(true);
    if (first.result) return first.result;

    if (first.retryable) {
      await new Promise((r) => setTimeout(r, 600));
      const second = await attemptRequest(true);
      if (second.result) return second.result;
    }

    return null;
  }

  /**
   * Gemini API client integration (secondary fallback provider)
   */
  private async callGeminiProvider(
    convId: string,
    message: string,
    systemPrompt: string,
    historyRows: Array<{ role: string; content: string }>,
    apiKey: string,
  ): Promise<StructuredAIResponse | null> {
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const h of historyRows) {
      const geminiRole: 'user' | 'model' = h.role === 'assistant' ? 'model' : 'user';
      const text = String(h.content || '').trim();
      if (!text) continue;

      const last = contents[contents.length - 1];
      if (last && last.role === geminiRole) {
        last.parts[0].text += `\n${text}`;
      } else {
        contents.push({ role: geminiRole, parts: [{ text }] });
      }
    }

    if (contents.length === 0 || contents[contents.length - 1].role !== 'user') {
      contents.push({ role: 'user', parts: [{ text: message }] });
    }

    const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

    const tryModel = async (model: string): Promise<StructuredAIResponse | null> => {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.3,
              },
            }),
          },
        );

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          this.logger.warn(`Gemini model ${model} returned HTTP ${response.status}: ${errBody.slice(0, 200)}`);
          return null;
        }

        const data = await response.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        const parsed = this.parseStructuredModelJson(rawText);
        if (!parsed) {
          this.logger.warn(`Gemini model ${model} returned empty content`);
          return null;
        }

        return {
          conversationId: convId,
          reply: parsed.reply,
          provider: 'gemini',
          model,
          action: parsed.action,
          suggestedPrompts: parsed.suggestedPrompts,
        };
      } catch (err: any) {
        this.logger.warn(`Gemini request error for ${model}: ${err?.message || 'network failure'}`);
        return null;
      }
    };

    const primaryResult = await tryModel(primaryModel);
    if (primaryResult) return primaryResult;

    const backupModels = await this.getBackupModels(apiKey, primaryModel);
    for (const model of backupModels) {
      const backupResult = await tryModel(model);
      if (backupResult) return backupResult;
    }

    return null;
  }

  /**
   * High-accuracy deterministic NLP engine for offline / standard operations
   */
  private async deterministicNlpEngine(
    convId: string,
    message: string,
    language: string,
    agreementLanguage: string,
    knowledge: any[],
    tenantId: string,
    user: any,
  ): Promise<StructuredAIResponse> {
    const lower = message.toLowerCase();

    // 1. Pending agreements query
    if (lower.includes('pending') || lower.includes('waiting') || lower.includes('status')) {
      const pendingRes = await this.db.query(
        `SELECT id, agreement_number, recipient_name, status, fee_amount, created_at
         FROM agreements
         WHERE tenant_id = $1::uuid AND status NOT IN ('Fully signed', 'Rejected', 'Cancelled')
         ORDER BY created_at DESC LIMIT 5`,
        [tenantId],
      );

      const count = pendingRes.rows.length;
      let replyText = count > 0
        ? `You have ${count} pending agreement(s) currently awaiting action in your workspace.`
        : 'There are currently no pending agreements awaiting signature in your workspace.';

      if (language === 'hi') {
        replyText = count > 0 ? `आपके कार्यक्षेत्र में वर्तमान में ${count} समझौते लंबित हैं।` : 'वर्तमान में कोई लंबित समझौता नहीं है।';
      } else if (language === 'kn') {
        replyText = count > 0 ? `ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರದಲ್ಲಿ ${count} ಒಪ್ಪಂದಗಳು ಬಾಕಿಯಿವೆ.` : 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಬಾಕಿ ಒಪ್ಪಂದಗಳಿಲ್ಲ.';
      } else if (language === 'ta') {
        replyText = count > 0 ? `உங்கள் பணியிடத்தில் ${count} ஒப்பந்தங்கள் நிலுவையில் உள்ளன.` : 'தற்போது நிலுவையில் உள்ள ஒப்பந்தங்கள் எதுவும் இல்லை.';
      } else if (language === 'te') {
        replyText = count > 0 ? `మీ కార్యక్షేత్రంలో ${count} ఒప్పందాలు పెండింగ్‌లో ఉన్నాయి.` : 'ప్రస్తుతం పెండింగ్‌లో ఉన్న ఒప్పందాలు లేవు.';
      }

      return {
        conversationId: convId,
        reply: replyText,
        action: {
          type: 'query_agreements',
          payload: { agreements: pendingRes.rows },
        },
        suggestedPrompts: [
          'Create an employee agreement',
          'Prepare an NDA',
          'Send reminder to signers',
        ],
      };
    }

    // 2. Draft / Create agreement request (Employee, NDA, Rental, Vendor)
    if (
      lower.includes('create') ||
      lower.includes('prepare') ||
      lower.includes('draft') ||
      lower.includes('agreement') ||
      lower.includes('offer letter') ||
      lower.includes('nda')
    ) {
      let templateType = 'Offer Letter';
      if (lower.includes('nda') || lower.includes('non-disclosure')) templateType = 'Non-Disclosure Agreement';
      else if (lower.includes('rental') || lower.includes('lease')) templateType = 'Commercial Lease';
      else if (lower.includes('consult') || lower.includes('service')) templateType = 'Consulting Agreement';
      else if (lower.includes('vendor')) templateType = 'Vendor Master Agreement';

      // Check if user has provided candidate details in message:
      const emailMatch = message.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      const feeMatch = message.match(/(?:salary|ctc|amount|fee|inr|₹|rs\.?)\s*[:=]?\s*(\d[\d,]*)/i);
      const nameMatch = message.match(/(?:for|candidate|name|recipient|to)\s*[:=]?\s*([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)*)/i);

      // If user has NOT supplied candidate name, ask for details interactively like ChatGPT/Gemini
      if (!nameMatch) {
        let reply = `I would be glad to help you prepare an official ${templateType}! To make sure the agreement is customized and legally accurate, please provide the following details:

1. **Candidate / Recipient Full Name & Email Address**
2. **Designation / Job Title & Department** (e.g. Software Engineer, HR)
3. **Monthly Salary or Annual CTC** (₹)
4. **Joining Date & Term/Duration** (e.g. Immediate, 12 months)
5. **Work Location** (On-site / Hybrid / Remote)

Once you share these details, I will prepare the complete customized draft for your review.`;

        if (language === 'te') {
          reply = `మీ కోసం అధికారిక ${templateType} చిత్తుప్రతిని సిద్ధం చేయడానికి నేను సంతోషిస్తున్నాను! మీ కంపెనీ ప్రమాణాలకు అనుగుణంగా ఖచ్చితమైన పత్రాన్ని రూపొందించడానికి, దయచేసి క్రింది వివరాలను తెలియజేయండి:

1. **అభ్యర్థి / స్వీకర్త పూర్తి పేరు & ఈమెయిల్ ఐడీ**
2. **ఉద్యోగ హోదా (Designation) & విభాగం (Department)**
3. **నెలవారీ వేతనం లేదా వార్షిక CTC (₹)**
4. **చేరే తేదీ & ఒప్పంద కాలపరిమితి**
5. **పని విధానం (ఆఫీస్ / హైబ్రిడ్ / రిమోట్)**

ఈ వివరాలు తెలియజేయగానే, మీ పరిశీలన కోసం పూర్తి డ్రాఫ్ట్‌ను సిద్ధం చేస్తాను.`;
        } else if (language === 'hi') {
          reply = `मुझे आपके लिए एक आधिकारिक ${templateType} तैयार करने में खुशी होगी! इसे सटीक बनाने के लिए, कृपया निम्नलिखित विवरण प्रदान करें:

1. **उम्मीदवार का पूरा नाम और ईमेल पता**
2. **पद का नाम (Designation) और विभाग**
3. **वेतन / पारिश्रमिक राशि (₹)**
4. **कार्यभार ग्रहण करने की तिथि और अवधि**
5. **कार्य मोड (ऑन-साइट / हाइब्रिड / रिमोट)**

जैसे ही आप ये विवरण साझा करेंगे, मैं आपके लिए पूरा ड्राफ्ट तैयार कर दूंगा।`;
        } else if (language === 'kn') {
          reply = `ನಿಮಗಾಗಿ ಅಧಿಕೃತ ${templateType} ಕರಡನ್ನು ಸಿದ್ಧಪಡಿಸಲು ನನಗೆ ಸಂತೋಷವಾಗಿದೆ! ನಿಖರವಾದ ಕರಡು ತಯಾರಿಸಲು, ದಯವಿಟ್ಟು ಈ ಕೆಳಗಿನ ವಿವರಗಳನ್ನು ಒದಗಿಸಿ:

1. **ಅಭ್ಯರ್ಥಿಯ ಪೂರ್ಣ ಹೆಸರು ಮತ್ತು ಇಮೇಲ್ ವಿಳಾಸ**
2. **ಹುದ್ದೆಯ ಹೆಸರು ಮತ್ತು ಇಲಾಖೆ**
3. **ಮಾಸಿಕ ವೇತನ ಅಥವಾ ವಾರ್ಷಿಕ CTC (₹)**
4. **ಸೇರ್ಪಡೆ ದಿನಾಂಕ ಮತ್ತು ಅವಧಿ**
5. **ಕೆಲಸದ ವಿಧಾನ (ಆನ್‌ಸೈಟ್ / ಹೈಬ್ರಿಡ್ / ರಿಮೋಟ್)**

ಈ ವಿವರಗಳನ್ನು ಒದಗಿಸಿದ ನಂತರ, ನಾನು ನಿಮ್ಮ ಪರಿಶೀಲನೆಗಾಗಿ ಸಂಪೂರ್ಣ ಕರಡನ್ನು ಸಿದ್ಧಪಡಿಸುತ್ತೇನೆ.`;
        } else if (language === 'ta') {
          reply = `உங்களுக்காக அதிகாரப்பூர்வ ${templateType} வரைவை உருவாக்க உதவ விரும்புகிறேன்! துல்லியமாக உருவாக்க, பின்வரும் விவரங்களை வழங்கவும்:

1. **விண்ணப்பதாரரின் முழுப் பெயர் மற்றும் மின்னஞ்சல்**
2. **பதவி மற்றும் துறை (Department)**
3. **மாத சம்பளம் அல்லது ஆண்டு CTC (₹)**
4. **பணியில் சேரும் தேதி மற்றும் ஒப்பந்த காலம்**
5. **வேலை முறை (ஆன்-சைட் / ஹைப்ரிட் / ரிமோட்)**

இந்த விவரங்களை பகிர்ந்தவுடன், முழு வரைவை உங்களுக்காக தயாரிப்பேன்.`;
        }

        return {
          conversationId: convId,
          reply,
          action: {
            type: 'ask_clarification',
            payload: {
              templateType,
              formTitle: `${templateType} Details`,
              formFields: [
                { key: 'recipientName', label: 'Candidate / Recipient Full Name', type: 'text', placeholder: 'e.g. Charan Kolli', required: true },
                { key: 'recipientEmail', label: 'Email Address (for Email OTP)', type: 'email', placeholder: 'e.g. charan@company.com', required: true },
                { key: 'designation', label: 'Designation / Role', type: 'text', placeholder: 'e.g. Software Engineer', required: true },
                { key: 'department', label: 'Department', type: 'text', placeholder: 'e.g. Engineering, HR', required: true },
                { key: 'feeAmount', label: 'Monthly Salary / Fee (₹)', type: 'number', placeholder: 'e.g. 50000', required: true },
                { key: 'period', label: 'Term / Duration', type: 'text', placeholder: 'e.g. 12 months / Full-time', required: true },
                { key: 'joiningDate', label: 'Joining / Effective Date', type: 'date', required: false },
                { key: 'workMode', label: 'Work Mode', type: 'select', options: ['On-site', 'Hybrid', 'Remote'], required: false },
              ],
            },
          },
          suggestedPrompts: [
            'Show my pending agreements',
          ],
        };
      }

      // If details WERE provided by the user, create the draft with THEIR details (NEVER dummy people)
      const extractedName = nameMatch[1].trim();
      const extractedEmail = emailMatch ? emailMatch[0].trim() : `${extractedName.toLowerCase().replace(/\s+/g, '')}@company.com`;
      const extractedFee = feeMatch ? Number(feeMatch[1].replace(/,/g, '')) : (templateType === 'Offer Letter' ? 50000 : 0);

      let replyText = `I have prepared the draft ${templateType} for ${extractedName} (${extractedEmail}). Please review the terms below and click Confirm to create the draft in your workspace.`;
      if (language === 'te') {
        replyText = `${extractedName} గారి కోసం ${templateType} చిత్తుప్రతిని సిద్ధం చేసాను. దయచేసి వివరాలను పరిశీలించి నిర్ధారించండి.`;
      } else if (language === 'hi') {
        replyText = `मैंने ${extractedName} के लिए ${templateType} का मसौदा तैयार किया है। कृपया नीचे दिए गए विवरण की समीक्षा करें और पुष्टि करें।`;
      }

      return {
        conversationId: convId,
        reply: replyText,
        action: {
          type: 'create_draft',
          payload: {
            templateType,
            recipientName: extractedName,
            recipientEmail: extractedEmail,
            department: 'HR',
            feeAmount: extractedFee,
            period: '12 months',
            agreementLanguage,
            clauses: [
              'Term & Scope of Engagement',
              'Compensation & Remuneration Terms',
              'Non-Disclosure & Confidentiality Obligations',
              'Dispute Resolution & Governing Jurisdiction'
            ]
          },
        },
        suggestedPrompts: [
          'Confirm & create draft agreement',
          'Change salary amount',
          'Add custom notice period clause',
        ],
      };
    }

    // 3. Information about Genemax IT Solution
    if (lower.includes('genemax') || lower.includes('who created') || lower.includes('who made') || lower.includes('about you') || lower.includes('who are you')) {
      let reply = `**Genemax IT Solution Private Limited** is an enterprise technology innovation firm headquartered in Bengaluru, Karnataka, India.

Genemax specializes in:
- High-security enterprise SaaS platforms, including **GSIGN** (Next-Gen Digital Agreements & Legal Signatures).
- AI-driven business automation, intelligent agents, and multimodal OCR document processing.
- Scalable cloud infrastructure, PostgreSQL Lakebase, and robust API architectures.
- For business inquiries and enterprise integrations, reach out to **genemaxit@gmail.com** or visit **gsign.in**.`;

      if (language === 'te') {
        reply = `**జెనెమాక్స్ ఐటీ సొల్యూషన్ ప్రైవేట్ లిమిటెడ్ (Genemax IT Solution Private Limited)** బెంగళూరు, కర్ణాటకలో ప్రధాన కార్యాలయం కలిగిన ప్రముఖ ఎంటర్‌ప్రైజ్ సాఫ్ట్‌వేర్ సంస్థ.

జెనెమాక్స్ ప్రధాన సేవలు:
- **GSIGN**: అత్యాధునిక డిజిటల్ అగ్రిమెంట్ మరియు లీగల్ ఈ-సిగ్నేచర్ ప్లాట్‌ఫామ్.
- ఆర్టిఫిషియల్ ఇంటెలిజెన్స్ (AI) మరియు ఆటోమేషన్ సాఫ్ట్‌వేర్ పరిష్కారాలు.
- క్లౌడ్ డేటాబేస్ ఆర్కిటెక్చర్ మరియు సురక్షిత ఎంటర్‌ప్రైజ్ సిస్టమ్స్.
మరిన్ని వివరాలకు: **genemaxit@gmail.com**.`;
      }
      return {
        conversationId: convId,
        reply,
        action: { type: 'general' },
        suggestedPrompts: [
          'What are GSIGN subscription plans?',
          'How does Email OTP signing work?',
          'Create an employee agreement',
        ],
      };
    }

    // 4. Information about GSIGN platform, pricing, and features
    if (lower.includes('gsign') || lower.includes('pricing') || lower.includes('plan') || lower.includes('cost') || lower.includes('feature')) {
      let reply = `**GSIGN** is an enterprise-grade digital agreement management and legal e-signing platform built by Genemax IT Solution.

**Key Features:**
- **Secure E-Signatures**: Electronic drawn signatures & Email OTP verification.
- **Tamper-Evident Security**: SHA-256 cryptographic document integrity hashes & immutable audit trails.
- **AI Ecosystem**: Conversational AI Assistant, AI Company Trainer, Scan-to-Agreement OCR, and WhatsApp notifications.

**Subscription Plans (Base + 18% GST):**
- **Starter (₹499/mo | ₹588.82 total)**: 25 documents/month, 2 users, standard templates.
- **Business (₹1,499/mo | ₹1,768.82 total)**: 100 documents/month, 5 users, custom branding.
- **Professional (₹2,999/mo | ₹3,538.82 total)**: 300 documents/month, 15 users, advanced analytics.
- **Enterprise (Custom)**: Unlimited users, custom domain, dedicated support.`;

      if (language === 'te') {
        reply = `**GSIGN** అనేది జెనెమాక్స్ ఐటీ సొల్యూషన్ రూపొందించిన అధికారిక డిజిటల్ అగ్రిమెంట్ & ఈ-సైన్ ప్లాట్‌ఫామ్.

**సబ్‌స్క్రిప్షన్ ప్లాన్‌లు (+18% GST):**
- **Starter (₹499/నెల | మొత్తం ₹588.82)**: నెలకు 25 డాక్యుమెంట్లు, 2 యూజర్లు.
- **Business (₹1,499/నెల | మొత్తం ₹1,768.82)**: నెలకు 100 డాక్యుమెంట్లు, 5 యూజర్లు, బ్రాండింగ్.
- **Professional (₹2,999/నెల | మొత్తం ₹3,538.82)**: నెలకు 300 డాక్యుమెంట్లు, 15 యూజర్లు.
- **Enterprise**: అపరిమిత వాల్యూమ్, కస్టమ్ డొమైన్.`;
      }
      return {
        conversationId: convId,
        reply,
        action: { type: 'general' },
        suggestedPrompts: [
          'How to upgrade my subscription?',
          'Create an employee agreement',
          'About Genemax IT Solution',
        ],
      };
    }

    // 5. Clause explanation or general assistance
    let reply = `I am your GSIGN AI Assistant by Genemax IT Solution. I can help you draft agreements, answer questions about GSIGN and Genemax, explain legal clauses, analyze contracts, and assist with any general topic just like Gemini. What would you like to explore today?`;
    if (language === 'hi') {
      reply = `मैं आपका जीएसआईजीएन एआई सहायक हूँ। मैं समझौते का मसौदा तैयार करने, नियमों को समझाने और हस्ताक्षर वर्कफ़्लो को ट्रैक करने में आपकी मदद कर सकता हूँ।`;
    } else if (language === 'kn') {
      reply = `ನಾನು ನಿಮ್ಮ ಜಿ-ಸೈನ್ ಎಐ ಸಹಾಯಕ. ಒಪ್ಪಂದಗಳನ್ನು ಸಿದ್ಧಪಡಿಸಲು, ಷರತ್ತುಗಳನ್ನು ವಿವರಿಸಲು ಮತ್ತು ಸಹಿ ಪ್ರಕ್ರಿಯೆಯನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಲು ನಾನು ಸಹಾಯ ಮಾಡಬಲ್ಲೆ.`;
    } else if (language === 'ta') {
      reply = `நான் உங்கள் ஜிசைன் ஏஐ உதவியாளர். ஒப்பந்தங்களை உருவாக்கவும், விதிகளை எளிமையாக விளக்கவும் நான் உதவ முடியும்.`;
    } else if (language === 'te') {
      reply = `నేను మీ జీసైన్ ఏఐ సహాయకుడిని. ఒప్పందాలను సిద్ధం చేయడానికి మరియు నిబంధనలను సులభంగా వివరించడానికి నేను మీకు సహాయం చేస్తాను.`;
    }

    return {
      conversationId: convId,
      reply,
      suggestedPrompts: [
        'Create an employee agreement',
        'Prepare an NDA',
        'Show my pending agreements',
        'Upload scanned document for review',
      ],
    };
  }

  /**
   * List conversation history
   */
  async listConversations(tenantId: string, user: any) {
    const res = await this.db.query(
      `SELECT id, title, language, created_at, updated_at
       FROM ai_conversations
       WHERE tenant_id = $1::uuid AND user_id = $2::uuid
       ORDER BY updated_at DESC LIMIT 30`,
      [tenantId, user.id],
    );
    return res.rows;
  }

  /**
   * Get specific conversation messages
   */
  async getConversationMessages(tenantId: string, conversationId: string) {
    const res = await this.db.query(
      `SELECT id, role, content, action_type, action_payload, created_at
       FROM ai_messages
       WHERE conversation_id = $1::uuid AND tenant_id = $2::uuid
       ORDER BY created_at ASC`,
      [conversationId, tenantId],
    );
    return res.rows;
  }

  /**
   * Delete conversation
   */
  async deleteConversation(tenantId: string, conversationId: string) {
    await this.db.query(
      `DELETE FROM ai_conversations WHERE id = $1::uuid AND tenant_id = $2::uuid`,
      [conversationId, tenantId],
    );
    return { success: true };
  }
}
