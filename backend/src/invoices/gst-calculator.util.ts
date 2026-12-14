export interface InvoiceLineItemInput {
  description: string;
  hsn_sac_code?: string;
  quantity: number;
  unit_price: number;
  discount_amount?: number;
  gst_rate: number; // Configurable percentage, e.g. 0, 5, 12, 18, 28
}

export interface ComputedInvoiceLineItem extends InvoiceLineItemInput {
  line_subtotal: number;
  discount_amount: number;
  taxable_value: number;
  cgst_rate: number;
  sgst_rate: number;
  igst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_tax: number;
  total_amount: number;
}

export interface ComputedInvoiceTotals {
  is_intra_state: boolean;
  line_items: ComputedInvoiceLineItem[];
  subtotal: number;
  discount_total: number;
  additional_charges: number;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  total_tax: number;
  total_amount: number;
  amount_in_words: string;
}

export function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function isIntraStateTransaction(
  sellerStateCode?: string | null,
  customerStateCode?: string | null,
  sellerStateName?: string | null,
  placeOfSupply?: string | null,
): boolean {
  const sCode = String(sellerStateCode || '').trim().toUpperCase();
  const cCode = String(customerStateCode || '').trim().toUpperCase();
  if (sCode && cCode) {
    return sCode === cCode;
  }
  const sName = String(sellerStateName || '').trim().toLowerCase();
  const pos = String(placeOfSupply || '').trim().toLowerCase();
  if (sName && pos) {
    return sName === pos;
  }
  return true;
}

export function calculateGstInvoiceTotals(params: {
  items: InvoiceLineItemInput[];
  isIntraState: boolean;
  invoiceDiscount?: number;
  additionalCharges?: number;
}): ComputedInvoiceTotals {
  const items = Array.isArray(params.items) ? params.items : [];
  let subtotal = 0;
  let lineDiscountTotal = 0;
  let taxableSum = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const computedItems: ComputedInvoiceLineItem[] = items.map((raw) => {
    const qty = Math.max(0, Number(raw.quantity) || 0);
    const unitPrice = Math.max(0, Number(raw.unit_price) || 0);
    const lineSubtotal = round2(qty * unitPrice);
    const discount = Math.min(lineSubtotal, Math.max(0, Number(raw.discount_amount) || 0));
    const taxable = round2(Math.max(0, lineSubtotal - discount));
    const gstRate = Math.min(100, Math.max(0, Number(raw.gst_rate) || 0));

    let cgstRate = 0;
    let sgstRate = 0;
    let igstRate = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (params.isIntraState) {
      cgstRate = round2(gstRate / 2);
      sgstRate = round2(gstRate / 2);
      cgstAmount = round2((taxable * cgstRate) / 100);
      sgstAmount = round2((taxable * sgstRate) / 100);
    } else {
      igstRate = gstRate;
      igstAmount = round2((taxable * igstRate) / 100);
    }

    const totalTax = round2(cgstAmount + sgstAmount + igstAmount);
    const lineTotal = round2(taxable + totalTax);

    subtotal = round2(subtotal + lineSubtotal);
    lineDiscountTotal = round2(lineDiscountTotal + discount);
    taxableSum = round2(taxableSum + taxable);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    igstTotal = round2(igstTotal + igstAmount);

    return {
      description: String(raw.description || '').trim(),
      hsn_sac_code: raw.hsn_sac_code ? String(raw.hsn_sac_code).trim() : '',
      quantity: qty,
      unit_price: unitPrice,
      discount_amount: discount,
      gst_rate: gstRate,
      line_subtotal: lineSubtotal,
      taxable_value: taxable,
      cgst_rate: cgstRate,
      sgst_rate: sgstRate,
      igst_rate: igstRate,
      cgst_amount: cgstAmount,
      sgst_amount: sgstAmount,
      igst_amount: igstAmount,
      total_tax: totalTax,
      total_amount: lineTotal,
    };
  });

  const invoiceDiscount = Math.min(taxableSum, Math.max(0, round2(params.invoiceDiscount || 0)));
  const additionalCharges = Math.max(0, round2(params.additionalCharges || 0));
  const discountTotal = round2(lineDiscountTotal + invoiceDiscount);
  const discountFactor = taxableSum > 0 && invoiceDiscount > 0 ? (taxableSum - invoiceDiscount) / taxableSum : 1;
  const adjustedCgst = round2(cgstTotal * discountFactor);
  const adjustedSgst = round2(sgstTotal * discountFactor);
  const adjustedIgst = round2(igstTotal * discountFactor);
  const netTaxable = round2(Math.max(0, taxableSum - invoiceDiscount + additionalCharges));
  const totalTax = round2(adjustedCgst + adjustedSgst + adjustedIgst);
  const totalAmount = round2(netTaxable + totalTax);

  return {
    is_intra_state: params.isIntraState,
    line_items: computedItems,
    subtotal,
    discount_total: discountTotal,
    additional_charges: additionalCharges,
    taxable_value: netTaxable,
    cgst_total: adjustedCgst,
    sgst_total: adjustedSgst,
    igst_total: adjustedIgst,
    total_tax: totalTax,
    total_amount: totalAmount,
    amount_in_words: amountToWordsInr(totalAmount),
  };
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10_000_000);
  num %= 10_000_000;
  const lakh = Math.floor(num / 100_000);
  num %= 100_000;
  const thousand = Math.floor(num / 1_000);
  num %= 1_000;
  const hundred = Math.floor(num / 100);
  const rest = num % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));

  return parts.join(' ').trim();
}

export function amountToWordsInr(amount: number): string {
  const safe = round2(Math.max(0, Number(amount) || 0));
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);
  const rupeeWords = integerToIndianWords(rupees);
  if (paise > 0) {
    return `Rupees ${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `Rupees ${rupeeWords} Only`;
}

export function getFiscalYearLabel(dateInput?: string | Date): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  const validDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const month = validDate.getUTCMonth(); // 0 = Jan, 3 = Apr
  const year = validDate.getUTCFullYear();
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}
