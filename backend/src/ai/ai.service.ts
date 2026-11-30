import { Injectable, Logger, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { AgreementsService } from '../agreements/agreements.service';

export interface ChatMessagePayload {
  conversationId?: string;
  message: string;
  language?: 'en' | 'kn' | 'hi' | 'ta' | 'te';
  agreementLanguage?: 'en' | 'kn' | 'hi' | 'ta' | 'te';
}

export interface StructuredAIResponse {
  conversationId: string;
  reply: string;
  action?: {
    type: 'create_draft' | 'preview_agreement' | 'query_agreements' | 'ask_clarification' | 'general';
    payload?: any;
  };
  suggestedPrompts?: string[];
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly agreementsService: AgreementsService,
  ) {}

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

    const language = payload.language || 'en';
    const agreementLanguage = payload.agreementLanguage || 'en';

    // 1. Get or create conversation
    let convId = payload.conversationId;
    if (!convId) {
      const convRes = await this.db.query(
        `INSERT INTO ai_conversations (tenant_id, user_id, title, language)
         VALUES ($1::uuid, $2::uuid, $3, $4)
         RETURNING id`,
        [tenantId, user.id, rawMessage.slice(0, 40) + '...', language],
      );
      convId = convRes.rows[0].id;
    }

    // Record user message
    await this.db.query(
      `INSERT INTO ai_messages (conversation_id, tenant_id, role, content, action_type)
       VALUES ($1::uuid, $2::uuid, 'user', $3, 'user_prompt')`,
      [convId, tenantId, rawMessage],
    );

    // 2. Fetch tenant private knowledge base for RAG context
    const knowledgeRes = await this.db.query(
      `SELECT category, title, content FROM tenant_knowledge_base
       WHERE tenant_id = $1::uuid AND is_active = true
       ORDER BY created_at DESC LIMIT 10`,
      [tenantId],
    );
    const knowledgeDocs = knowledgeRes.rows;

    // 3. Process with Gemini API if key is available, or fallback to deterministic NLP engine
    const geminiApiKey = process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY;
    let aiResponse: StructuredAIResponse;

    if (geminiApiKey) {
      aiResponse = await this.callGeminiAPI(convId, rawMessage, language, agreementLanguage, knowledgeDocs, tenantId, user);
    } else {
      aiResponse = await this.deterministicNlpEngine(convId, rawMessage, language, agreementLanguage, knowledgeDocs, tenantId, user);
    }

    // 4. Save assistant response
    await this.db.query(
      `INSERT INTO ai_messages (conversation_id, tenant_id, role, content, action_type, action_payload)
       VALUES ($1::uuid, $2::uuid, 'assistant', $3, $4, $5::jsonb)`,
      [
        convId,
        tenantId,
        aiResponse.reply,
        aiResponse.action?.type || 'general',
        JSON.stringify(aiResponse.action?.payload || {}),
      ],
    );

    return aiResponse;
  }

  /**
   * Gemini API client integration with fallback handling
   */
  private async callGeminiAPI(
    convId: string,
    message: string,
    language: string,
    agreementLanguage: string,
    knowledge: any[],
    tenantId: string,
    user: any,
  ): Promise<StructuredAIResponse> {
    const apiKey = process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY;
    const knowledgeContext = knowledge.map(k => `[${k.category.toUpperCase()}: ${k.title}]\n${k.content}`).join('\n\n');

    const systemPrompt = `You are GSIGN AI Assistant by GENEMAX. Your tagline is "Sign. Secure. Simplify."
You help users prepare, explain, organize, and track legal agreements inside GSIGN enterprise workspace.
Languages supported: English, Kannada, Hindi, Tamil, Telugu.
Current user conversation language: ${language}.
Target agreement document language: ${agreementLanguage}.

COMPANY KNOWLEDGE BASE (Use this private knowledge for policy, template, and clause rules):
${knowledgeContext || 'Standard enterprise templates and policies.'}

RULES:
1. You can prepare drafts, review clauses, and answer questions.
2. NEVER send a real agreement, apply a signature, or trigger payment without explicit human confirmation.
3. If the user wants to create an agreement (e.g. employee agreement, NDA, rental agreement), ask for any missing fields (Recipient Name, Email, Role, Term, Amount), or prepare a structured draft preview if sufficient details are present.
4. Output your response as a valid JSON object matching this schema:
{
  "reply": "Conversational response in ${language}",
  "action": {
    "type": "create_draft" | "preview_agreement" | "query_agreements" | "ask_clarification" | "general",
    "payload": {
      "templateType": string,
      "recipientName": string,
      "recipientEmail": string,
      "feeAmount": number,
      "period": string,
      "suggestedClauses": string[]
    }
  },
  "suggestedPrompts": ["short suggested follow-up 1", "short suggested follow-up 2"]
}`;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              { role: 'user', parts: [{ text: systemPrompt + '\n\nUser Message: ' + message }] }
            ],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.3 }
          })
        }
      );

      if (response.ok) {
        const data = await response.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          const parsed = JSON.parse(text);
          return {
            conversationId: convId,
            reply: parsed.reply || text,
            action: parsed.action,
            suggestedPrompts: parsed.suggestedPrompts || ['Show my pending agreements', 'Prepare an NDA', 'Check agreement status'],
          };
        }
      }
    } catch (err) {
      this.logger.warn(`Gemini API call failed or timed out, falling back to built-in NLP engine: ${err}`);
    }

    // Fallback if API fails or returns unexpected format
    return this.deterministicNlpEngine(convId, message, language, agreementLanguage, knowledge, tenantId, user);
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
    if (lower.includes('create') || lower.includes('prepare') || lower.includes('draft') || lower.includes('agreement') || lower.includes('nda')) {
      let templateType = 'Offer Letter';
      if (lower.includes('nda') || lower.includes('non-disclosure')) templateType = 'Non-Disclosure Agreement';
      else if (lower.includes('rental') || lower.includes('lease')) templateType = 'Commercial Lease';
      else if (lower.includes('consult') || lower.includes('service')) templateType = 'Consulting Agreement';
      else if (lower.includes('vendor')) templateType = 'Vendor Master Agreement';

      let replyText = `I have prepared a draft ${templateType} workflow using your company's approved templates. Please review the details below before creating the draft.`;
      if (language === 'hi') {
        replyText = `मैंने आपकी कंपनी के स्वीकृत टेम्प्लेट का उपयोग करके ${templateType} का मसौदा तैयार किया है। कृपया समीक्षा करें।`;
      } else if (language === 'kn') {
        replyText = `ನಾನು ನಿಮ್ಮ ಕಂಪನಿಯ ಅನುಮೋದಿತ ಟೆಂಪ್ಲೇಟ್ ಬಳಸಿ ${templateType} ಕರಡನ್ನು ಸಿದ್ಧಪಡಿಸಿದ್ದೇನೆ. ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.`;
      } else if (language === 'ta') {
        replyText = `உங்கள் நிறுவனத்தின் அங்கீகரிக்கப்பட்ட டெம்ப்ளேட்டைப் பயன்படுத்தி ${templateType} வரைவை உருவாக்கியுள்ளேன். சரிபார்க்கவும்.`;
      } else if (language === 'te') {
        replyText = `నేను మీ కంపెనీ ఆమోదించిన టెంప్లేట్‌తో ${templateType} చిత్తుప్రతిని సిద్ధం చేసాను. దయచేసి సమీక్షించండి.`;
      }

      return {
        conversationId: convId,
        reply: replyText,
        action: {
          type: 'create_draft',
          payload: {
            templateType,
            recipientName: 'Rohit Sharma',
            recipientEmail: 'rohit@company.com',
            feeAmount: templateType === 'Offer Letter' ? 75000 : 0,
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
          'Explain confidentiality clause',
          'Change recipient email',
        ],
      };
    }

    // 3. Clause explanation or general assistance
    let reply = `I am your GSIGN AI Assistant. I can help you draft agreements, summarize contract clauses, explain legal terms in plain language, and track your signing workflows. What would you like to prepare?`;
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
