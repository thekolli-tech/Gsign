import { Injectable } from '@nestjs/common';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

@Injectable()
export class InvoicePdfService {
  private safeText(val: unknown): string {
    return String(val ?? '')
      .replace(/[^\x20-\x7E]/g, ' ')
      .trim();
  }

  async generateInvoicePdf(invoice: any): Promise<Buffer> {
    const pdfDoc = await PDFDocument.create();
    const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    let page = pdfDoc.addPage([595.28, 841.89]); // A4
    const width = 595.28;
    const margin = 40;
    let y = 800;

    const kindTitle =
      invoice.invoice_kind === 'CREDIT_NOTE'
        ? 'GST CREDIT NOTE'
        : invoice.invoice_kind === 'PAYMENT_RECEIPT'
          ? 'PAYMENT RECEIPT'
          : 'GST TAX INVOICE';

    // Header bar
    page.drawRectangle({
      x: 0,
      y: 775,
      width,
      height: 67,
      color: rgb(0.06, 0.09, 0.16),
    });
    page.drawText(kindTitle, {
      x: margin,
      y: 806,
      size: 18,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(`No: ${this.safeText(invoice.invoice_number)}   |   Status: ${this.safeText(invoice.status)}`, {
      x: margin,
      y: 788,
      size: 9.5,
      font: regular,
      color: rgb(0.8, 0.85, 0.92),
    });

    y = 750;
    const drawPair = (x: number, py: number, label: string, val: string) => {
      page.drawText(label, { x, y: py, size: 8, font: bold, color: rgb(0.4, 0.45, 0.55) });
      page.drawText(this.safeText(val) || '-', { x, y: py - 12, size: 9.5, font: regular, color: rgb(0.08, 0.1, 0.16) });
    };

    // Seller & Customer blocks
    drawPair(margin, y, 'SELLER / ISSUER', invoice.seller_name);
    page.drawText(this.safeText(invoice.seller_address).slice(0, 75), {
      x: margin,
      y: y - 24,
      size: 8.5,
      font: regular,
      color: rgb(0.3, 0.35, 0.45),
    });
    page.drawText(
      `GSTIN: ${this.safeText(invoice.seller_gstin || 'Unregistered')} | State: ${this.safeText(invoice.seller_state_name)} (${this.safeText(invoice.seller_state_code)})`,
      { x: margin, y: y - 36, size: 8.5, font: regular, color: rgb(0.25, 0.3, 0.4) },
    );

    drawPair(315, y, 'BILL TO / CUSTOMER', invoice.customer_name);
    page.drawText(this.safeText(invoice.customer_address).slice(0, 65), {
      x: 315,
      y: y - 24,
      size: 8.5,
      font: regular,
      color: rgb(0.3, 0.35, 0.45),
    });
    page.drawText(
      `GSTIN: ${this.safeText(invoice.customer_gstin || 'N/A')} | POS: ${this.safeText(invoice.place_of_supply)} (${this.safeText(invoice.customer_state_code)})`,
      { x: 315, y: y - 36, size: 8.5, font: regular, color: rgb(0.25, 0.3, 0.4) },
    );

    y -= 62;
    drawPair(margin, y, 'INVOICE DATE', String(invoice.invoice_date || '').slice(0, 10));
    drawPair(170, y, 'DUE DATE', String(invoice.due_date || '-').slice(0, 10));
    drawPair(
      315,
      y,
      'SUPPLY TYPE',
      invoice.is_intra_state ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)',
    );

    y -= 36;

    // Payment Receipt verification box when applicable
    if (invoice.invoice_kind === 'PAYMENT_RECEIPT') {
      page.drawRectangle({
        x: margin,
        y: y - 42,
        width: width - margin * 2,
        height: 46,
        color: rgb(0.95, 0.97, 1),
        borderColor: rgb(0.75, 0.82, 0.94),
        borderWidth: 1,
      });
      page.drawText(
        `Payment Ref: ${this.safeText(invoice.payment_reference)}   |   Method: ${this.safeText(invoice.payment_method)}   |   Tx ID: ${this.safeText(invoice.transaction_id || 'N/A')}`,
        { x: margin + 10, y: y - 16, size: 8.5, font: bold, color: rgb(0.08, 0.14, 0.25) },
      );
      page.drawText(
        `Payment Date: ${this.safeText(String(invoice.payment_date || '').slice(0, 10))}   |   Verification: ${invoice.payment_verified ? 'VERIFIED' : 'PENDING VERIFICATION'}`,
        { x: margin + 10, y: y - 31, size: 8.5, font: regular, color: rgb(0.2, 0.25, 0.35) },
      );
      y -= 58;
    }

    // Line items table header
    page.drawRectangle({
      x: margin,
      y: y - 18,
      width: width - margin * 2,
      height: 20,
      color: rgb(0.93, 0.95, 0.98),
    });
    page.drawText('Description', { x: margin + 6, y: y - 12, size: 8, font: bold, color: rgb(0.15, 0.2, 0.3) });
    page.drawText('HSN/SAC', { x: 225, y: y - 12, size: 8, font: bold, color: rgb(0.15, 0.2, 0.3) });
    page.drawText('Qty', { x: 285, y: y - 12, size: 8, font: bold, color: rgb(0.15, 0.2, 0.3) });
    page.drawText('Rate', { x: 325, y: y - 12, size: 8, font: bold, color: rgb(0.15, 0.2, 0.3) });
    page.drawText('Taxable', { x: 385, y: y - 12, size: 8, font: bold, color: rgb(0.15, 0.2, 0.3) });
    page.drawText('GST', { x: 445, y: y - 12, size: 8, font: bold, color: rgb(0.15, 0.2, 0.3) });
    page.drawText('Total', { x: 500, y: y - 12, size: 8, font: bold, color: rgb(0.15, 0.2, 0.3) });
    y -= 26;

    const items: any[] = Array.isArray(invoice.line_items) ? invoice.line_items : [];
    for (const item of items) {
      if (y < 180) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 780;
      }
      page.drawText(this.safeText(item.description).slice(0, 34), {
        x: margin + 6,
        y,
        size: 8.5,
        font: regular,
        color: rgb(0.1, 0.12, 0.18),
      });
      page.drawText(this.safeText(item.hsn_sac_code || '-'), { x: 225, y, size: 8.5, font: regular });
      page.drawText(String(item.quantity ?? 0), { x: 285, y, size: 8.5, font: regular });
      page.drawText(Number(item.unit_price || 0).toFixed(2), { x: 325, y, size: 8.5, font: regular });
      page.drawText(Number(item.taxable_value || 0).toFixed(2), { x: 385, y, size: 8.5, font: regular });
      page.drawText(`${Number(item.gst_rate || 0)}%`, { x: 445, y, size: 8.5, font: regular });
      page.drawText(Number(item.total_amount || 0).toFixed(2), { x: 500, y, size: 8.5, font: bold });
      y -= 18;
    }

    y -= 14;
    // Totals block
    const totalsX = 350;
    const drawTotalRow = (label: string, amount: number, isBold = false) => {
      page.drawText(label, { x: totalsX, y, size: isBold ? 10 : 8.5, font: isBold ? bold : regular });
      page.drawText(`INR ${Number(amount || 0).toFixed(2)}`, {
        x: 475,
        y,
        size: isBold ? 10 : 8.5,
        font: isBold ? bold : regular,
      });
      y -= 15;
    };

    drawTotalRow('Subtotal:', Number(invoice.subtotal || 0));
    if (Number(invoice.discount_total || 0) > 0) {
      drawTotalRow('Discount:', -Number(invoice.discount_total || 0));
    }
    if (Number(invoice.additional_charges || 0) > 0) {
      drawTotalRow('Additional Charges:', Number(invoice.additional_charges || 0));
    }
    drawTotalRow('Taxable Value:', Number(invoice.taxable_value || 0));
    if (invoice.is_intra_state) {
      drawTotalRow('CGST:', Number(invoice.cgst_total || 0));
      drawTotalRow('SGST:', Number(invoice.sgst_total || 0));
    } else {
      drawTotalRow('IGST:', Number(invoice.igst_total || 0));
    }
    drawTotalRow('Total Amount:', Number(invoice.total_amount || 0), true);
    drawTotalRow('Amount Paid:', Number(invoice.amount_paid || 0));
    drawTotalRow('Balance Due:', Number(invoice.balance_due || 0), true);

    y -= 8;
    page.drawText(`Amount in Words: ${this.safeText(invoice.amount_in_words)}`, {
      x: margin,
      y,
      size: 8.5,
      font: bold,
      color: rgb(0.15, 0.2, 0.3),
    });
    y -= 20;

    if (invoice.bank_details && (invoice.bank_details.bank_name || invoice.bank_details.account_number || invoice.bank_details.upi_id)) {
      const b = invoice.bank_details;
      page.drawText(
        `Bank: ${this.safeText(b.bank_name)} | A/C: ${this.safeText(b.account_number)} | IFSC: ${this.safeText(b.ifsc_code)} | UPI: ${this.safeText(b.upi_id)}`,
        { x: margin, y, size: 8, font: regular, color: rgb(0.3, 0.35, 0.45) },
      );
      y -= 16;
    }

    if (invoice.terms_and_conditions) {
      page.drawText(`Terms: ${this.safeText(invoice.terms_and_conditions).slice(0, 110)}`, {
        x: margin,
        y,
        size: 8,
        font: regular,
        color: rgb(0.35, 0.4, 0.5),
      });
      y -= 24;
    }

    page.drawText(
      `Authorized Signatory: ${this.safeText(invoice.authorized_signatory_name || invoice.seller_name)}`,
      { x: 350, y: Math.max(52, y), size: 9, font: bold, color: rgb(0.1, 0.14, 0.22) },
    );

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }
}
