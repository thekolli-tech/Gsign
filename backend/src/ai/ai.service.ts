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

    // Fetch previous conversation messages for conversational multi-turn context
    let historyRows: any[] = [];
    try {
      const historyRes = await this.db.query(
        `SELECT role, content FROM ai_messages
         WHERE conversation_id = $1::uuid
         ORDER BY created_at ASC LIMIT 12`,
        [convId],
      );
      historyRows = historyRes.rows;
    } catch {
      // Continue without history if query fails
    }

    const systemPrompt = `You are GSIGN AI Legal & Agreement Assistant by GENEMAX. Your tagline is "Sign. Secure. Simplify."
You operate inside the GSIGN enterprise agreement workspace.
Languages supported: English, Kannada, Hindi, Tamil, Telugu.
Conversation language: ${language}.
Target agreement document language: ${agreementLanguage}.

COMPANY KNOWLEDGE BASE:
${knowledgeContext || 'Standard enterprise offer letter policies, NDA confidentiality agreements, and consulting contracts.'}

CRITICAL OPERATIONAL RULES:
1. INTERACTIVE CONVERSATION & INTERVIEW REQUIREMENT (LIKE CHATGPT & GEMINI):
   - NEVER generate an offer letter or agreement for random people, fictitious people, or dummy placeholder names (such as "Rohit Sharma", "John Doe", "Jane Doe", etc.)!
   - When the user asks to create, prepare, or draft an agreement or offer letter:
     * If the user HAS NOT provided the candidate/signatory's details, DO NOT generate a draft card!
     * Act like a real, intelligent AI consultant: ask targeted, professional clarifying questions to gather the necessary details:
       1) Candidate / Recipient's Full Name & Email Address
       2) Job Title / Designation & Department
       3) Monthly Salary or Annual CTC / Compensation Fee (₹)
       4) Joining Date and Duration / Period
       5) Work Mode (On-site / Hybrid / Remote) & Probation Period (if applicable)
     * Set action.type = "ask_clarification" or "general".
   - ONLY when the user provides the actual recipient name, email, designation, and compensation (either in this message or earlier in the conversation history), summarize the verified details and set action.type = "create_draft" with the user's actual information in the payload.
2. NEVER send a real agreement, apply a signature, or trigger payment without explicit human confirmation.
3. Keep your conversational tone warm, professional, helpful, and natural. Always respond in the requested language (${language}).
4. Output your response STRICTLY as a valid JSON object matching this schema:
{
  "reply": "Conversational response in ${language}",
  "action": {
    "type": "create_draft" | "preview_agreement" | "query_agreements" | "ask_clarification" | "general",
    "payload": {
      "templateType": string,
      "recipientName": string,
      "recipientEmail": string,
      "department": string,
      "feeAmount": number,
      "period": string,
      "clauses": string[]
    }
  },
  "suggestedPrompts": ["short suggested prompt 1", "short suggested prompt 2"]
}`;

    try {
      // Build conversation contents for Gemini
      const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];

      // Add system prompt to the initial message
      let isFirst = true;
      for (const h of historyRows) {
        const geminiRole = h.role === 'assistant' ? 'model' : 'user';
        const text = isFirst && geminiRole === 'user' ? `${systemPrompt}\n\nUser: ${h.content}` : h.content;
        contents.push({ role: geminiRole, parts: [{ text }] });
        isFirst = false;
      }

      // If history didn't include the current message yet, append it
      if (contents.length === 0 || contents[contents.length - 1].parts[0].text !== message) {
        const text = isFirst ? `${systemPrompt}\n\nUser: ${message}` : message;
        contents.push({ role: 'user', parts: [{ text }] });
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents,
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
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
            payload: { templateType },
          },
          suggestedPrompts: [
            'Candidate: Priya Sharma, priya@example.com, CTC: ₹6,00,000',
            'Candidate: Rahul Varma, rahul@example.com, Role: Developer',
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
