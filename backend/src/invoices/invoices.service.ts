import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { EmailService } from '../notifications/email.service';
import {
  CreateBusinessInvoiceDto,
  RecordInvoicePaymentDto,
  ShareInvoiceEmailDto,
  UpsertInvoiceCustomerDto,
} from './dto/invoices.dto';
import {
  calculateGstInvoiceTotals,
  getFiscalYearLabel,
  isIntraStateTransaction,
  round2,
} from './gst-calculator.util';
import { InvoicePdfService } from './invoice-pdf.service';

@Injectable()
export class InvoicesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly pdfService: InvoicePdfService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private async nextInvoiceNumber(
    client: any,
    tenantId: string,
    kind: 'GST_TAX_INVOICE' | 'CREDIT_NOTE' | 'PAYMENT_RECEIPT',
    invoiceDate?: string,
  ): Promise<string> {
    const fy = getFiscalYearLabel(invoiceDate);
    const seqRes = await client.query(
      `INSERT INTO invoice_sequences (tenant_id, invoice_kind, fiscal_year, last_number, updated_at)
       VALUES ($1::uuid, $2::varchar, $3::varchar, 1, NOW())
       ON CONFLICT (tenant_id, invoice_kind, fiscal_year)
       DO UPDATE SET last_number = invoice_sequences.last_number + 1, updated_at = NOW()
       RETURNING last_number`,
      [tenantId, kind, fy],
    );
    const num = Number(seqRes.rows[0]?.last_number || 1);
    const prefix = kind === 'CREDIT_NOTE' ? 'CN' : kind === 'PAYMENT_RECEIPT' ? 'RCPT' : 'INV';
    return `${prefix}/${fy}/${String(num).padStart(4, '0')}`;
  }

  private async verifyRazorpayReferenceInTx(
    client: any,
    tenantId: string,
    razorpayPaymentId?: string | null,
  ): Promise<boolean> {
    const cleanId = String(razorpayPaymentId || '').trim();
    if (!cleanId) return false;
    const res = await client.query(
      `SELECT id, status
       FROM payments
       WHERE tenant_id = $1::uuid
         AND (razorpay_payment_id = $2 OR checkout_reference = $2)
         AND status = 'PAYMENT_COMPLETED'
       LIMIT 1`,
      [tenantId, cleanId],
    );
    return res.rows.length > 0;
  }

  // --- CUSTOMERS ---

  async listCustomers(tenantId: string, search?: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const q = search?.trim() ? `%${search.trim().toLowerCase()}%` : null;
      const res = await client.query(
        `SELECT * FROM invoice_customers
         WHERE tenant_id = $1::uuid
           AND ($2::text IS NULL OR LOWER(name) LIKE $2 OR LOWER(COALESCE(email,'')) LIKE $2 OR LOWER(COALESCE(gstin,'')) LIKE $2)
         ORDER BY created_at DESC
         LIMIT 200`,
        [tenantId, q],
      );
      return res.rows;
    });
  }

  async createCustomer(tenantId: string, user: { id: string }, dto: UpsertInvoiceCustomerDto) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO invoice_customers (
           tenant_id, name, email, phone, billing_address, gstin, state_name, state_code, created_by
         ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9::uuid)
         RETURNING *`,
        [
          tenantId,
          dto.name.trim(),
          dto.email?.trim().toLowerCase() || null,
          dto.phone?.trim() || null,
          dto.billing_address?.trim() || null,
          dto.gstin?.trim().toUpperCase() || null,
          dto.state_name?.trim() || null,
          dto.state_code?.trim().toUpperCase() || null,
          user.id,
        ],
      );
      return res.rows[0];
    });
  }

  async updateCustomer(tenantId: string, customerId: string, dto: UpsertInvoiceCustomerDto) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE invoice_customers
         SET name = $3,
             email = $4,
             phone = $5,
             billing_address = $6,
             gstin = $7,
             state_name = $8,
             state_code = $9,
             updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING *`,
        [
          customerId,
          tenantId,
          dto.name.trim(),
          dto.email?.trim().toLowerCase() || null,
          dto.phone?.trim() || null,
          dto.billing_address?.trim() || null,
          dto.gstin?.trim().toUpperCase() || null,
          dto.state_name?.trim() || null,
          dto.state_code?.trim().toUpperCase() || null,
        ],
      );
      if (res.rows.length === 0) throw new NotFoundException('Customer not found.');
      return res.rows[0];
    });
  }

  async deleteCustomer(tenantId: string, customerId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `DELETE FROM invoice_customers WHERE id = $1::uuid AND tenant_id = $2::uuid RETURNING id`,
        [customerId, tenantId],
      );
      if (res.rows.length === 0) throw new NotFoundException('Customer not found.');
      return { deleted: true, id: customerId };
    });
  }

  // --- INVOICES & PAYMENT RECEIPTS ---

  async listInvoices(
    tenantId: string,
    filters: { kind?: string; status?: string; search?: string } = {},
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const kind = filters.kind?.trim() || null;
      const status = filters.status?.trim() || null;
      const search = filters.search?.trim() ? `%${filters.search.trim().toLowerCase()}%` : null;
      const res = await client.query(
        `SELECT * FROM business_invoices
         WHERE tenant_id = $1::uuid
           AND ($2::text IS NULL OR invoice_kind = $2)
           AND ($3::text IS NULL OR status = $3)
           AND ($4::text IS NULL OR LOWER(invoice_number) LIKE $4 OR LOWER(customer_name) LIKE $4 OR LOWER(COALESCE(customer_gstin,'')) LIKE $4)
         ORDER BY created_at DESC
         LIMIT 250`,
        [tenantId, kind, status, search],
      );
      return res.rows;
    });
  }

  async getInvoiceById(tenantId: string, invoiceId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const invRes = await client.query(
        `SELECT * FROM business_invoices WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [invoiceId, tenantId],
      );
      if (invRes.rows.length === 0) throw new NotFoundException('Invoice not found.');
      const payRes = await client.query(
        `SELECT * FROM business_invoice_payments WHERE invoice_id = $1::uuid AND tenant_id = $2::uuid ORDER BY payment_date DESC, created_at DESC`,
        [invoiceId, tenantId],
      );
      return {
        ...invRes.rows[0],
        payments: payRes.rows,
      };
    });
  }

  async createInvoice(tenantId: string, user: { id: string }, dto: CreateBusinessInvoiceDto) {
    if (!Array.isArray(dto.line_items) || dto.line_items.length === 0) {
      throw new BadRequestException('At least one invoice line item is required.');
    }

    const isIntra = isIntraStateTransaction(
      dto.seller_state_code,
      dto.customer_state_code,
      dto.seller_state_name,
      dto.place_of_supply,
    );

    const computed = calculateGstInvoiceTotals({
      items: dto.line_items,
      isIntraState: isIntra,
      invoiceDiscount: dto.invoice_discount,
      additionalCharges: dto.additional_charges,
    });

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const invoiceNumber = await this.nextInvoiceNumber(client, tenantId, dto.invoice_kind, dto.invoice_date);

      let paymentVerified = false;
      if (dto.invoice_kind === 'PAYMENT_RECEIPT') {
        if (dto.razorpay_payment_id) {
          paymentVerified = await this.verifyRazorpayReferenceInTx(client, tenantId, dto.razorpay_payment_id);
          if (!paymentVerified) {
            throw new BadRequestException(
              'Razorpay payment ID could not be verified as completed for this workspace.',
            );
          }
        }
      }

      const rawPaid =
        dto.invoice_kind === 'PAYMENT_RECEIPT'
          ? Math.min(computed.total_amount, Math.max(0, round2(dto.amount_paid ?? computed.total_amount)))
          : 0;
      const balanceDue = round2(Math.max(0, computed.total_amount - rawPaid));

      let initialStatus: string = dto.issue_immediately ? 'Issued' : 'Draft';
      if (dto.invoice_kind === 'PAYMENT_RECEIPT') {
        if (!paymentVerified && rawPaid === 0) {
          initialStatus = 'Issued';
        } else if (rawPaid >= computed.total_amount && computed.total_amount > 0 && paymentVerified) {
          initialStatus = 'Paid';
        } else if (rawPaid > 0 && paymentVerified) {
          initialStatus = 'Partially Paid';
        } else {
          initialStatus = 'Issued';
        }
      }

      const ins = await client.query(
        `INSERT INTO business_invoices (
           tenant_id, invoice_kind, invoice_number, status,
           customer_id, agreement_id, related_invoice_id,
           seller_name, seller_address, seller_gstin, seller_state_name, seller_state_code,
           customer_name, customer_email, customer_address, customer_gstin, place_of_supply, customer_state_code,
           invoice_date, due_date, is_intra_state, line_items,
           subtotal, discount_total, additional_charges, taxable_value,
           cgst_total, sgst_total, igst_total, total_tax, total_amount,
           amount_paid, balance_due, amount_in_words,
           bank_details, terms_and_conditions, authorized_signatory_name, notes,
           payment_reference, payment_method, transaction_id, payment_date, payment_verified, razorpay_payment_id,
           created_by, issued_at
         ) VALUES (
           $1::uuid, $2, $3, $4,
           $5::uuid, $6::uuid, $7::uuid,
           $8, $9, $10, $11, $12,
           $13, $14, $15, $16, $17, $18,
           COALESCE($19::date, CURRENT_DATE), $20::date, $21, $22::jsonb,
           $23, $24, $25, $26,
           $27, $28, $29, $30, $31,
           $32, $33, $34,
           $35::jsonb, $36, $37, $38,
           $39, $40, $41, $42::date, $43, $44,
           $45::uuid, CASE WHEN $4 <> 'Draft' THEN NOW() ELSE NULL END
         )
         RETURNING *`,
        [
          tenantId,
          dto.invoice_kind,
          invoiceNumber,
          initialStatus,
          dto.customer_id || null,
          dto.agreement_id || null,
          dto.related_invoice_id || null,
          dto.seller_name.trim(),
          dto.seller_address?.trim() || '',
          dto.seller_gstin?.trim().toUpperCase() || '',
          dto.seller_state_name?.trim() || '',
          dto.seller_state_code?.trim().toUpperCase() || '',
          dto.customer_name.trim(),
          dto.customer_email?.trim().toLowerCase() || '',
          dto.customer_address?.trim() || '',
          dto.customer_gstin?.trim().toUpperCase() || '',
          dto.place_of_supply?.trim() || '',
          dto.customer_state_code?.trim().toUpperCase() || '',
          dto.invoice_date || null,
          dto.due_date || null,
          computed.is_intra_state,
          JSON.stringify(computed.line_items),
          computed.subtotal,
          computed.discount_total,
          computed.additional_charges,
          computed.taxable_value,
          computed.cgst_total,
          computed.sgst_total,
          computed.igst_total,
          computed.total_tax,
          computed.total_amount,
          rawPaid,
          balanceDue,
          computed.amount_in_words,
          dto.bank_details ? JSON.stringify(dto.bank_details) : null,
          dto.terms_and_conditions?.trim() || null,
          dto.authorized_signatory_name?.trim() || null,
          dto.notes?.trim() || null,
          dto.payment_reference?.trim() || null,
          dto.payment_method?.trim() || null,
          dto.transaction_id?.trim() || null,
          dto.payment_date || null,
          paymentVerified,
          dto.razorpay_payment_id?.trim() || null,
          user.id,
        ],
      );
      return ins.rows[0];
    });
  }

  async finalizeInvoice(tenantId: string, invoiceId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE business_invoices
         SET status = 'Issued', issued_at = COALESCE(issued_at, NOW()), updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid AND status = 'Draft'
         RETURNING *`,
        [invoiceId, tenantId],
      );
      if (res.rows.length === 0) {
        throw new BadRequestException('Only Draft invoices can be finalized/issued.');
      }
      return res.rows[0];
    });
  }

  async cancelInvoice(tenantId: string, invoiceId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT id, status FROM business_invoices WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [invoiceId, tenantId],
      );
      if (existing.rows.length === 0) throw new NotFoundException('Invoice not found.');
      if (existing.rows[0].status === 'Paid') {
        throw new BadRequestException('Paid invoices cannot be cancelled directly; issue a Credit Note instead.');
      }
      const res = await client.query(
        `UPDATE business_invoices
         SET status = 'Cancelled', cancelled_at = NOW(), updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING *`,
        [invoiceId, tenantId],
      );
      return res.rows[0];
    });
  }

  async issueCreditNote(tenantId: string, user: { id: string }, invoiceId: string, reason?: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const origRes = await client.query(
        `SELECT * FROM business_invoices WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [invoiceId, tenantId],
      );
      const orig = origRes.rows[0];
      if (!orig) throw new NotFoundException('Original invoice not found.');
      if (orig.invoice_kind !== 'GST_TAX_INVOICE') {
        throw new BadRequestException('Credit notes can only be issued against a GST Tax Invoice.');
      }
      if (orig.status === 'Draft' || orig.status === 'Cancelled') {
        throw new BadRequestException('Cannot issue a credit note for a Draft or Cancelled invoice.');
      }

      const existingCnRes = await client.query(
        `SELECT COALESCE(SUM(total_amount), 0) AS credited_sum
         FROM business_invoices
         WHERE tenant_id = $1::uuid
           AND related_invoice_id = $2::uuid
           AND invoice_kind = 'CREDIT_NOTE'
           AND status <> 'Cancelled'`,
        [tenantId, orig.id],
      );
      const alreadyCredited = round2(Number(existingCnRes.rows[0]?.credited_sum || 0));
      if (alreadyCredited >= round2(Number(orig.total_amount || 0))) {
        throw new BadRequestException('A full credit note has already been issued for this invoice.');
      }

      const cnNumber = await this.nextInvoiceNumber(client, tenantId, 'CREDIT_NOTE');
      const ins = await client.query(
        `INSERT INTO business_invoices (
           tenant_id, invoice_kind, invoice_number, status,
           customer_id, agreement_id, related_invoice_id,
           seller_name, seller_address, seller_gstin, seller_state_name, seller_state_code,
           customer_name, customer_email, customer_address, customer_gstin, place_of_supply, customer_state_code,
           invoice_date, is_intra_state, line_items,
           subtotal, discount_total, additional_charges, taxable_value,
           cgst_total, sgst_total, igst_total, total_tax, total_amount,
           amount_paid, balance_due, amount_in_words,
           notes, authorized_signatory_name, created_by, issued_at
         ) VALUES (
           $1::uuid, 'CREDIT_NOTE', $2, 'Issued',
           $3::uuid, $4::uuid, $5::uuid,
           $6, $7, $8, $9, $10,
           $11, $12, $13, $14, $15, $16,
           CURRENT_DATE, $17, $18::jsonb,
           $19, $20, $21, $22,
           $23, $24, $25, $26, $27,
           0, 0, $28,
           $29, $30, $31::uuid, NOW()
         )
         RETURNING *`,
        [
          tenantId,
          cnNumber,
          orig.customer_id,
          orig.agreement_id,
          orig.id,
          orig.seller_name,
          orig.seller_address,
          orig.seller_gstin,
          orig.seller_state_name,
          orig.seller_state_code,
          orig.customer_name,
          orig.customer_email,
          orig.customer_address,
          orig.customer_gstin,
          orig.place_of_supply,
          orig.customer_state_code,
          orig.is_intra_state,
          JSON.stringify(orig.line_items || []),
          orig.subtotal,
          orig.discount_total,
          orig.additional_charges,
          orig.taxable_value,
          orig.cgst_total,
          orig.sgst_total,
          orig.igst_total,
          orig.total_tax,
          orig.total_amount,
          orig.amount_in_words,
          reason?.trim() || `Credit note against ${orig.invoice_number}`,
          orig.authorized_signatory_name,
          user.id,
        ],
      );
      return ins.rows[0];
    });
  }

  async recordPayment(
    tenantId: string,
    user: { id: string },
    invoiceId: string,
    dto: RecordInvoicePaymentDto,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const invRes = await client.query(
        `SELECT * FROM business_invoices WHERE id = $1::uuid AND tenant_id = $2::uuid FOR UPDATE`,
        [invoiceId, tenantId],
      );
      const inv = invRes.rows[0];
      if (!inv) throw new NotFoundException('Invoice not found.');
      if (inv.status === 'Cancelled') {
        throw new BadRequestException('Cannot record payment against a Cancelled invoice.');
      }

      let verified = false;
      if (dto.razorpay_payment_id) {
        verified = await this.verifyRazorpayReferenceInTx(client, tenantId, dto.razorpay_payment_id);
        if (!verified) {
          throw new BadRequestException(
            'Razorpay payment ID is not verified as PAYMENT_COMPLETED for this workspace.',
          );
        }
      }

      await client.query(
        `INSERT INTO business_invoice_payments (
           tenant_id, invoice_id, payment_reference, payment_method, transaction_id,
           razorpay_payment_id, amount, payment_date, verified, notes, created_by
         ) VALUES (
           $1::uuid, $2::uuid, $3, $4, $5,
           $6, $7, COALESCE($8::date, CURRENT_DATE), $9, $10, $11::uuid
         )`,
        [
          tenantId,
          inv.id,
          dto.payment_reference.trim(),
          dto.payment_method.trim(),
          dto.transaction_id?.trim() || null,
          dto.razorpay_payment_id?.trim() || null,
          round2(dto.amount),
          dto.payment_date || null,
          verified,
          dto.notes?.trim() || null,
          user.id,
        ],
      );

      const nextPaid = round2(Number(inv.amount_paid || 0) + round2(dto.amount));
      const total = round2(Number(inv.total_amount || 0));
      const nextBalance = round2(Math.max(0, total - nextPaid));
      const nextStatus = nextBalance <= 0 && verified ? 'Paid' : nextPaid > 0 ? 'Partially Paid' : inv.status;

      const upd = await client.query(
        `UPDATE business_invoices
         SET amount_paid = $3,
             balance_due = $4,
             status = $5,
             payment_reference = COALESCE($6, payment_reference),
             payment_method = COALESCE($7, payment_method),
             transaction_id = COALESCE($8, transaction_id),
             payment_verified = (payment_verified OR $9),
             issued_at = COALESCE(issued_at, NOW()),
             updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING *`,
        [
          inv.id,
          tenantId,
          nextPaid,
          nextBalance,
          nextStatus,
          dto.payment_reference.trim(),
          dto.payment_method.trim(),
          dto.transaction_id?.trim() || null,
          verified,
        ],
      );
      return upd.rows[0];
    });
  }

  async generatePdfBuffer(tenantId: string, invoiceId: string): Promise<{ fileName: string; buffer: Buffer }> {
    const invoice = await this.getInvoiceById(tenantId, invoiceId);
    const buffer = await this.pdfService.generateInvoicePdf(invoice);
    const safeNo = String(invoice.invoice_number || invoice.id).replace(/[^a-zA-Z0-9_-]+/g, '_');
    return {
      fileName: `${safeNo}.pdf`,
      buffer,
    };
  }

  async createShareLink(tenantId: string, invoiceId: string, originUrl: string) {
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000);

    const inv = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE business_invoices
         SET share_token_hash = $3, share_expires_at = $4::timestamptz, updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING *`,
        [invoiceId, tenantId, tokenHash, expiresAt],
      );
      if (res.rows.length === 0) throw new NotFoundException('Invoice not found.');
      return res.rows[0];
    });

    const cleanOrigin = (originUrl || process.env.FRONTEND_URL || 'https://www.gsign.in').replace(/\/+$/, '');
    return {
      invoice_id: inv.id,
      invoice_number: inv.invoice_number,
      share_url: `${cleanOrigin}/?invoice_share=${rawToken}`,
      expires_at: expiresAt.toISOString(),
    };
  }

  async revokeShareLink(tenantId: string, invoiceId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE business_invoices
         SET share_token_hash = NULL, share_expires_at = NULL, updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING id, invoice_number`,
        [invoiceId, tenantId],
      );
      if (res.rows.length === 0) throw new NotFoundException('Invoice not found.');
      return { revoked: true, ...res.rows[0] };
    });
  }

  async shareViaEmail(tenantId: string, invoiceId: string, dto: ShareInvoiceEmailDto, originUrl: string) {
    const invoice = await this.getInvoiceById(tenantId, invoiceId);
    const share = await this.createShareLink(tenantId, invoiceId, originUrl);
    if (!this.emailService) {
      throw new BadRequestException('Email service is unavailable.');
    }
    const kindLabel =
      invoice.invoice_kind === 'CREDIT_NOTE'
        ? 'Credit Note'
        : invoice.invoice_kind === 'PAYMENT_RECEIPT'
          ? 'Payment Receipt'
          : 'GST Tax Invoice';
    const delivery = await this.emailService.sendNotification({
      template: 'business_invoice_shared',
      to: dto.recipient_email,
      tenantId,
      idempotencyKey: `invoice_share:${invoice.id}:${dto.recipient_email.toLowerCase()}:${Date.now()}`,
      payload: {
        recipientName: dto.recipient_name || invoice.customer_name || 'Customer',
        sellerName: invoice.seller_name,
        invoiceKindLabel: kindLabel,
        invoiceNumber: invoice.invoice_number,
        totalAmountInr: Number(invoice.total_amount || 0),
        balanceDueInr: Number(invoice.balance_due || 0),
        shareUrl: share.share_url,
        message: dto.message,
      },
      safeMetadata: { invoice_number: invoice.invoice_number, invoice_kind: invoice.invoice_kind },
    });
    return {
      shared: true,
      share_url: share.share_url,
      email_delivery: delivery,
    };
  }

  async getPublicSharedInvoice(rawToken: string) {
    const tokenHash = this.hashToken(rawToken || '');
    const row = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT id, invoice_kind, invoice_number, status, seller_name, seller_address, seller_gstin,
                seller_state_name, seller_state_code, customer_name, customer_address, customer_gstin,
                place_of_supply, customer_state_code, invoice_date, due_date, is_intra_state,
                line_items, subtotal, discount_total, additional_charges, taxable_value,
                cgst_total, sgst_total, igst_total, total_tax, total_amount, amount_paid,
                balance_due, amount_in_words, bank_details, terms_and_conditions,
                authorized_signatory_name, payment_reference, payment_method, payment_date,
                payment_verified, share_expires_at
         FROM business_invoices
         WHERE share_token_hash = $1
         LIMIT 1`,
        [tokenHash],
      );
      return res.rows[0] || null;
    });
    if (!row) throw new NotFoundException('Shared invoice link not found.');
    if (row.share_expires_at && new Date(row.share_expires_at).getTime() < Date.now()) {
      throw new ForbiddenException('Shared invoice link has expired.');
    }
    return row;
  }

  async getPublicSharedInvoicePdf(rawToken: string): Promise<{ fileName: string; buffer: Buffer }> {
    const inv = await this.getPublicSharedInvoice(rawToken);
    const buffer = await this.pdfService.generateInvoicePdf(inv);
    const safeNo = String(inv.invoice_number || inv.id).replace(/[^a-zA-Z0-9_-]+/g, '_');
    return { fileName: `${safeNo}.pdf`, buffer };
  }

  async getGstSummary(tenantId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT invoice_kind, status, taxable_value, cgst_total, sgst_total, igst_total,
                total_tax, total_amount, amount_paid, balance_due, line_items
         FROM business_invoices
         WHERE tenant_id = $1::uuid AND status <> 'Cancelled'`,
        [tenantId],
      );

      let gstTaxable = 0;
      let cgst = 0;
      let sgst = 0;
      let igst = 0;
      let gstTotal = 0;
      let collected = 0;
      let outstanding = 0;
      let creditNotesTotal = 0;
      let receiptTotal = 0;
      const byRate: Record<string, { rate: number; taxable: number; tax: number }> = {};

      for (const row of res.rows) {
        if (row.invoice_kind === 'GST_TAX_INVOICE') {
          gstTaxable = round2(gstTaxable + Number(row.taxable_value || 0));
          cgst = round2(cgst + Number(row.cgst_total || 0));
          sgst = round2(sgst + Number(row.sgst_total || 0));
          igst = round2(igst + Number(row.igst_total || 0));
          gstTotal = round2(gstTotal + Number(row.total_amount || 0));
          collected = round2(collected + Number(row.amount_paid || 0));
          outstanding = round2(outstanding + Number(row.balance_due || 0));

          const items: any[] = Array.isArray(row.line_items) ? row.line_items : [];
          for (const it of items) {
            const rateKey = String(Number(it.gst_rate || 0));
            if (!byRate[rateKey]) {
              byRate[rateKey] = { rate: Number(it.gst_rate || 0), taxable: 0, tax: 0 };
            }
            byRate[rateKey].taxable = round2(byRate[rateKey].taxable + Number(it.taxable_value || 0));
            byRate[rateKey].tax = round2(byRate[rateKey].tax + Number(it.total_tax || 0));
          }
        } else if (row.invoice_kind === 'CREDIT_NOTE') {
          creditNotesTotal = round2(creditNotesTotal + Number(row.total_amount || 0));
        } else if (row.invoice_kind === 'PAYMENT_RECEIPT') {
          receiptTotal = round2(receiptTotal + Number(row.amount_paid || row.total_amount || 0));
        }
      }

      return {
        gst_tax_invoices_count: res.rows.filter((r) => r.invoice_kind === 'GST_TAX_INVOICE').length,
        credit_notes_count: res.rows.filter((r) => r.invoice_kind === 'CREDIT_NOTE').length,
        payment_receipts_count: res.rows.filter((r) => r.invoice_kind === 'PAYMENT_RECEIPT').length,
        taxable_value: gstTaxable,
        cgst_total: cgst,
        sgst_total: sgst,
        igst_total: igst,
        total_tax: round2(cgst + sgst + igst),
        gross_invoiced: gstTotal,
        amount_collected: collected,
        balance_outstanding: outstanding,
        credit_notes_total: creditNotesTotal,
        payment_receipts_total: receiptTotal,
        rate_breakdown: Object.values(byRate).sort((a, b) => a.rate - b.rate),
      };
    });
  }
}
