import { BadRequestException, Injectable } from '@nestjs/common';
import { PDFDocument, PDFFont, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';

export interface PreparedPdfField {
  id?: string;
  type: string;
  label: string;
  required?: boolean;
  page?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  assignedRole?: string;
  assignedRecipientEmail?: string;
  value?: string;
  imageDataUrl?: string;
}

@Injectable()
export class PdfGeneratorService {
  private clamp(val: number, min: number, max: number): number {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
  }

  public sanitizeWinAnsi(text: string): string {
    if (!text || typeof text !== 'string') return '';
    return text
      .replace(/₹/g, 'Rs. ')
      .replace(/[\u20B9]/g, 'Rs. ')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/—/g, ' - ')
      .replace(/–/g, '-')
      .replace(/•/g, '*')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[^\x00-\x7F\xA0-\xFF]/g, (char) => {
        const code = char.charCodeAt(0);
        if (code === 0x20ac) return 'EUR';
        if (code === 0xa3) return 'GBP';
        if (code === 0xa5) return 'JPY';
        return ' ';
      });
  }

  public drawSafeText(
    page: PDFPage,
    text: string,
    options: any,
  ) {
    const clean = this.sanitizeWinAnsi(text);
    return page.drawText(clean, options);
  }

  private async renderPreparedFieldsOnPdf(
    pdfDoc: PDFDocument,
    fields: PreparedPdfField[] | undefined,
    boldFont: PDFFont,
    regularFont: PDFFont,
  ): Promise<void> {
    if (!Array.isArray(fields) || fields.length === 0) return;

    for (let idx = 0; idx < fields.length; idx++) {
      const f = fields[idx];
      const targetPageNum = Math.max(1, Math.floor(Number(f.page || 1)));
      while (pdfDoc.getPageCount() < targetPageNum) {
        pdfDoc.addPage([595.28, 841.89]);
      }
      const targetPage = pdfDoc.getPage(targetPageNum - 1);
      const { width: pageW, height: pageH } = targetPage.getSize();

      const wPct = this.clamp(Number(f.width ?? 32), 12, 80);
      const hPct = this.clamp(Number(f.height ?? 8), 4, 24);
      const xPct = this.clamp(Number(f.x ?? (idx % 2 === 0 ? 8 : 54)), 2, 98 - wPct);
      const yPct = this.clamp(Number(f.y ?? 72), 8, 96 - hPct);

      const boxW = this.clamp((wPct / 100) * pageW, 60, pageW - 48);
      const boxH = this.clamp((hPct / 100) * pageH, 26, pageH - 96);
      const boxX = this.clamp((xPct / 100) * pageW, 24, pageW - 24 - boxW);
      // Convert top-left percentage Y to PDF bottom-left coordinate
      const topY = pageH - (yPct / 100) * pageH;
      const boxY = this.clamp(topY - boxH, 24, pageH - 64 - boxH);

      const isRequired = Boolean(f.required);
      targetPage.drawRectangle({
        x: boxX,
        y: boxY,
        width: boxW,
        height: boxH,
        borderColor: isRequired ? rgb(37 / 255, 99 / 255, 235 / 255) : rgb(0.58, 0.64, 0.72),
        borderWidth: isRequired ? 1.2 : 0.8,
        color: rgb(0.97, 0.98, 1),
      });

      const title = `${f.label || f.type}${isRequired ? ' *' : ''}`;
      this.drawSafeText(targetPage, title.slice(0, 32), {
        x: boxX + 6,
        y: boxY + boxH - 12,
        size: 8,
        font: boldFont,
        color: rgb(0.06, 0.09, 0.16),
      });

      const isCheckbox = (f.type || '').toLowerCase() === 'checkbox';
      const sub = isCheckbox
        ? (f.value === 'true' || f.value === 'Checked' ? '[x] Checked' : '[ ] Unchecked')
        : f.value
          ? String(f.value).slice(0, 34)
          : `${f.type} · ${f.assignedRole || 'Recipient'}`;
      this.drawSafeText(targetPage, sub, {
        x: boxX + 6,
        y: boxY + 6,
        size: 7,
        font: regularFont,
        color: rgb(0.39, 0.45, 0.55),
      });

      if (f.imageDataUrl && typeof f.imageDataUrl === 'string') {
        const imgMatch = f.imageDataUrl.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
        if (imgMatch) {
          try {
            const imgType = imgMatch[1].toLowerCase();
            const imgBuf = Buffer.from(imgMatch[2], 'base64');
            if (imgBuf.length > 32) {
              const embedded =
                imgType === 'png'
                  ? await pdfDoc.embedPng(imgBuf)
                  : await pdfDoc.embedJpg(imgBuf);
              const maxW = Math.max(24, boxW * 0.4);
              const maxH = Math.max(18, boxH - 8);
              const dims = embedded.scaleToFit(maxW, maxH);
              targetPage.drawImage(embedded, {
                x: boxX + boxW - dims.width - 4,
                y: boxY + 4,
                width: dims.width,
                height: dims.height,
              });
            }
          } catch {
            // Ignore malformed field image payload
          }
        }
      }
    }
  }
  private wrapText(text: string, maxCharsPerLine = 88): string[] {
    const cleanText = this.sanitizeWinAnsi(text || '');
    const lines: string[] = [];
    for (const paragraph of cleanText.split(/\r?\n/)) {
      if (!paragraph.trim()) {
        lines.push('');
        continue;
      }
      const words = paragraph.split(/\s+/);
      let current = '';
      for (const word of words) {
        if ((current + ' ' + word).trim().length > maxCharsPerLine) {
          if (current) lines.push(current);
          current = word;
        } else {
          current = (current + ' ' + word).trim();
        }
      }
      if (current) lines.push(current);
    }
    return lines;
  }

  private drawHeader(page: PDFPage, boldFont: PDFFont, regularFont: PDFFont, tenantName: string, subtitle: string) {
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: 0,
      y: height - 56,
      width,
      height: 56,
      color: rgb(91 / 255, 19 / 255, 236 / 255),
    });
    this.drawSafeText(page, tenantName || 'GSIGN Enterprise', {
      x: 48,
      y: height - 28,
      size: 15,
      font: boldFont,
      color: rgb(1, 1, 1),
    });
    this.drawSafeText(page, subtitle, {
      x: 48,
      y: height - 45,
      size: 9,
      font: regularFont,
      color: rgb(0.92, 0.92, 1),
    });
  }

  private drawFooterWatermark(pdfDoc: PDFDocument, regularFont: PDFFont) {
    const pages = pdfDoc.getPages();
    const total = pages.length;
    pages.forEach((p, idx) => {
      const { width } = p.getSize();
      p.drawLine({
        start: { x: 48, y: 34 },
        end: { x: width - 48, y: 34 },
        thickness: 0.6,
        color: rgb(0.86, 0.89, 0.93),
      });
      this.drawSafeText(p, `Page ${idx + 1} of ${total}`, {
        x: width - 96,
        y: 20,
        size: 8,
        font: regularFont,
        color: rgb(0.45, 0.5, 0.58),
      });
    });
  }

  private drawOfferDetailsSection(
    pdfDoc: PDFDocument,
    page: PDFPage,
    y: number,
    offerDetails: Record<string, any> | null | undefined,
    boldFont: PDFFont,
    regularFont: PDFFont,
  ): { page: PDFPage; y: number } {
    if (!offerDetails || typeof offerDetails !== 'object') {
      return { page, y };
    }
    const labels: Array<[string, string]> = [
      ['candidate_name', 'Candidate Name'],
      ['designation', 'Designation'],
      ['salary_compensation', 'Annual Compensation (CTC)'],
      ['employment_type', 'Employment Type'],
      ['joining_date', 'Joining Date'],
      ['probation_period', 'Probation Period'],
      ['work_location', 'Work Location'],
      ['reporting_manager', 'Reporting Manager'],
      ['offer_validity_date', 'Offer Validity Date'],
    ];
    const entries = labels
      .map(([k, label]) => [label, String(offerDetails[k] || '').trim()] as const)
      .filter(([, val]) => val.length > 0);
    if (entries.length === 0) {
      return { page, y };
    }

    let curPage = page;
    let curY = y - 10;
    const rowCount = Math.ceil(entries.length / 2);
    const boxHeight = 28 + rowCount * 24 + 8;
    if (curY - boxHeight < 64) {
      curPage = pdfDoc.addPage([595.28, 841.89]);
      curY = 790;
    }

    const boxBottom = curY - boxHeight;
    curPage.drawRectangle({
      x: 48,
      y: boxBottom,
      width: 499,
      height: boxHeight,
      color: rgb(0.97, 0.98, 1),
      borderColor: rgb(0.82, 0.86, 0.92),
      borderWidth: 1,
    });

    this.drawSafeText(curPage, 'OFFER LETTER SUMMARY', {
      x: 60,
      y: curY - 18,
      size: 9.5,
      font: boldFont,
      color: rgb(0.36, 0.07, 0.93),
    });

    let gridY = curY - 36;
    for (let i = 0; i < entries.length; i += 2) {
      const left = entries[i];
      const right = entries[i + 1];
      this.drawSafeText(curPage, `${left[0]}:`, {
        x: 60,
        y: gridY,
        size: 7.5,
        font: boldFont,
        color: rgb(0.42, 0.47, 0.55),
      });
      this.drawSafeText(curPage, left[1].slice(0, 38), {
        x: 60,
        y: gridY - 10,
        size: 9,
        font: regularFont,
        color: rgb(0.1, 0.14, 0.22),
      });
      if (right) {
        this.drawSafeText(curPage, `${right[0]}:`, {
          x: 310,
          y: gridY,
          size: 7.5,
          font: boldFont,
          color: rgb(0.42, 0.47, 0.55),
        });
        this.drawSafeText(curPage, right[1].slice(0, 38), {
          x: 310,
          y: gridY - 10,
          size: 9,
          font: regularFont,
          color: rgb(0.1, 0.14, 0.22),
        });
      }
      gridY -= 24;
    }
    return { page: curPage, y: boxBottom - 8 };
  }

  async generateAgreementPdf(params: {
    agreement: any;
    tenantName: string;
    fields?: PreparedPdfField[];
  }): Promise<Buffer> {
    const { agreement, tenantName, fields } = params;
    const pdfDoc = await PDFDocument.create();
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let page = pdfDoc.addPage([595.28, 841.89]);
    this.drawHeader(page, boldFont, regularFont, tenantName, 'DIGITAL AGREEMENT RECORD');

    let y = 760;
    this.drawSafeText(page, `${agreement.template_type || 'Agreement'} — ${agreement.agreement_number}`, {
      x: 48,
      y,
      size: 16,
      font: boldFont,
      color: rgb(0.06, 0.09, 0.16),
    });
    if (agreement.status === 'Cancelled') {
      this.drawSafeText(page, '[ CANCELLED — AUDIT RECORD ]', {
        x: 360,
        y: 763,
        size: 9,
        font: boldFont,
        color: rgb(0.85, 0.2, 0.2),
      });
    }
    y -= 22;

    const lowerType = String(agreement.template_type || '').toLowerCase();
    const numericFee = Number(agreement.fee_amount || 0);
    const feeLabel = lowerType.includes('offer') || lowerType.includes('employ') || lowerType.includes('intern') || lowerType.includes('appoint')
      ? 'Annual CTC'
      : lowerType.includes('rent') || lowerType.includes('lease') || lowerType.includes('tenancy')
        ? 'Monthly Rent'
        : lowerType.includes('loan') || lowerType.includes('credit') || lowerType.includes('promissory')
          ? 'Principal Amount'
          : lowerType.includes('service') || lowerType.includes('consult') || lowerType.includes('vendor') || lowerType.includes('freelance') || lowerType.includes('retainer')
            ? 'Service Fee'
            : lowerType.includes('partner') || lowerType.includes('invest') || lowerType.includes('equity') || lowerType.includes('share')
              ? 'Capital / Value'
              : 'Consideration';
    const isNoFeeNda = (lowerType.includes('nda') || lowerType.includes('non-disclosure') || lowerType.includes('confidential')) && numericFee <= 0;
    const feePart = isNoFeeNda || (numericFee <= 0 && !lowerType.includes('offer'))
      ? ''
      : `   |   ${feeLabel}: INR ${numericFee.toFixed(2)}`;

    const metaLines = [
      `Department: ${agreement.department || 'General'}   |   Status: ${agreement.status}`,
      `Primary Recipient: ${agreement.recipient_name} <${agreement.recipient_email}>`,
      `Effective Period: ${agreement.period || '12 months'}${feePart}`,
    ];
    for (const line of metaLines) {
      this.drawSafeText(page, line, { x: 48, y, size: 10, font: regularFont, color: rgb(0.28, 0.33, 0.41) });
      y -= 15;
    }

    ({ page, y } = this.drawOfferDetailsSection(pdfDoc, page, y, agreement.offer_details, boldFont, regularFont));

    y -= 8;
    page.drawLine({
      start: { x: 48, y },
      end: { x: 547, y },
      thickness: 1,
      color: rgb(0.8, 0.84, 0.88),
    });
    y -= 20;

    this.drawSafeText(page, 'AGREEMENT TERMS & CONTENT', {
      x: 48,
      y,
      size: 11,
      font: boldFont,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 18;

    for (const line of this.wrapText(agreement.content || '', 88)) {
      if (y < 72) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 790;
      }
      if (line) {
        this.drawSafeText(page, line, { x: 48, y, size: 10, font: regularFont, color: rgb(0.12, 0.16, 0.23) });
      }
      y -= 14;
    }

    if (y < 90) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = 790;
    }
    y -= 14;
    this.drawSafeText(page, `Content SHA-256: ${agreement.document_hash}`, {
      x: 48,
      y,
      size: 8.5,
      font: regularFont,
      color: rgb(0.39, 0.45, 0.55),
    });
    this.drawSafeText(page, `Generated At (UTC): ${new Date().toISOString()}`, {
      x: 48,
      y: y - 13,
      size: 8.5,
      font: regularFont,
      color: rgb(0.39, 0.45, 0.55),
    });

    await this.renderPreparedFieldsOnPdf(pdfDoc, fields, boldFont, regularFont);

    this.drawFooterWatermark(pdfDoc, regularFont);
    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }

  async generateSignedAgreementPdf(params: {
    agreement: any;
    tenantName: string;
    recipients: any[];
    signatures: any[];
    consents: any[];
    fields?: PreparedPdfField[];
  }): Promise<Buffer> {
    const { agreement, tenantName, recipients, signatures, consents, fields } = params;
    const pdfDoc = await PDFDocument.create();
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let page = pdfDoc.addPage([595.28, 841.89]);
    this.drawHeader(page, boldFont, regularFont, tenantName, 'EXECUTED & SIGNED AGREEMENT');

    let y = 760;
    this.drawSafeText(page, `${agreement.template_type || 'Agreement'} — ${agreement.agreement_number}`, {
      x: 48,
      y,
      size: 16,
      font: boldFont,
      color: rgb(0.06, 0.09, 0.16),
    });
    if (agreement.status === 'Cancelled') {
      this.drawSafeText(page, '[ CANCELLED — AUDIT RECORD ]', {
        x: 360,
        y: 763,
        size: 9,
        font: boldFont,
        color: rgb(0.85, 0.2, 0.2),
      });
    }
    y -= 22;

    const meta = [
      `Status: ${agreement.status}   |   Department: ${agreement.department || 'General'}`,
      `Primary Recipient: ${agreement.recipient_name} <${agreement.recipient_email}>`,
      `Completed At (UTC): ${agreement.completed_at ? new Date(agreement.completed_at).toISOString() : new Date().toISOString()}`,
    ];
    for (const line of meta) {
      this.drawSafeText(page, line, { x: 48, y, size: 10, font: regularFont, color: rgb(0.28, 0.33, 0.41) });
      y -= 15;
    }

    ({ page, y } = this.drawOfferDetailsSection(pdfDoc, page, y, agreement.offer_details, boldFont, regularFont));

    y -= 6;
    page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: rgb(0.8, 0.84, 0.88) });
    y -= 20;

    this.drawSafeText(page, 'EXECUTED AGREEMENT TEXT', { x: 48, y, size: 11, font: boldFont, color: rgb(0.06, 0.09, 0.16) });
    y -= 18;

    for (const line of this.wrapText(agreement.content || '', 88)) {
      if (y < 140) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 790;
      }
      if (line) {
        this.drawSafeText(page, line, { x: 48, y, size: 10, font: regularFont, color: rgb(0.12, 0.16, 0.23) });
      }
      y -= 14;
    }

    y -= 14;
    if (y < 130) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = 790;
    }
    this.drawSafeText(page, 'VERIFIED ELECTRONIC SIGNATURES', {
      x: 48,
      y,
      size: 11,
      font: boldFont,
      color: rgb(91 / 255, 19 / 255, 236 / 255),
    });
    y -= 16;

    for (const rec of recipients) {
      const sig = signatures.find((s) => s.recipient_id === rec.id);
      const consent = consents.find((c) => c.recipient_id === rec.id);

      if (y < 120) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 790;
      }

      const boxHeight = 84;
      const boxBottom = y - boxHeight;
      page.drawRectangle({
        x: 48,
        y: boxBottom,
        width: 499,
        height: boxHeight,
        color: rgb(0.97, 0.98, 0.99),
        borderColor: rgb(0.8, 0.84, 0.88),
        borderWidth: 1,
      });

      this.drawSafeText(page, `#${rec.signing_order} ${rec.name} (${rec.email})`, {
        x: 60,
        y: y - 16,
        size: 9.5,
        font: boldFont,
        color: rgb(0.06, 0.09, 0.16),
      });
      const methodLabel =
        rec.sign_method === 'uploaded_png'
          ? 'Uploaded PNG signature (transparency preserved)'
          : rec.sign_method === 'typed_signature'
            ? 'Typed electronic signature'
            : rec.sign_method === 'device_biometric'
              ? 'Device biometric (WebAuthn)'
              : rec.sign_method === 'digital_thumb_impression'
                ? 'Digital thumb impression'
                : 'Basic electronic signature';
      this.drawSafeText(page, `Status: ${rec.status}   |   Method: ${rec.sign_method} (${methodLabel})`, {
        x: 60,
        y: y - 31,
        size: 8.5,
        font: regularFont,
        color: rgb(0.28, 0.33, 0.41),
      });
      this.drawSafeText(page, `Email OTP Verified: ${rec.otp_verified_at ? new Date(rec.otp_verified_at).toISOString() : 'N/A'}`, {
        x: 60,
        y: y - 44,
        size: 8.5,
        font: regularFont,
        color: rgb(0.28, 0.33, 0.41),
      });
      this.drawSafeText(page, `Signed At: ${sig?.signed_at ? new Date(sig.signed_at).toISOString() : 'N/A'}   |   IP: ${sig?.ip_address || 'N/A'}`, {
        x: 60,
        y: y - 57,
        size: 8.5,
        font: regularFont,
        color: rgb(0.28, 0.33, 0.41),
      });
      this.drawSafeText(page, `Consent: ${consent?.accepted ? 'Accepted' : 'N/A'}`, {
        x: 60,
        y: y - 70,
        size: 8.5,
        font: regularFont,
        color: rgb(0.28, 0.33, 0.41),
      });

      if (sig?.signature_data_url && typeof sig.signature_data_url === 'string') {
        const match = sig.signature_data_url.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
        if (match) {
          try {
            const imgType = match[1].toLowerCase();
            const imgBuf = Buffer.from(match[2], 'base64');
            if (imgBuf.length > 32) {
              const embeddedImage =
                imgType === 'png'
                  ? await pdfDoc.embedPng(imgBuf)
                  : await pdfDoc.embedJpg(imgBuf);
              const dims = embeddedImage.scaleToFit(100, 52);
              page.drawImage(embeddedImage, {
                x: 430,
                y: boxBottom + 16,
                width: dims.width,
                height: dims.height,
              });
            }
          } catch {
            // Ignore malformed image payload
          }
        }
      }

      y = boxBottom - 12;
    }

    this.drawSafeText(page, `Root Agreement SHA-256: ${agreement.document_hash}`, {
      x: 48,
      y: Math.max(y - 10, 36),
      size: 8,
      font: regularFont,
      color: rgb(0.39, 0.45, 0.55),
    });

    await this.renderPreparedFieldsOnPdf(pdfDoc, fields, boldFont, regularFont);

    this.drawFooterWatermark(pdfDoc, regularFont);
    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }

  async generateCompletionCertificatePdf(params: {
    certificateNumber: string;
    agreement: any;
    tenantName: string;
    recipients: any[];
    signatures: any[];
    consents: any[];
    finalPdfSha256: string;
  }): Promise<Buffer> {
    const {
      certificateNumber,
      agreement,
      tenantName,
      recipients,
      signatures,
      consents,
      finalPdfSha256,
    } = params;

    const pdfDoc = await PDFDocument.create();
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let page = pdfDoc.addPage([595.28, 841.89]);
    this.drawHeader(page, boldFont, regularFont, tenantName, 'COMPLETION CERTIFICATE & SIGNING RECEIPT');

    let y = 760;
    this.drawSafeText(page, `Completion Certificate: ${certificateNumber}`, {
      x: 48,
      y,
      size: 15,
      font: boldFont,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 24;

    const totalRecipients = recipients.length;
    const signedRecipients = recipients.filter(
      (r) => String(r.status || '').toUpperCase() === 'SIGNED',
    ).length;
    const rejectedRecipients = recipients.filter(
      (r) => String(r.status || '').toUpperCase() === 'REJECTED',
    ).length;

    let completionStatus = 'In Progress';
    if (agreement.status === 'Rejected' || rejectedRecipients > 0) {
      completionStatus = 'Rejected';
    } else if (
      agreement.status === 'Completed' ||
      agreement.status === 'Finalizing' ||
      (totalRecipients > 0 && signedRecipients === totalRecipients)
    ) {
      completionStatus = 'Fully Signed';
    } else if (agreement.status === 'Partially signed' || signedRecipients > 0) {
      completionStatus = 'Partially Signed';
    }

    const summaryLines = [
      `Agreement Number: ${agreement.agreement_number}`,
      `Agreement Completion Status: ${completionStatus} (${signedRecipients}/${totalRecipients} signed)`,
      `Agreement Type: ${agreement.template_type} (${agreement.department})`,
      `Issuer Organization: ${tenantName}`,
      `Issued At (UTC): ${new Date().toISOString()}`,
      `Agreement Content SHA-256: ${agreement.document_hash}`,
      `Final Signed PDF SHA-256: ${finalPdfSha256}`,
      `Audit Notice: Summary of recorded GSIGN events and hashes only; not independent proof of legal validity.`,
    ];
    for (const line of summaryLines) {
      this.drawSafeText(page, line, { x: 48, y, size: 9.5, font: regularFont, color: rgb(0.2, 0.25, 0.33) });
      y -= 15;
    }

    y -= 14;
    this.drawSafeText(page, 'SIGNING PARTIES & AUDIT EVIDENCE', {
      x: 48,
      y,
      size: 11,
      font: boldFont,
      color: rgb(91 / 255, 19 / 255, 236 / 255),
    });
    y -= 18;

    for (const rec of recipients) {
      const sig = signatures.find((s) => s.recipient_id === rec.id);
      const consent = consents.find((c) => c.recipient_id === rec.id);
      if (y < 90) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 790;
      }
      this.drawSafeText(page, `• ${rec.name} <${rec.email}> — Order #${rec.signing_order} (${rec.status})`, {
        x: 48,
        y,
        size: 9.5,
        font: boldFont,
        color: rgb(0.06, 0.09, 0.16),
      });
      y -= 14;
      this.drawSafeText(
        page,
        `  OTP Verified: ${rec.otp_verified_at ? new Date(rec.otp_verified_at).toISOString() : 'N/A'} | Signed: ${sig?.signed_at ? new Date(sig.signed_at).toISOString() : 'N/A'} | IP: ${sig?.ip_address || 'N/A'}`,
        { x: 48, y, size: 8.5, font: regularFont, color: rgb(0.28, 0.33, 0.41) },
      );
      y -= 13;
      this.drawSafeText(
        page,
        `  Consent Recorded: ${consent?.consented_at ? new Date(consent.consented_at).toISOString() : 'N/A'} | Method: ${sig?.signing_method || rec.signing_method || 'N/A'}`,
        {
          x: 48,
          y,
          size: 8.5,
          font: regularFont,
          color: rgb(0.28, 0.33, 0.41),
        },
      );
      y -= 18;
    }

    const footerStatement =
      completionStatus === 'Fully Signed'
        ? 'This certificate summarizes recorded GSIGN verification, consent, and signing events for a fully signed agreement. It does not independently establish legal validity.'
        : `Status: ${completionStatus}. This certificate summarizes recorded GSIGN events only and does not independently establish legal validity.`;

    this.drawSafeText(page, footerStatement, {
      x: 48,
      y: Math.max(y - 10, 40),
      size: 8,
      font: regularFont,
      color: rgb(0.39, 0.45, 0.55),
    });

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }

  async inspectPdfBuffer(pdfBytes: Buffer): Promise<{
    pageCount: number;
    pages: Array<{
      pageNumber: number;
      width: number;
      height: number;
      rotation: number;
      orientation: 'portrait' | 'landscape';
    }>;
  }> {
    if (!pdfBytes || pdfBytes.length < 5 || pdfBytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new BadRequestException('Invalid PDF file signature.');
    }

    let pdfDoc: PDFDocument;
    let pageCount = 0;
    let rawPages: PDFPage[] = [];
    try {
      pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: false });
      pageCount = pdfDoc.getPageCount();
      rawPages = pdfDoc.getPages();
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('encrypt')) {
        throw new BadRequestException(
          'Encrypted or password-protected PDFs are not supported. Please upload an unencrypted PDF.',
        );
      }
      throw new BadRequestException('Uploaded PDF is corrupted or malformed.');
    }

    if (pageCount < 1) {
      throw new BadRequestException('Uploaded PDF contains no pages.');
    }

    const pages = rawPages.map((page, idx) => {
      const { width, height } = page.getSize();
      const rawAngle = page.getRotation().angle || 0;
      const rotation = ((rawAngle % 360) + 360) % 360;
      const effectiveW = rotation === 90 || rotation === 270 ? height : width;
      const effectiveH = rotation === 90 || rotation === 270 ? width : height;
      return {
        pageNumber: idx + 1,
        width: Math.round(effectiveW * 100) / 100,
        height: Math.round(effectiveH * 100) / 100,
        rotation,
        orientation: (effectiveW >= effectiveH ? 'landscape' : 'portrait') as 'portrait' | 'landscape',
      };
    });

    return { pageCount, pages };
  }

  /**
   * Convert normalized top-left percentage coordinates (0..100) in visual preview space
   * into pdf-lib page coordinates, accounting for page dimensions and rotation (0/90/180/270).
   */
  mapNormalizedRectToPdfPage(params: {
    pageWidth: number;
    pageHeight: number;
    rotation: number;
    xPct: number;
    yPct: number;
    widthPct: number;
    heightPct: number;
  }): { x: number; y: number; width: number; height: number; rotateAngle: number } {
    const rot = (((params.rotation || 0) % 360) + 360) % 360;
    const visW = rot === 90 || rot === 270 ? params.pageHeight : params.pageWidth;
    const visH = rot === 90 || rot === 270 ? params.pageWidth : params.pageHeight;

    const wPct = this.clamp(Number(params.widthPct), 4, 96);
    const hPct = this.clamp(Number(params.heightPct), 2, 50);
    const xPct = this.clamp(Number(params.xPct), 0, 100 - wPct);
    const yPct = this.clamp(Number(params.yPct), 0, 100 - hPct);

    const boxW = (wPct / 100) * visW;
    const boxH = (hPct / 100) * visH;
    const visLeft = (xPct / 100) * visW;
    const visBottom = visH - ((yPct + hPct) / 100) * visH;

    if (rot === 90) {
      return {
        x: params.pageWidth - visBottom,
        y: visLeft,
        width: boxW,
        height: boxH,
        rotateAngle: 90,
      };
    }
    if (rot === 180) {
      return {
        x: params.pageWidth - visLeft,
        y: params.pageHeight - visBottom,
        width: boxW,
        height: boxH,
        rotateAngle: 180,
      };
    }
    if (rot === 270) {
      return {
        x: visBottom,
        y: params.pageHeight - visLeft,
        width: boxW,
        height: boxH,
        rotateAngle: 270,
      };
    }

    return {
      x: visLeft,
      y: visBottom,
      width: boxW,
      height: boxH,
      rotateAngle: 0,
    };
  }

  private offsetRotatedPoint(
    mapped: { x: number; y: number; rotateAngle: number },
    localX: number,
    localY: number,
  ): { x: number; y: number } {
    const rad = (mapped.rotateAngle * Math.PI) / 180;
    const cos = Math.round(Math.cos(rad));
    const sin = Math.round(Math.sin(rad));
    return {
      x: mapped.x + localX * cos - localY * sin,
      y: mapped.y + localX * sin + localY * cos,
    };
  }

  private fitTextToWidth(text: string, font: PDFFont, fontSize: number, maxWidth: number): string {
    const clean = String(text || '');
    if (maxWidth <= 8) return '';
    if (font.widthOfTextAtSize(clean, fontSize) <= maxWidth) return clean;
    let lo = 0;
    let hi = clean.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const candidate = `${clean.slice(0, mid)}...`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return lo > 0 ? `${clean.slice(0, lo)}...` : clean.slice(0, 1);
  }

  async overlayFieldsOnOriginalPdf(params: {
    originalPdfBytes: Buffer;
    agreement: any;
    tenantName: string;
    recipients: any[];
    signatures: any[];
    consents: any[];
    fields?: PreparedPdfField[];
  }): Promise<Buffer> {
    const { originalPdfBytes, recipients, signatures, fields } = params;

    let pdfDoc: PDFDocument;
    try {
      pdfDoc = await PDFDocument.load(originalPdfBytes, { ignoreEncryption: false });
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('encrypt')) {
        throw new BadRequestException('Cannot overlay signatures onto an encrypted PDF.');
      }
      throw new BadRequestException('Original PDF is corrupted or cannot be parsed.');
    }

    const pageCount = pdfDoc.getPageCount();
    if (pageCount < 1) {
      throw new BadRequestException('Original PDF contains no pages.');
    }

    const explicitFields = Array.isArray(fields) ? fields : [];
    const signatureFields = explicitFields.filter(
      (f) => (f.type || '').toLowerCase() === 'signature',
    );
    if (signatureFields.length === 0) {
      throw new BadRequestException(
        'Original PDF overlay requires explicit Signature field coordinates (page, x, y, width, height); silent fallback placement is disabled.',
      );
    }

    for (const f of explicitFields) {
      if (
        !Number.isFinite(Number(f.page)) ||
        Number(f.page) < 1 ||
        Number(f.page) > pageCount ||
        !Number.isFinite(Number(f.x)) ||
        !Number.isFinite(Number(f.y))
      ) {
        throw new BadRequestException(
          `Field '${f.label || f.type}' is missing valid page or coordinate placement for this PDF.`,
        );
      }
    }

    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const pages = pdfDoc.getPages();

    const embedSignatureImage = async (dataUrl?: string) => {
      if (!dataUrl || typeof dataUrl !== 'string') return null;
      const imgMatch = dataUrl.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
      if (!imgMatch) return null;
      try {
        const imgType = imgMatch[1].toLowerCase();
        const imgBuf = Buffer.from(imgMatch[2], 'base64');
        if (imgBuf.length <= 32) return null;
        return imgType === 'png' ? await pdfDoc.embedPng(imgBuf) : await pdfDoc.embedJpg(imgBuf);
      } catch {
        return null;
      }
    };

    const sortedRecipients = [...recipients].sort(
      (a, b) => (a.signing_order || 0) - (b.signing_order || 0),
    );
    let unaddressedSigIdx = 0;

    for (let idx = 0; idx < explicitFields.length; idx++) {
      const f = explicitFields[idx];
      const pageNum = Math.min(pageCount, Math.max(1, Math.floor(Number(f.page))));
      const targetPage = pages[pageNum - 1];
      const { width: pageW, height: pageH } = targetPage.getSize();
      const rot = targetPage.getRotation().angle || 0;

      const mapped = this.mapNormalizedRectToPdfPage({
        pageWidth: pageW,
        pageHeight: pageH,
        rotation: rot,
        xPct: Number(f.x),
        yPct: Number(f.y),
        widthPct: Number(f.width ?? 28),
        heightPct: Number(f.height ?? 8),
      });

      const rotOpt = mapped.rotateAngle ? { rotate: degrees(mapped.rotateAngle) } : {};

      targetPage.drawRectangle({
        x: mapped.x,
        y: mapped.y,
        width: mapped.width,
        height: mapped.height,
        borderColor: rgb(37 / 255, 99 / 255, 235 / 255),
        borderWidth: 0.9,
        color: rgb(0.98, 0.99, 1),
        opacity: 0.92,
        ...rotOpt,
      });

      const isSignature = (f.type || '').toLowerCase() === 'signature';
      const isCheckbox = (f.type || '').toLowerCase() === 'checkbox';

      let matchedSignature: any = null;
      if (isSignature) {
        if (f.assignedRecipientEmail) {
          const matchedRec = sortedRecipients.find(
            (r) => String(r.email || '').toLowerCase() === String(f.assignedRecipientEmail || '').toLowerCase(),
          );
          if (matchedRec) {
            matchedSignature = signatures.find((s) => s.recipient_id === matchedRec.id) || null;
          }
        } else {
          const orderedRec = sortedRecipients[unaddressedSigIdx];
          unaddressedSigIdx += 1;
          if (orderedRec) {
            matchedSignature = signatures.find((s) => s.recipient_id === orderedRec.id) || null;
          }
        }
      }

      const embedded = isSignature
        ? await embedSignatureImage(f.imageDataUrl || matchedSignature?.signature_data_url)
        : null;

      const textMaxW = embedded ? Math.max(24, mapped.width * 0.52) : Math.max(24, mapped.width - 8);
      const labelText = this.fitTextToWidth(`${f.label || f.type}:`, boldFont, 7.5, textMaxW);
      const labelPos = this.offsetRotatedPoint(mapped, 4, Math.max(10, mapped.height - 10));
      this.drawSafeText(targetPage, labelText, {
        x: labelPos.x,
        y: labelPos.y,
        size: 7.5,
        font: boldFont,
        color: rgb(0.06, 0.09, 0.16),
        ...rotOpt,
      });

      const rawVal = isCheckbox
        ? f.value === 'true' || f.value === 'Checked'
          ? '[x] Checked'
          : '[ ] Unchecked'
        : f.value
          ? String(f.value)
          : isSignature && matchedSignature
            ? 'Signed'
            : isSignature
              ? 'Pending signature'
              : '';

      if (rawVal) {
        const valText = this.fitTextToWidth(rawVal, regularFont, 8, textMaxW);
        const valPos = this.offsetRotatedPoint(mapped, 4, 4);
        this.drawSafeText(targetPage, valText, {
          x: valPos.x,
          y: valPos.y,
          size: 8,
          font: regularFont,
          color: rgb(0.15, 0.2, 0.28),
          ...rotOpt,
        });
      }

      if (embedded) {
        const dims = embedded.scaleToFit(Math.max(18, mapped.width * 0.42), Math.max(12, mapped.height - 6));
        const imgPos = this.offsetRotatedPoint(mapped, mapped.width - dims.width - 4, 3);
        targetPage.drawImage(embedded, {
          x: imgPos.x,
          y: imgPos.y,
          width: dims.width,
          height: dims.height,
          ...rotOpt,
        });
      }
    }

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }
}
