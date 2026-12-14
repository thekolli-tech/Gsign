import { BadRequestException } from '@nestjs/common';
import {
  amountToWordsInr,
  calculateGstInvoiceTotals,
  isIntraStateTransaction,
} from './gst-calculator.util';
import { InvoicePdfService } from './invoice-pdf.service';
import { InvoicesService } from './invoices.service';

describe('GST Invoice Calculator & Invoicing Service', () => {
  it('computes intra-state CGST + SGST accurately with configurable GST rates', () => {
    expect(isIntraStateTransaction('36', '36', 'Telangana', 'Telangana')).toBe(true);
    const res = calculateGstInvoiceTotals({
      isIntraState: true,
      items: [
        { description: 'Consulting', hsn_sac_code: '9983', quantity: 2, unit_price: 5000, discount_amount: 500, gst_rate: 18 },
        { description: 'Hardware Kit', hsn_sac_code: '8471', quantity: 1, unit_price: 2000, discount_amount: 0, gst_rate: 12 },
      ],
    });

    // Item 1 taxable = 9500 -> 9% CGST (855) + 9% SGST (855)
    // Item 2 taxable = 2000 -> 6% CGST (120) + 6% SGST (120)
    expect(res.taxable_value).toBe(11500);
    expect(res.cgst_total).toBe(975);
    expect(res.sgst_total).toBe(975);
    expect(res.igst_total).toBe(0);
    expect(res.total_tax).toBe(1950);
    expect(res.total_amount).toBe(13450);
    expect(res.amount_in_words).toContain('Thirteen Thousand Four Hundred Fifty');
  });

  it('computes inter-state IGST accurately and converts paise into words', () => {
    expect(isIntraStateTransaction('36', '27', 'Telangana', 'Maharashtra')).toBe(false);
    const res = calculateGstInvoiceTotals({
      isIntraState: false,
      items: [
        { description: 'Enterprise License', hsn_sac_code: '998314', quantity: 1, unit_price: 10000, gst_rate: 18 },
      ],
      additionalCharges: 500,
    });
    expect(res.cgst_total).toBe(0);
    expect(res.sgst_total).toBe(0);
    expect(res.igst_total).toBe(1800);
    expect(res.total_amount).toBe(12300);
    expect(amountToWordsInr(1234.5)).toBe('Rupees One Thousand Two Hundred Thirty Four and Fifty Paise Only');
  });

  it('generates sequential invoice numbers, rejects unverified Razorpay payment IDs, and builds PDF', async () => {
    let seq = 0;
    const mockDb: any = {
      executeWithTenantContext: jest.fn(async (_tenantId: string, fn: (client: any) => Promise<any>) => {
        const client = {
          query: jest.fn(async (sql: string, params: any[]) => {
            if (sql.includes('INSERT INTO invoice_sequences')) {
              seq += 1;
              return { rows: [{ last_number: seq }] };
            }
            if (sql.includes('FROM payments')) {
              // Simulate unverified Razorpay ID when pay_unverified is passed
              if (params[1] === 'pay_verified_123') {
                return { rows: [{ id: 'p-1', status: 'PAYMENT_COMPLETED' }] };
              }
              return { rows: [] };
            }
            if (sql.includes('INSERT INTO business_invoices')) {
              return {
                rows: [
                  {
                    id: 'inv-uuid-1',
                    invoice_kind: params[1],
                    invoice_number: params[2],
                    status: params[3],
                    seller_name: params[7],
                    customer_name: params[12],
                    is_intra_state: params[20],
                    line_items: JSON.parse(params[21]),
                    subtotal: params[22],
                    discount_total: params[23],
                    additional_charges: params[24],
                    taxable_value: params[25],
                    cgst_total: params[26],
                    sgst_total: params[27],
                    igst_total: params[28],
                    total_tax: params[29],
                    total_amount: params[30],
                    amount_paid: params[31],
                    balance_due: params[32],
                    amount_in_words: params[33],
                    payment_verified: params[42],
                  },
                ],
              };
            }
            return { rows: [] };
          }),
        };
        return fn(client);
      }),
    };

    const pdfService = new InvoicePdfService();
    const svc = new InvoicesService(mockDb, pdfService);

    const inv = await svc.createInvoice('tenant-1', { id: 'user-1' }, {
      invoice_kind: 'GST_TAX_INVOICE',
      issue_immediately: true,
      seller_name: 'Genemax IT Solutions',
      seller_state_code: '36',
      customer_name: 'Acme Corp',
      customer_state_code: '36',
      line_items: [{ description: 'SaaS Subscription Consulting', quantity: 1, unit_price: 1000, gst_rate: 18 }],
    });
    expect(inv.invoice_number).toMatch(/^INV\/\d{4}-\d{2}\/0001$/);
    expect(inv.status).toBe('Issued');
    expect(inv.cgst_total).toBe(90);
    expect(inv.sgst_total).toBe(90);

    await expect(
      svc.createInvoice('tenant-1', { id: 'user-1' }, {
        invoice_kind: 'PAYMENT_RECEIPT',
        seller_name: 'Genemax IT Solutions',
        customer_name: 'Acme Corp',
        razorpay_payment_id: 'pay_unverified_999',
        line_items: [{ description: 'Retainer', quantity: 1, unit_price: 5000, gst_rate: 0 }],
      }),
    ).rejects.toThrow(BadRequestException);

    const pdfBuf = await pdfService.generateInvoicePdf(inv);
    expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});
