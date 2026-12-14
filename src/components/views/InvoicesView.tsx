import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  FileCheck2,
  FilePlus2,
  FileText,
  IndianRupee,
  Mail,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { GlassPageHeader } from '../ui/GlassPrimitives';

type InvoicesTab =
  | 'gst_invoices'
  | 'payment_invoices'
  | 'create'
  | 'history'
  | 'customers'
  | 'gst_reports';

interface LineItemDraft {
  description: string;
  hsn_sac_code: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  gst_rate: number;
}

const INDIAN_STATE_CODES: Array<{ code: string; name: string }> = [
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '29', name: 'Karnataka' },
  { code: '27', name: 'Maharashtra' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '07', name: 'Delhi' },
  { code: '24', name: 'Gujarat' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '19', name: 'West Bengal' },
  { code: '08', name: 'Rajasthan' },
  { code: '32', name: 'Kerala' },
  { code: '06', name: 'Haryana' },
];

export const InvoicesView: React.FC = () => {
  const { currentUser, agreements, addToast } = useApp();
  const [tab, setTab] = useState<InvoicesTab>('gst_invoices');
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [gstSummary, setGstSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Create form state
  const [invoiceKind, setInvoiceKind] = useState<'GST_TAX_INVOICE' | 'PAYMENT_RECEIPT'>('GST_TAX_INVOICE');
  const [issueImmediately, setIssueImmediately] = useState(true);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [agreementId, setAgreementId] = useState('');
  const [sellerName, setSellerName] = useState(currentUser?.tenantName || '');
  const [sellerAddress, setSellerAddress] = useState('');
  const [sellerGstin, setSellerGstin] = useState('');
  const [sellerStateName, setSellerStateName] = useState('Telangana');
  const [sellerStateCode, setSellerStateCode] = useState('36');

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState('Telangana');
  const [customerStateCode, setCustomerStateCode] = useState('36');

  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [invoiceDiscount, setInvoiceDiscount] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [terms, setTerms] = useState('Payment due within 15 days from invoice date.');
  const [signatory, setSignatory] = useState(currentUser?.fullName || '');

  // Payment receipt fields
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [transactionId, setTransactionId] = useState('');
  const [razorpayPaymentId, setRazorpayPaymentId] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountPaidInput, setAmountPaidInput] = useState<string>('');

  const [lineItems, setLineItems] = useState<LineItemDraft[]>([
    { description: 'Professional Services', hsn_sac_code: '998314', quantity: 1, unit_price: 10000, discount_amount: 0, gst_rate: 18 },
  ]);
  const [saving, setSaving] = useState(false);

  // Customer modal/form state
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custGstin, setCustGstin] = useState('');
  const [custStateCode, setCustStateCode] = useState('36');
  const [custStateName, setCustStateName] = useState('Telangana');

  // Record payment inline modal
  const [payModalInvoice, setPayModalInvoice] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payTxId, setPayTxId] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invData, custData, summaryData] = await Promise.all([
        api.listBusinessInvoices({ search: searchQuery || undefined, status: statusFilter || undefined }),
        api.listInvoiceCustomers(),
        api.getGstSummary(),
      ]);
      setInvoices(Array.isArray(invData) ? invData : []);
      setCustomers(Array.isArray(custData) ? custData : []);
      setGstSummary(summaryData || null);
    } catch (err: any) {
      addToast('Load Failed', err?.message || 'Could not load invoicing data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const isIntraState = useMemo(() => {
    if (sellerStateCode && customerStateCode) {
      return sellerStateCode.trim().toUpperCase() === customerStateCode.trim().toUpperCase();
    }
    return sellerStateName.trim().toLowerCase() === placeOfSupply.trim().toLowerCase();
  }, [sellerStateCode, customerStateCode, sellerStateName, placeOfSupply]);

  const previewTotals = useMemo(() => {
    let subtotal = 0;
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    for (const item of lineItems) {
      const lineSub = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
      const disc = Math.min(lineSub, Math.max(0, Number(item.discount_amount) || 0));
      const lineTaxable = Math.max(0, lineSub - disc);
      const rate = Math.max(0, Number(item.gst_rate) || 0);
      subtotal += lineSub;
      taxable += lineTaxable;
      if (isIntraState) {
        cgst += (lineTaxable * (rate / 2)) / 100;
        sgst += (lineTaxable * (rate / 2)) / 100;
      } else {
        igst += (lineTaxable * rate) / 100;
      }
    }
    const netTaxable = Math.max(0, taxable - (Number(invoiceDiscount) || 0) + (Number(additionalCharges) || 0));
    const totalTax = cgst + sgst + igst;
    const total = netTaxable + totalTax;
    return { subtotal, netTaxable, cgst, sgst, igst, totalTax, total };
  }, [lineItems, isIntraState, invoiceDiscount, additionalCharges]);

  const handleSelectSavedCustomer = (id: string) => {
    setSelectedCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name || '');
      setCustomerEmail(found.email || '');
      setCustomerAddress(found.billing_address || '');
      setCustomerGstin(found.gstin || '');
      setPlaceOfSupply(found.state_name || '');
      setCustomerStateCode(found.state_code || '');
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellerName.trim() || !customerName.trim()) {
      addToast('Validation Error', 'Seller name and customer name are required.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const created = await api.createBusinessInvoice({
        invoice_kind: invoiceKind,
        issue_immediately: issueImmediately,
        customer_id: selectedCustomerId || undefined,
        agreement_id: agreementId || undefined,
        seller_name: sellerName.trim(),
        seller_address: sellerAddress.trim(),
        seller_gstin: sellerGstin.trim(),
        seller_state_name: sellerStateName.trim(),
        seller_state_code: sellerStateCode.trim(),
        customer_name: customerName.trim(),
        customer_email: customerEmail.trim() || undefined,
        customer_address: customerAddress.trim(),
        customer_gstin: customerGstin.trim(),
        place_of_supply: placeOfSupply.trim(),
        customer_state_code: customerStateCode.trim(),
        invoice_date: invoiceDate,
        due_date: dueDate || undefined,
        line_items: lineItems,
        invoice_discount: Number(invoiceDiscount) || 0,
        additional_charges: Number(additionalCharges) || 0,
        bank_details:
          bankName || accountNumber || ifscCode || upiId
            ? { bank_name: bankName, account_number: accountNumber, ifsc_code: ifscCode, upi_id: upiId }
            : undefined,
        terms_and_conditions: terms,
        authorized_signatory_name: signatory,
        payment_reference: invoiceKind === 'PAYMENT_RECEIPT' ? paymentReference : undefined,
        payment_method: invoiceKind === 'PAYMENT_RECEIPT' ? paymentMethod : undefined,
        transaction_id: invoiceKind === 'PAYMENT_RECEIPT' ? transactionId : undefined,
        razorpay_payment_id:
          invoiceKind === 'PAYMENT_RECEIPT' && razorpayPaymentId.trim()
            ? razorpayPaymentId.trim()
            : undefined,
        payment_date: invoiceKind === 'PAYMENT_RECEIPT' ? paymentDate : undefined,
        amount_paid:
          invoiceKind === 'PAYMENT_RECEIPT' && amountPaidInput
            ? Number(amountPaidInput)
            : undefined,
      });
      addToast('Created', `${created.invoice_number} created successfully.`, 'success');
      await loadAll();
      setTab(invoiceKind === 'PAYMENT_RECEIPT' ? 'payment_invoices' : 'gst_invoices');
    } catch (err: any) {
      addToast('Creation Failed', err?.message || 'Could not create invoice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) return;
    try {
      await api.createInvoiceCustomer({
        name: custName,
        email: custEmail || undefined,
        phone: custPhone || undefined,
        billing_address: custAddress || undefined,
        gstin: custGstin || undefined,
        state_name: custStateName || undefined,
        state_code: custStateCode || undefined,
      });
      setCustName('');
      setCustEmail('');
      setCustPhone('');
      setCustAddress('');
      setCustGstin('');
      addToast('Customer Saved', 'Customer added to directory.', 'success');
      await loadAll();
    } catch (err: any) {
      addToast('Error', err?.message || 'Failed to save customer.', 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalInvoice) return;
    try {
      await api.recordBusinessInvoicePayment(payModalInvoice.id, {
        amount: Number(payAmount),
        payment_method: payMethod,
        payment_reference: payRef,
        transaction_id: payTxId || undefined,
      });
      addToast('Payment Recorded', `Payment logged for ${payModalInvoice.invoice_number}.`, 'success');
      setPayModalInvoice(null);
      setPayAmount('');
      setPayRef('');
      setPayTxId('');
      await loadAll();
    } catch (err: any) {
      addToast('Payment Error', err?.message || 'Could not record payment.', 'error');
    }
  };

  const gstInvoices = useMemo(
    () => invoices.filter((i) => i.invoice_kind === 'GST_TAX_INVOICE' || i.invoice_kind === 'CREDIT_NOTE'),
    [invoices],
  );
  const paymentReceipts = useMemo(
    () => invoices.filter((i) => i.invoice_kind === 'PAYMENT_RECEIPT'),
    [invoices],
  );

  const renderInvoiceRows = (rows: any[]) => (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
          <tr>
            <th className="py-3 px-4">Number</th>
            <th className="py-3 px-4">Type</th>
            <th className="py-3 px-4">Customer</th>
            <th className="py-3 px-4">Date</th>
            <th className="py-3 px-4">Total (INR)</th>
            <th className="py-3 px-4">Balance</th>
            <th className="py-3 px-4">Status</th>
            <th className="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={8} className="py-10 text-center text-slate-400">
                No records found. Use &ldquo;Create Invoice&rdquo; to generate one.
              </td>
            </tr>
          ) : (
            rows.map((inv) => (
              <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{inv.invoice_number}</td>
                <td className="py-3 px-4 text-slate-500">
                  {inv.invoice_kind === 'CREDIT_NOTE'
                    ? 'Credit Note'
                    : inv.invoice_kind === 'PAYMENT_RECEIPT'
                      ? 'Payment Receipt'
                      : 'GST Tax Invoice'}
                </td>
                <td className="py-3 px-4">
                  <div className="font-medium text-slate-800 dark:text-slate-200">{inv.customer_name}</div>
                  {inv.customer_gstin && <div className="text-[10px] text-slate-400">GSTIN: {inv.customer_gstin}</div>}
                </td>
                <td className="py-3 px-4 text-slate-500">{String(inv.invoice_date || '').slice(0, 10)}</td>
                <td className="py-3 px-4 font-semibold">₹{Number(inv.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                  ₹{Number(inv.balance_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 px-4">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      inv.status === 'Paid'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : inv.status === 'Cancelled'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : inv.status === 'Draft'
                            ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {inv.status}
                  </span>
                </td>
                <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                  <a
                    href={api.getBusinessInvoicePdfUrl(inv.id)}
                    target="_blank"
                    rel="noreferrer"
                    title="Download PDF"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download size={12} /> PDF
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.shareBusinessInvoice(inv.id);
                      await navigator.clipboard?.writeText(res.share_url).catch(() => {});
                      addToast('Share Link Copied', res.share_url, 'success');
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Share2 size={12} /> Share
                  </button>
                  {inv.customer_email && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.shareBusinessInvoiceEmail(inv.id, {
                          recipient_email: inv.customer_email,
                          recipient_name: inv.customer_name,
                        });
                        addToast('Emailed', `Sent ${inv.invoice_number} to ${inv.customer_email}.`, 'success');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Mail size={12} /> Email
                    </button>
                  )}
                  {inv.status === 'Draft' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.finalizeBusinessInvoice(inv.id);
                        addToast('Finalized', `${inv.invoice_number} issued.`, 'success');
                        await loadAll();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-brand-600 text-white"
                    >
                      <CheckCircle2 size={12} /> Issue
                    </button>
                  )}
                  {inv.invoice_kind === 'GST_TAX_INVOICE' &&
                    inv.status !== 'Cancelled' &&
                    inv.status !== 'Paid' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayModalInvoice(inv);
                          setPayAmount(String(inv.balance_due || inv.total_amount || ''));
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white"
                      >
                        <IndianRupee size={12} /> Pay
                      </button>
                    )}
                  {inv.invoice_kind === 'GST_TAX_INVOICE' &&
                    inv.status !== 'Draft' &&
                    inv.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const cn = await api.issueInvoiceCreditNote(inv.id, 'Customer adjustment / cancellation');
                          addToast('Credit Note Issued', cn.invoice_number, 'success');
                          await loadAll();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-300 text-amber-700 dark:text-amber-300"
                      >
                        Credit Note
                      </button>
                    )}
                  {inv.status !== 'Paid' && inv.status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.cancelBusinessInvoice(inv.id);
                        addToast('Cancelled', `${inv.invoice_number} cancelled.`, 'info');
                        await loadAll();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 text-rose-600"
                    >
                      <Ban size={12} />
                    </button>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      <GlassPageHeader
        title="Invoices & GST Billing"
        subtitle="Generate GST-compliant tax invoices, customer payment receipts, credit notes, and GST summaries"
        icon={<Receipt size={20} />}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setTab('create')}
              className="px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus size={14} /> Create Invoice
            </button>
          </div>
        }
      />

      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-2.5 text-[11px] text-amber-800 dark:text-amber-200">
        Generates standard business GST Tax Invoices and Payment Receipts with configurable tax rates and sequential numbering. Government NIC/IRP e-Invoicing (IRN &amp; signed IRP QR) is not included unless registered separately with a GST Suvidha Provider.
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {(
          [
            { id: 'gst_invoices', label: `GST Invoices (${gstInvoices.length})`, icon: <FileText size={14} /> },
            { id: 'payment_invoices', label: `Payment Invoices (${paymentReceipts.length})`, icon: <FileCheck2 size={14} /> },
            { id: 'create', label: 'Create Invoice', icon: <FilePlus2 size={14} /> },
            { id: 'history', label: `Invoice History (${invoices.length})`, icon: <Receipt size={14} /> },
            { id: 'customers', label: `Customers (${customers.length})`, icon: <Users size={14} /> },
            { id: 'gst_reports', label: 'GST Reports', icon: <IndianRupee size={14} /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === item.id
                ? 'bg-brand-600 text-white'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* Search / Filter bar for list tabs */}
      {(tab === 'gst_invoices' || tab === 'payment_invoices' || tab === 'history') && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search invoice number, customer name, or GSTIN..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Issued">Issued</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Paid">Paid</option>
            <option value="Overdue">Overdue</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      )}

      {tab === 'gst_invoices' && renderInvoiceRows(gstInvoices)}
      {tab === 'payment_invoices' && renderInvoiceRows(paymentReceipts)}
      {tab === 'history' && renderInvoiceRows(invoices)}

      {/* CREATE INVOICE / PAYMENT RECEIPT */}
      {tab === 'create' && (
        <form onSubmit={handleCreateInvoice} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setInvoiceKind('GST_TAX_INVOICE')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  invoiceKind === 'GST_TAX_INVOICE' ? 'bg-brand-600 text-white' : 'border border-slate-200 dark:border-slate-700'
                }`}
              >
                GST Tax Invoice
              </button>
              <button
                type="button"
                onClick={() => setInvoiceKind('PAYMENT_RECEIPT')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  invoiceKind === 'PAYMENT_RECEIPT' ? 'bg-brand-600 text-white' : 'border border-slate-200 dark:border-slate-700'
                }`}
              >
                Payment Invoice / Receipt
              </button>
            </div>
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800">
              {isIntraState ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Seller Details</div>
              <input value={sellerName} onChange={(e) => setSellerName(e.target.value)} placeholder="Seller Business Name *" required className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <input value={sellerGstin} onChange={(e) => setSellerGstin(e.target.value)} placeholder="Seller GSTIN (e.g. 36ABCDE1234F1Z5)" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <textarea value={sellerAddress} onChange={(e) => setSellerAddress(e.target.value)} placeholder="Seller Billing Address" rows={2} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={sellerStateCode}
                  onChange={(e) => {
                    const st = INDIAN_STATE_CODES.find((s) => s.code === e.target.value);
                    setSellerStateCode(e.target.value);
                    if (st) setSellerStateName(st.name);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {INDIAN_STATE_CODES.map((s) => (
                    <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
                  ))}
                </select>
                <input value={sellerStateName} onChange={(e) => setSellerStateName(e.target.value)} placeholder="Seller State" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
            </div>

            <div className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Customer Details</span>
                <select value={selectedCustomerId} onChange={(e) => handleSelectSavedCustomer(e.target.value)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]">
                  <option value="">Select Saved Customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer Name *" required className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <div className="grid grid-cols-2 gap-2">
                <input value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="Customer Email" type="email" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input value={customerGstin} onChange={(e) => setCustomerGstin(e.target.value)} placeholder="Customer GSTIN (optional)" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <textarea value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} placeholder="Customer Billing Address" rows={2} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={customerStateCode}
                  onChange={(e) => {
                    const st = INDIAN_STATE_CODES.find((s) => s.code === e.target.value);
                    setCustomerStateCode(e.target.value);
                    if (st) setPlaceOfSupply(st.name);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {INDIAN_STATE_CODES.map((s) => (
                    <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
                  ))}
                </select>
                <input value={placeOfSupply} onChange={(e) => setPlaceOfSupply(e.target.value)} placeholder="Place of Supply" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
            </div>
          </div>

          {/* Dates & Agreement Link */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500">Invoice Date</span>
              <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Due Date</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Related Agreement (optional)</span>
              <select value={agreementId} onChange={(e) => setAgreementId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <option value="">None</option>
                {agreements.map((ag: any) => (
                  <option key={ag.uuid || ag.id} value={ag.uuid || ''}>{ag.id} — {ag.recipientName}</option>
                ))}
              </select>
            </label>
          </div>

          {/* Payment Receipt Specific Fields */}
          {invoiceKind === 'PAYMENT_RECEIPT' && (
            <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-3 text-xs">
              <div className="font-semibold text-blue-900 dark:text-blue-200">Payment Receipt Details</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="Payment Reference *" required className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
                  <option value="Razorpay">Razorpay</option>
                  <option value="Card">Card</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                </select>
                <input value={transactionId} onChange={(e) => setTransactionId(e.target.value)} placeholder="Transaction ID (verified)" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input value={razorpayPaymentId} onChange={(e) => setRazorpayPaymentId(e.target.value)} placeholder="Razorpay Payment ID (optional)" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input type="number" step="0.01" value={amountPaidInput} onChange={(e) => setAmountPaidInput(e.target.value)} placeholder="Amount Paid (default full total)" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
            </div>
          )}

          {/* Line Items */}
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Line Items (Configurable GST Rates)</span>
              <button
                type="button"
                onClick={() => setLineItems((prev) => [...prev, { description: '', hsn_sac_code: '', quantity: 1, unit_price: 0, discount_amount: 0, gst_rate: 18 }])}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1"
              >
                <Plus size={12} /> Add Item
              </button>
            </div>
            {lineItems.map((item, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center p-2 rounded-lg bg-slate-50 dark:bg-slate-950/40">
                <input
                  value={item.description}
                  onChange={(e) => setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)))}
                  placeholder="Item / Service Description"
                  required
                  className="col-span-2 sm:col-span-4 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  value={item.hsn_sac_code}
                  onChange={(e) => setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, hsn_sac_code: e.target.value } : it)))}
                  placeholder="HSN/SAC"
                  className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={item.quantity}
                  onChange={(e) => setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: Number(e.target.value) } : it)))}
                  placeholder="Qty"
                  className="sm:col-span-1 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.unit_price}
                  onChange={(e) => setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, unit_price: Number(e.target.value) } : it)))}
                  placeholder="Unit Price"
                  className="sm:col-span-2 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.discount_amount}
                  onChange={(e) => setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, discount_amount: Number(e.target.value) } : it)))}
                  placeholder="Disc"
                  className="sm:col-span-1 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <select
                  value={item.gst_rate}
                  onChange={(e) => setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, gst_rate: Number(e.target.value) } : it)))}
                  className="sm:col-span-1 px-1.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>{r}%</option>
                  ))}
                </select>
                {lineItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 text-rose-500 flex justify-center"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Discounts, Bank, Terms & Live Preview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-500">Additional Discount (₹)</span>
                  <input type="number" min={0} step="0.01" value={invoiceDiscount} onChange={(e) => setInvoiceDiscount(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Additional Charges (₹)</span>
                  <input type="number" min={0} step="0.01" value={additionalCharges} onChange={(e) => setAdditionalCharges(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Bank Name" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Account Number" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input value={ifscCode} onChange={(e) => setIfscCode(e.target.value)} placeholder="IFSC Code" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="UPI ID" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <input value={signatory} onChange={(e) => setSignatory(e.target.value)} placeholder="Authorized Signatory Name" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <textarea value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="Terms & Conditions" rows={2} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-sm">Calculated Summary</div>
              <div className="flex justify-between"><span>Subtotal</span><span>₹{previewTotals.subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Taxable Value</span><span>₹{previewTotals.netTaxable.toFixed(2)}</span></div>
              {isIntraState ? (
                <>
                  <div className="flex justify-between"><span>CGST</span><span>₹{previewTotals.cgst.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>SGST</span><span>₹{previewTotals.sgst.toFixed(2)}</span></div>
                </>
              ) : (
                <div className="flex justify-between"><span>IGST</span><span>₹{previewTotals.igst.toFixed(2)}</span></div>
              )}
              <div className="flex justify-between font-bold text-sm border-t border-slate-200 dark:border-slate-800 pt-2">
                <span>Final Payable</span>
                <span>₹{previewTotals.total.toFixed(2)}</span>
              </div>
              {invoiceKind === 'GST_TAX_INVOICE' && (
                <label className="flex items-center gap-2 pt-2">
                  <input type="checkbox" checked={issueImmediately} onChange={(e) => setIssueImmediately(e.target.checked)} />
                  <span>Issue / finalize immediately (uncheck to save as Draft)</span>
                </label>
              )}
              <button
                type="submit"
                disabled={saving}
                className="w-full mt-2 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold"
              >
                {saving ? 'Generating...' : invoiceKind === 'PAYMENT_RECEIPT' ? 'Generate Payment Receipt' : issueImmediately ? 'Issue GST Tax Invoice' : 'Save Draft Invoice'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* CUSTOMERS DIRECTORY */}
      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateCustomer} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <div className="font-semibold text-sm">Add Customer</div>
            <input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Customer / Company Name *" required className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <input value={custEmail} onChange={(e) => setCustEmail(e.target.value)} placeholder="Email" type="email" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <input value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="Phone" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <input value={custGstin} onChange={(e) => setCustGstin(e.target.value)} placeholder="GSTIN" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <textarea value={custAddress} onChange={(e) => setCustAddress(e.target.value)} placeholder="Billing Address" rows={2} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <select
              value={custStateCode}
              onChange={(e) => {
                const st = INDIAN_STATE_CODES.find((s) => s.code === e.target.value);
                setCustStateCode(e.target.value);
                if (st) setCustStateName(st.name);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {INDIAN_STATE_CODES.map((s) => (
                <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
              ))}
            </select>
            <button type="submit" className="w-full py-2 rounded-lg bg-brand-600 text-white font-semibold">
              Save Customer
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">GSTIN</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold">{c.name}</div>
                      <div className="text-[11px] text-slate-400">{c.email || c.phone || '-'}</div>
                    </td>
                    <td className="py-3 px-4">{c.gstin || '-'}</td>
                    <td className="py-3 px-4">{c.state_name} ({c.state_code})</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteInvoiceCustomer(c.id);
                          await loadAll();
                        }}
                        className="text-rose-500 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GST REPORTS */}
      {tab === 'gst_reports' && gstSummary && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {[
              { label: 'Taxable Value', val: `₹${Number(gstSummary.taxable_value || 0).toLocaleString('en-IN')}` },
              { label: 'CGST + SGST', val: `₹${Number((gstSummary.cgst_total || 0) + (gstSummary.sgst_total || 0)).toLocaleString('en-IN')}` },
              { label: 'IGST', val: `₹${Number(gstSummary.igst_total || 0).toLocaleString('en-IN')}` },
              { label: 'Outstanding Balance', val: `₹${Number(gstSummary.balance_outstanding || 0).toLocaleString('en-IN')}` },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-slate-500">{card.label}</div>
                <div className="text-lg font-bold mt-1">{card.val}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">GST Rate</th>
                  <th className="py-3 px-4">Taxable Value (INR)</th>
                  <th className="py-3 px-4">Total GST (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(gstSummary.rate_breakdown || []).map((row: any) => (
                  <tr key={row.rate}>
                    <td className="py-3 px-4 font-semibold">{row.rate}%</td>
                    <td className="py-3 px-4">₹{Number(row.taxable || 0).toFixed(2)}</td>
                    <td className="py-3 px-4">₹{Number(row.tax || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {payModalInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleRecordPayment} className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs">
            <div className="font-bold text-sm">Record Payment for {payModalInvoice.invoice_number}</div>
            <input type="number" step="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="Amount (INR)" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="UPI">UPI</option>
              <option value="Razorpay">Razorpay</option>
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
            </select>
            <input required value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Payment Reference *" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <input value={payTxId} onChange={(e) => setPayTxId(e.target.value)} placeholder="Transaction ID (optional)" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayModalInvoice(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Save Payment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
