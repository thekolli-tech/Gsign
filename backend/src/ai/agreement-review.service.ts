import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export type ReviewSeverity = 'Informational' | 'Low' | 'Medium' | 'High' | 'Critical';

export interface AgreementReviewFinding {
  category: string;
  clause_or_page: string;
  explanation: string;
  why_attention: string;
  suggested_action: string;
  severity: ReviewSeverity;
}

export interface AgreementReviewInput {
  agreementId?: string;
  sourceTitle?: string;
  documentText?: string;
  jurisdiction?: string;
  documentContext?: string;
}

const LEGAL_DISCLAIMER =
  'AI-assisted review is provided for informational purposes only and does not constitute definitive legal advice. The original agreement has not been modified or approved; human review is required before applying any changes.';

@Injectable()
export class AgreementReviewService {
  private readonly logger = new Logger(AgreementReviewService.name);

  constructor(private readonly db: DatabaseService) {}

  private normalizeSeverity(val?: string): ReviewSeverity {
    const s = String(val || '').trim().toLowerCase();
    if (s === 'critical') return 'Critical';
    if (s === 'high') return 'High';
    if (s === 'medium') return 'Medium';
    if (s === 'low') return 'Low';
    return 'Informational';
  }

  private extractTextFromUpload(file?: { originalname?: string; mimetype?: string; buffer?: Buffer }): string {
    if (!file?.buffer) return '';
    const mime = (file.mimetype || '').toLowerCase();
    const name = (file.originalname || '').toLowerCase();
    if (mime.includes('text/plain') || name.endsWith('.txt')) {
      return file.buffer.toString('utf8');
    }
    if (mime.includes('pdf') || name.endsWith('.pdf')) {
      // Extract readable ASCII/UTF-8 text runs from PDF stream as baseline text extraction
      const raw = file.buffer.toString('latin1');
      const matches = raw.match(/\(([^()\\]{3,200})\)/g) || [];
      const extracted = matches
        .map((m) => m.slice(1, -1).replace(/\\n/g, ' '))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      return extracted || `[Uploaded PDF file: ${file.originalname || 'document.pdf'}, ${file.buffer.length} bytes]`;
    }
    return `[Uploaded document: ${file.originalname || 'document'}, ${file.buffer.length} bytes]`;
  }

  private runHeuristicAnalysis(
    title: string,
    text: string,
    jurisdiction?: string,
  ): {
    summary: string;
    overall_risk_level: ReviewSeverity;
    findings: AgreementReviewFinding[];
    obligations: Array<{ party: string; obligation: string; reference: string }>;
    key_dates: Array<{ label: string; date_or_rule: string; reference: string }>;
  } {
    const findings: AgreementReviewFinding[] = [];
    const obligations: Array<{ party: string; obligation: string; reference: string }> = [];
    const keyDates: Array<{ label: string; date_or_rule: string; reference: string }> = [];
    const lower = text.toLowerCase();

    if (/\[.*?\]|_{3,}|\btbd\b|\bplaceholder\b/i.test(text)) {
      findings.push({
        category: 'Missing or Incomplete Information',
        clause_or_page: 'Document Body',
        explanation: 'The agreement contains unfilled placeholders (such as brackets, underscores, or TBD).',
        why_attention: 'Unfilled placeholders can make key terms unenforceable or ambiguous after signing.',
        suggested_action: 'Replace all placeholders with exact legal names, dates, and commercial figures before sending.',
        severity: 'High',
      });
    }

    if (/auto[\s-]?renew|automatic renewal|evergreen/i.test(lower)) {
      findings.push({
        category: 'Important Dates & Renewals',
        clause_or_page: 'Term / Renewal Clause',
        explanation: 'This agreement includes an automatic renewal provision.',
        why_attention: 'Missing the cancellation notice window may lock the organization into an additional term.',
        suggested_action: 'Confirm the exact notice deadline and set a calendar reminder ahead of renewal.',
        severity: 'Medium',
      });
      keyDates.push({
        label: 'Auto-Renewal / Notice Window',
        date_or_rule: 'Check renewal notice period specified in Term clause',
        reference: 'Term / Renewal Clause',
      });
    }

    if (/unlimited liability|without limitation of liability|all consequential damages/i.test(lower)) {
      findings.push({
        category: 'Potentially Problematic Clauses',
        clause_or_page: 'Liability / Indemnity Clause',
        explanation: 'The text references broad or uncapped liability exposure.',
        why_attention: 'Uncapped liability exposes the business to disproportionate financial risk.',
        suggested_action: 'Ask whether liability should be capped (e.g., to fees paid in the prior 12 months) and exclude indirect damages.',
        severity: 'Critical',
      });
    } else if (!/limitation of liability|liability cap|indemnif/i.test(lower)) {
      findings.push({
        category: 'Missing or Incomplete Information',
        clause_or_page: 'General Provisions',
        explanation: 'No explicit limitation of liability clause was detected.',
        why_attention: 'Without a liability cap, statutory or common-law damages may remain uncapped.',
        suggested_action: 'Consider adding a mutual limitation of liability clause appropriate to the transaction.',
        severity: 'Medium',
      });
    }

    if (/terminate at any time without notice|sole discretion.*terminate/i.test(lower)) {
      findings.push({
        category: 'Clauses Requiring Attention',
        clause_or_page: 'Termination Clause',
        explanation: 'One party may have unilateral immediate termination rights without notice.',
        why_attention: 'Asymmetric termination rights can disrupt ongoing operations or revenue.',
        suggested_action: 'Request a mutual notice period (e.g., 30 days) or cure period for material breach.',
        severity: 'High',
      });
    }

    if (/governing law|jurisdiction|arbitration/i.test(lower)) {
      const jurMatch = text.match(/(?:governing law|jurisdiction|courts of|laws of)\s+([A-Za-z,\s]{3,60})/i);
      findings.push({
        category: 'Legal & Compliance Context',
        clause_or_page: 'Governing Law / Dispute Resolution',
        explanation: `Dispute resolution / governing law clause detected${jurMatch ? ` (${jurMatch[1].trim()})` : ''}.`,
        why_attention: 'Ensure the chosen venue and governing law align with your operating jurisdiction.',
        suggested_action: jurisdiction
          ? `Verify compatibility with ${jurisdiction} compliance requirements.`
          : 'Confirm the governing jurisdiction is acceptable to legal counsel.',
        severity: 'Informational',
      });
    } else {
      findings.push({
        category: 'Legal & Compliance Context',
        clause_or_page: 'Dispute Resolution',
        explanation: 'No explicit governing law or jurisdiction clause was detected.',
        why_attention: 'Absence of governing law creates uncertainty if a dispute arises.',
        suggested_action: `Specify governing law and venue${jurisdiction ? ` (e.g., ${jurisdiction})` : ''}.`,
        severity: 'Medium',
      });
    }

    if (/confidential|non-disclosure|nda/i.test(lower)) {
      obligations.push({
        party: 'Both Parties / Receiving Party',
        obligation: 'Maintain confidentiality of non-public business, technical, or personal information.',
        reference: 'Confidentiality Clause',
      });
    }
    if (/payment|salary|compensation|fee|invoice|inr|₹|\$/i.test(lower)) {
      obligations.push({
        party: 'Paying / Engaging Party',
        obligation: 'Remit agreed compensation or fees according to the payment schedule.',
        reference: 'Compensation / Payment Terms',
      });
    }
    if (obligations.length === 0) {
      obligations.push({
        party: 'Signing Parties',
        obligation: 'Perform the deliverables, representations, and covenants stated in the agreement.',
        reference: 'Operative Clauses',
      });
    }

    const dateMatches = text.match(/\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g) || [];
    dateMatches.slice(0, 4).forEach((d, idx) => {
      keyDates.push({
        label: `Referenced Date ${idx + 1}`,
        date_or_rule: d,
        reference: 'Document Body',
      });
    });

    const severities = findings.map((f) => f.severity);
    const overall: ReviewSeverity = severities.includes('Critical')
      ? 'Critical'
      : severities.includes('High')
        ? 'High'
        : severities.includes('Medium')
          ? 'Medium'
          : severities.includes('Low')
            ? 'Low'
            : 'Informational';

    return {
      summary: `Completed structured risk review of "${title}" (${findings.length} finding${findings.length === 1 ? '' : 's'}). Human review is required before taking action.`,
      overall_risk_level: overall,
      findings,
      obligations,
      key_dates: keyDates,
    };
  }

  private async runGeminiReview(
    title: string,
    text: string,
    jurisdiction?: string,
    documentContext?: string,
  ): Promise<{
    summary: string;
    overall_risk_level: ReviewSeverity;
    findings: AgreementReviewFinding[];
    obligations: Array<{ party: string; obligation: string; reference: string }>;
    key_dates: Array<{ label: string; date_or_rule: string; reference: string }>;
    model: string;
  } | null> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return null;

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const prompt = `Analyze the following agreement titled "${title}".
Jurisdiction: ${jurisdiction || 'Not specified'}
Context: ${documentContext || 'General commercial/HR agreement'}

Return ONLY valid JSON with this exact shape:
{
  "summary": "2-3 sentence plain-language summary",
  "overall_risk_level": "Informational | Low | Medium | High | Critical",
  "obligations": [{ "party": "...", "obligation": "...", "reference": "Clause/Section" }],
  "key_dates": [{ "label": "...", "date_or_rule": "...", "reference": "Clause/Section" }],
  "findings": [
    {
      "category": "Errors & Inconsistencies | Party Obligations | Important Dates & Renewals | Clauses Requiring Attention | Potentially Problematic Clauses | Missing or Incomplete Information | Legal & Compliance Context",
      "clause_or_page": "Clause or Page reference",
      "explanation": "Plain-language explanation",
      "why_attention": "Why this requires human attention",
      "suggested_action": "Suggested question to ask or corrective action",
      "severity": "Informational | Low | Medium | High | Critical"
    }
  ]
}
Do NOT present output as definitive legal advice. Focus on clarity and accuracy.

Agreement Text:
${text.slice(0, 28000)}`;

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(18000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2,
            },
          }),
        },
      );
      if (!res.ok) return null;
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;
      const parsed = JSON.parse(rawText);
      const findings: AgreementReviewFinding[] = Array.isArray(parsed.findings)
        ? parsed.findings.map((f: any) => ({
            category: String(f.category || 'Clauses Requiring Attention'),
            clause_or_page: String(f.clause_or_page || 'Document Body'),
            explanation: String(f.explanation || ''),
            why_attention: String(f.why_attention || ''),
            suggested_action: String(f.suggested_action || ''),
            severity: this.normalizeSeverity(f.severity),
          }))
        : [];
      return {
        summary: String(parsed.summary || `AI review completed for ${title}.`),
        overall_risk_level: this.normalizeSeverity(parsed.overall_risk_level),
        findings,
        obligations: Array.isArray(parsed.obligations) ? parsed.obligations : [],
        key_dates: Array.isArray(parsed.key_dates) ? parsed.key_dates : [],
        model,
      };
    } catch (err: any) {
      this.logger.warn(`Gemini agreement review fallback triggered: ${err?.message || 'error'}`);
      return null;
    }
  }

  async reviewAgreement(
    tenantId: string,
    user: { id?: string; email?: string; role?: string },
    input: AgreementReviewInput,
    uploadedFile?: { originalname?: string; mimetype?: string; buffer?: Buffer },
  ) {
    let sourceTitle = input.sourceTitle?.trim() || uploadedFile?.originalname || 'Uploaded Agreement';
    let sourceType: 'agreement' | 'upload' | 'text' = uploadedFile ? 'upload' : input.agreementId ? 'agreement' : 'text';
    let textToAnalyze = input.documentText?.trim() || '';
    let agreementId: string | null = input.agreementId || null;

    if (uploadedFile) {
      const extracted = this.extractTextFromUpload(uploadedFile);
      textToAnalyze = textToAnalyze ? `${textToAnalyze}\n\n${extracted}` : extracted;
    }

    if (agreementId) {
      const ag = await this.db.executeWithTenantContext(tenantId, async (client) => {
        const res = await client.query(
          `SELECT a.id, a.title, a.agreement_number, a.category, a.jurisdiction, a.content, a.offer_details
           FROM agreements a
           WHERE a.tenant_id = $1::uuid AND a.id = $2::uuid
           LIMIT 1`,
          [tenantId, agreementId],
        );
        return res.rows[0] || null;
      });
      if (!ag) {
        throw new NotFoundException('Selected agreement not found.');
      }
      sourceTitle = ag.title || sourceTitle;
      const offerSnippet = ag.offer_details ? `\nOffer Details: ${JSON.stringify(ag.offer_details)}` : '';
      textToAnalyze = `${ag.title} (${ag.agreement_number})\nCategory: ${ag.category || 'General'}\n${ag.content || ''}${offerSnippet}`;
      if (!input.jurisdiction && ag.jurisdiction) {
        input.jurisdiction = ag.jurisdiction;
      }
    }

    if (!textToAnalyze || textToAnalyze.length < 10) {
      throw new BadRequestException('Please select an agreement, upload a file, or provide agreement text to review.');
    }

    const geminiResult = await this.runGeminiReview(
      sourceTitle,
      textToAnalyze,
      input.jurisdiction,
      input.documentContext,
    );

    const analysis = geminiResult || this.runHeuristicAnalysis(sourceTitle, textToAnalyze, input.jurisdiction);
    const provider = geminiResult ? 'gemini' : 'heuristic';
    const model = geminiResult ? geminiResult.model : 'gsign-rule-analyzer-v1';

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO ai_agreement_reviews (
           tenant_id, agreement_id, source_title, source_type, jurisdiction,
           document_context, summary, overall_risk_level, findings_json,
           obligations_json, key_dates_json, provider, model, disclaimer, reviewed_by_user_id
         ) VALUES (
           $1::uuid, $2::uuid, $3, $4, $5,
           $6, $7, $8, $9::jsonb,
           $10::jsonb, $11::jsonb, $12, $13, $14, $15::uuid
         )
         RETURNING *`,
        [
          tenantId,
          agreementId,
          sourceTitle,
          sourceType,
          input.jurisdiction?.trim() || null,
          input.documentContext?.trim() || null,
          analysis.summary,
          analysis.overall_risk_level,
          JSON.stringify(analysis.findings),
          JSON.stringify(analysis.obligations),
          JSON.stringify(analysis.key_dates),
          provider,
          model,
          LEGAL_DISCLAIMER,
          user?.id || null,
        ],
      );
      return res.rows[0];
    });
  }

  async listReviews(tenantId: string, agreementId?: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const params: any[] = [tenantId];
      let where = 'tenant_id = $1::uuid';
      if (agreementId) {
        params.push(agreementId);
        where += ` AND agreement_id = $${params.length}::uuid`;
      }
      const res = await client.query(
        `SELECT * FROM ai_agreement_reviews WHERE ${where} ORDER BY created_at DESC LIMIT 50`,
        params,
      );
      return res.rows;
    });
  }

  async getReview(tenantId: string, reviewId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM ai_agreement_reviews WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`,
        [tenantId, reviewId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('AI agreement review not found.');
      }
      return res.rows[0];
    });
  }
}
