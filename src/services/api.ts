/**
 * GSIGN Enterprise API Client
 * Connects frontend views directly to the NestJS /api/v1 backend
 */

const API_BASE = '/api/v1';

async function parseJsonSafe(res: Response): Promise<any> {
  if (
    res.status === 401 &&
    typeof window !== 'undefined' &&
    res.url &&
    !res.url.includes('/auth/login') &&
    !res.url.includes('/auth/mfa') &&
    !res.url.includes('/auth/me') &&
    !res.url.includes('/auth/register') &&
    !res.url.includes('/public/')
  ) {
    window.dispatchEvent(new CustomEvent('gsign:session-expired'));
  }
  const text = await res.text();
  if (!text) {
    return {};
  }
  try {
    return JSON.parse(text);
  } catch {
    if (res.status === 413) {
      return {
        message: 'File is too large for direct upload (max 4 MB). Please upload a smaller file.',
      };
    }
    return { message: `Server returned non-JSON response (HTTP ${res.status})` };
  }
}

export interface LoginResponse {
  mfa_required: boolean;
  mfa_token?: string;
  session?: {
    sessionId: string;
    userId: string;
    email: string;
    fullName: string;
    isSuperAdmin: boolean;
    isPlatformOwner: boolean;
    mustChangePassword?: boolean;
    tenantId: string | null;
    role: string | null;
    permissions: string[];
    expiresAt: string;
  };
}

export const api = {
  // 1. Authentication
  async login(email: string, password: string): Promise<LoginResponse> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Login failed. Please check your credentials.');
    }
    return data;
  },

  async verifyMfa(mfa_token: string, code: string): Promise<LoginResponse['session']> {
    const res = await fetch(`${API_BASE}/auth/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ mfa_token, code }),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'MFA verification failed. Please try again.');
    }
    return data.session;
  },

  async logout(): Promise<void> {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  },

  async getMe() {
    const res = await fetch(`${API_BASE}/auth/me`, {
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = await parseJsonSafe(res);
    const userId = data?.userId || data?.user?.id;
    if (!userId) return null;
    return {
      sessionId: data.sessionId,
      userId,
      email: data.email || data.user?.email,
      fullName: data.fullName || data.user?.fullName,
      isSuperAdmin: Boolean(data.isSuperAdmin ?? data.user?.isSuperAdmin),
      isPlatformOwner: Boolean(data.isPlatformOwner ?? data.user?.isPlatformOwner),
      tenantId: data.tenantId ?? null,
      role: data.role ?? null,
      permissions: Array.isArray(data.permissions) ? data.permissions : [],
      expiresAt: data.expiresAt,
    };
  },

  // 2. Company Registration
  async registerCompany(payload: {
    company_name: string;
    display_name: string;
    business_email: string;
    business_phone: string;
    country: string;
    state: string;
    city: string;
    address: string;
    website?: string;
    admin_full_name: string;
    admin_email: string;
    password: string;
    terms_accepted: boolean;
    selected_plan_id?: string;
    billing_cycle?: string;
  }) {
    const res = await fetch(`${API_BASE}/auth/register-company`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Company registration failed. Please review your details.');
    }
    return data;
  },

  async verifyEmail(token: string) {
    const res = await fetch(`${API_BASE}/auth/verify-email?token=${encodeURIComponent(token)}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Email verification failed.');
    }
    return data;
  },

  async completeCompanySetup(payload: {
    registration_id: string;
    plan_id: string;
    billing_cycle: 'monthly' | 'annual';
  }) {
    const res = await fetch(`${API_BASE}/auth/complete-company-setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Company setup failed.');
    }
    return data;
  },

  // 3. Subscriptions & Payments
  async getSubscriptionPlans() {
    const res = await fetch(`${API_BASE}/subscriptions/plans`);
    if (!res.ok) {
      throw new Error('Failed to load subscription plans.');
    }
    return res.json();
  },

  async getManageableSubscriptionPlans() {
    const res = await fetch(`${API_BASE}/subscriptions/plans/manage`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || 'Failed to load subscription plans.');
    }
    return Array.isArray(data) ? data : [];
  },

  async updateSubscriptionPlan(
    id: string,
    payload: {
      name?: string;
      description?: string;
      monthly_price?: number;
      annual_price?: number;
      max_agreements_per_month?: number;
      max_users?: number;
      features?: string[];
      is_active?: boolean;
    },
  ) {
    const res = await fetch(`${API_BASE}/subscriptions/plans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || 'Failed to update subscription plan.');
    }
    return data;
  },

  async simulateCheckout(payload: {
    tenant_id: string;
    plan_id: string;
    billing_cycle: 'monthly' | 'annual';
    payment_method?: string;
  }) {
    const res = await fetch(`${API_BASE}/payments/simulate-checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Payment simulation failed.');
    }
    return data;
  },

  // 4. Forgot Password (Email OTP)
  async requestPasswordResetOtp(email: string) {
    const res = await fetch(`${API_BASE}/auth/forgot-password/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Failed to send verification OTP.');
    }
    return data;
  },

  async verifyPasswordResetOtp(email: string, otp: string) {
    const res = await fetch(`${API_BASE}/auth/forgot-password/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Invalid or expired OTP.');
    }
    return data;
  },

  async resetPasswordWithOtp(reset_token: string, new_password: string) {
    const res = await fetch(`${API_BASE}/auth/forgot-password/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reset_token, new_password }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Failed to update password.');
    }
    return data;
  },

  // 5. Live Workspace & Platform Data
  async getCurrentTenant() {
    const res = await fetch(`${API_BASE}/tenants/current`, { credentials: 'include' });
    if (!res.ok) return null;
    return parseJsonSafe(res);
  },

  async getAllTenants(includeArchived = false) {
    const qs = includeArchived ? '?include_archived=true' : '';
    const res = await fetch(`${API_BASE}/tenants${qs}`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await parseJsonSafe(res);
    return Array.isArray(data) ? data : [];
  },

  async getUsers() {
    const res = await fetch(`${API_BASE}/users`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await parseJsonSafe(res);
    return Array.isArray(data) ? data : [];
  },

  async getCurrentSubscription() {
    const res = await fetch(`${API_BASE}/subscriptions/current`, { credentials: 'include' });
    if (!res.ok) return null;
    return parseJsonSafe(res);
  },

  async getSubscriptionUsage() {
    const res = await fetch(`${API_BASE}/subscriptions/usage`, { credentials: 'include' });
    if (!res.ok) {
      const err = await parseJsonSafe(res);
      throw new Error(err?.message || `Failed to load subscription usage (${res.status})`);
    }
    return parseJsonSafe(res);
  },

  async getInvoices() {
    const res = await fetch(`${API_BASE}/payments/invoices`, { credentials: 'include' });
    if (!res.ok) {
      const err = await parseJsonSafe(res);
      throw new Error(err?.message || `Failed to load invoices (${res.status})`);
    }
    const data = await parseJsonSafe(res);
    return Array.isArray(data) ? data : [];
  },

  async getPaymentHistory(page = 1, limit = 20) {
    const res = await fetch(`${API_BASE}/payments/history?page=${page}&limit=${limit}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to load payment history (${res.status})`);
    }
    return data;
  },

  async getPaymentReceipts() {
    const res = await fetch(`${API_BASE}/payments/receipts`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to load payment receipts (${res.status})`);
    }
    return Array.isArray(data) ? data : [];
  },

  async createPaymentReceipt(payload: {
    payer_name: string;
    amount: number;
    purpose: string;
    agreement_id?: string;
    agreement_number?: string;
    payment_mode?: string;
    tx_reference?: string;
    issue_immediately?: boolean;
  }) {
    const res = await fetch(`${API_BASE}/payments/receipts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to create payment receipt (${res.status})`);
    }
    return data;
  },

  async acknowledgePaymentReceipt(
    receiptId: string,
    payload: { payment_mode: string; tx_reference: string },
  ) {
    const res = await fetch(
      `${API_BASE}/payments/receipts/${encodeURIComponent(receiptId)}/acknowledge`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to acknowledge payment (${res.status})`);
    }
    return data;
  },

  async initiateCheckout(payload: {
    registration_id: string;
    plan_id: string;
    billing_cycle: 'monthly' | 'annual';
    admin_email: string;
    checkout_access_token: string;
    idempotency_key?: string;
  }) {
    const res = await fetch(`${API_BASE}/payments/checkout/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to initiate checkout (${res.status})`);
    }
    return data;
  },

  async getCheckoutStatus(payload: {
    checkout_reference: string;
    admin_email: string;
    checkout_access_token: string;
  }) {
    const res = await fetch(`${API_BASE}/payments/checkout/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to check checkout status (${res.status})`);
    }
    return data;
  },

  async transitionCheckoutState(
    checkoutReference: string,
    payload: {
      admin_email: string;
      checkout_access_token: string;
      status: 'PAYMENT_PROCESSING' | 'PAYMENT_FAILED' | 'PAYMENT_CANCELLED';
      reason?: string;
    },
  ) {
    const res = await fetch(`${API_BASE}/payments/checkout/${encodeURIComponent(checkoutReference)}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to update checkout (${res.status})`);
    }
    return data;
  },

  async verifyRazorpayCheckout(payload: {
    checkout_reference: string;
    admin_email: string;
    checkout_access_token: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const res = await fetch(`${API_BASE}/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to verify Razorpay payment (${res.status})`);
    }
    return data;
  },

  async getSubscriptionEntitlements() {
    const res = await fetch(`${API_BASE}/subscriptions/entitlements`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to load subscription entitlements (${res.status})`);
    }
    return data;
  },

  async initiateSubscriptionCheckout(payload: {
    plan_id: string;
    billing_cycle: 'monthly' | 'annual';
    idempotency_key?: string;
  }) {
    const res = await fetch(`${API_BASE}/payments/subscription/checkout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to initiate subscription checkout (${res.status})`);
    }
    return data;
  },

  async verifyTenantRazorpayCheckout(payload: {
    checkout_reference: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const res = await fetch(`${API_BASE}/payments/subscription/razorpay/verify`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to verify Razorpay payment (${res.status})`);
    }
    return data;
  },

  // 6. Agreements Engine
  async getAgreements(params?: { status?: string; department?: string }) {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'All') qs.set('status', params.status);
    if (params?.department && params.department !== 'All') qs.set('department', params.department);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/agreements${query}`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await parseJsonSafe(res);
    return Array.isArray(data) ? data : [];
  },

  async createAgreement(payload: {
    recipient_name: string;
    recipient_email: string;
    recipient_phone?: string;
    template_type: string;
    department: string;
    fee_amount?: number;
    period?: string;
    content: string;
    sign_method?: string;
    initial_status?: 'Draft' | 'Awaiting OTP' | 'Awaiting signature';
    fields?: any[];
    offer_details?: Record<string, any>;
    defer_signing_request?: boolean;
  }) {
    const res = await fetch(`${API_BASE}/agreements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Failed to create agreement.');
    }
    return data;
  },

  async transitionAgreement(
    id: string,
    payload: { status: string; reason?: string; signature_data_url?: string }
  ) {
    const res = await fetch(`${API_BASE}/agreements/${encodeURIComponent(id)}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Failed to update agreement status.');
    }
    return data;
  },

  async deleteDraftAgreement(id: string) {
    const res = await fetch(`${API_BASE}/agreements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data.message || 'Failed to delete draft agreement.');
    }
    return data;
  },

  async remindAgreement(id: string) {
    const res = await fetch(`${API_BASE}/agreements/${encodeURIComponent(id)}/remind`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to send agreement reminder (${res.status}).`);
    }
    return data;
  },

  // 7. Templates Management Engine
  async getTemplates(includeArchived = false) {
    const qs = includeArchived ? '?include_archived=true' : '';
    const res = await fetch(`${API_BASE}/templates${qs}`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await parseJsonSafe(res);
    return Array.isArray(data) ? data : [];
  },

  async createTemplate(payload: {
    name: string;
    category?: string;
    department?: string;
    description?: string;
    content: string;
    fields?: any[];
  }) {
    const res = await fetch(`${API_BASE}/templates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create template.');
    return data;
  },

  async updateTemplate(
    id: string,
    payload: {
      name?: string;
      category?: string;
      department?: string;
      description?: string;
      content?: string;
      fields?: any[];
    }
  ) {
    const res = await fetch(`${API_BASE}/templates/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to save template.');
    return data;
  },

  async publishTemplate(id: string) {
    const res = await fetch(`${API_BASE}/templates/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to publish template.');
    return data;
  },

  async duplicateTemplate(id: string) {
    const res = await fetch(`${API_BASE}/templates/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to duplicate template.');
    return data;
  },

  async archiveTemplate(id: string) {
    const res = await fetch(`${API_BASE}/templates/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to archive template.');
    return data;
  },

  // 8. Signing Management Engine
  async createSigningRequest(payload: {
    agreement_id: string;
    sequential?: boolean;
    expires_in_hours?: number;
    recipients: Array<{
      name: string;
      email: string;
      signing_order?: number;
      is_required?: boolean;
      sign_method?: string;
      recipient_role?: 'SIGNER' | 'APPROVER' | 'VIEWER' | 'CC';
    }>;
  }) {
    const res = await fetch(`${API_BASE}/signing/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create signing request.');
    return data;
  },

  async getSigningRequestsForAgreement(agreementId: string) {
    const res = await fetch(`${API_BASE}/signing/requests/agreement/${encodeURIComponent(agreementId)}`, {
      credentials: 'include',
    });
    if (!res.ok) return { requests: [], recipients: [] };
    return parseJsonSafe(res);
  },

  async revokeSigningRequest(requestId: string) {
    const res = await fetch(`${API_BASE}/signing/requests/${encodeURIComponent(requestId)}/revoke`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to revoke signing request.');
    return data;
  },

  async resendSigningRecipientInvite(requestId: string, recipientId: string) {
    const res = await fetch(
      `${API_BASE}/signing/requests/${encodeURIComponent(requestId)}/recipients/${encodeURIComponent(recipientId)}/resend`,
      {
        method: 'POST',
        credentials: 'include',
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to resend signing invitation.');
    return data;
  },

  async getSigningPortalByToken(token: string) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Invalid or expired signing link.');
    return data;
  },

  async requestSigningOtp(token: string) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/otp/request`, {
      method: 'POST',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to send verification OTP.');
    return data;
  },

  async verifySigningOtp(token: string, otp: string) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ otp }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Invalid OTP code.');
    return data;
  },

  async getBiometricCapabilities(token: string) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/biometric/capabilities`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Could not load biometric capabilities.');
    return data;
  },

  async requestBiometricChallenge(token: string) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/biometric/challenge`, {
      method: 'POST',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Could not initiate biometric challenge.');
    return data;
  },

  async registerBiometricCredential(
    token: string,
    payload: {
      challenge_id: string;
      credential_id: string;
      client_data_json: string;
      authenticator_data: string;
      public_key_spki_der: string;
    },
  ) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/biometric/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Biometric device registration failed.');
    return data;
  },

  async verifyBiometricAssertion(
    token: string,
    payload: {
      challenge_id: string;
      credential_id: string;
      client_data_json: string;
      authenticator_data: string;
      signature: string;
    },
  ) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/biometric/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Biometric verification failed.');
    return data;
  },

  async downloadSigningPortalDocument(
    token: string,
    kind: 'signed_pdf' | 'certificate' = 'signed_pdf',
  ): Promise<{
    fileName: string;
    sha256Hash: string;
    documentStatus: string;
    integrityVerified: boolean;
  }> {
    const res = await fetch(
      `${API_BASE}/signing/portal/${encodeURIComponent(token)}/download?kind=${encodeURIComponent(kind)}`,
    );
    if (!res.ok) {
      const data = await parseJsonSafe(res);
      throw new Error(data.message || `Download failed (HTTP ${res.status}).`);
    }

    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const fileName = match?.[1] || (kind === 'certificate' ? 'completion_certificate.pdf' : 'signed_agreement.pdf');
    const sha256Hash = res.headers.get('x-document-sha256') || '';
    const documentStatus = res.headers.get('x-document-status') || '';
    const integrityVerified = res.headers.get('x-integrity-verified') === 'true';

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    return {
      fileName,
      sha256Hash,
      documentStatus,
      integrityVerified,
    };
  },

  async uploadPortalSignaturePng(token: string, file: File): Promise<{
    storage_key: string;
    width: number;
    height: number;
    has_alpha: boolean;
    byte_size: number;
    preview_data_url: string;
  }> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/signature-image`, {
      method: 'POST',
      body: fd,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to upload PNG signature.');
    return data;
  },

  async removePortalSignaturePng(token: string, key: string): Promise<{ removed: boolean }> {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/signature-image/remove`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to remove uploaded signature.');
    return data;
  },

  async submitSigningSignature(
    token: string,
    payload: {
      signature_data_url: string;
      consent_accepted: boolean;
      consent_text: string;
      signing_method?: 'basic_drawn' | 'typed_signature' | 'uploaded_png' | 'otp_verified' | 'digital_thumb_impression' | 'device_biometric';
      uploaded_signature_key?: string;
      signature_placement?: { page?: number; x?: number; y?: number; width?: number; height?: number };
      thumb_impression?: {
        data_url: string;
        thumb_type: 'left' | 'right';
        capture_mode: 'touch_canvas' | 'image_upload';
        mime_type: 'image/png' | 'image/jpeg';
      };
      biometric_verification_token?: string;
      field_responses?: any[];
      agreement_version?: number;
    }
  ) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/sign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to submit signature.');
    return data;
  },

  async rejectSigningRequest(token: string, reason: string) {
    const res = await fetch(`${API_BASE}/signing/portal/${encodeURIComponent(token)}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to reject agreement.');
    return data;
  },

  getSigningPortalOriginalPdfUrl(token: string): string {
    return `${API_BASE}/signing/portal/${encodeURIComponent(token)}/download?kind=original&inline=1`;
  },

  // 9. Document Management Engine
  async uploadDocument(file: File, params?: { agreement_id?: string; title?: string; doc_kind?: string }) {
    const formData = new FormData();
    formData.append('file', file);
    if (params?.agreement_id) formData.append('agreement_id', params.agreement_id);
    if (params?.title) formData.append('title', params.title);
    if (params?.doc_kind) formData.append('doc_kind', params.doc_kind);

    const res = await fetch(`${API_BASE}/documents/upload`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to upload document.');
    return data;
  },

  async generateAgreementPdf(agreementId: string, title?: string) {
    const res = await fetch(`${API_BASE}/documents/agreements/${encodeURIComponent(agreementId)}/generate-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ title }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to generate agreement PDF.');
    return data;
  },

  async finalizeSignedPackage(agreementId: string) {
    const res = await fetch(`${API_BASE}/documents/agreements/${encodeURIComponent(agreementId)}/finalize`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to finalize signed PDF package.');
    return data;
  },

  async getDocuments(agreementId?: string) {
    const qs = agreementId ? `?agreementId=${encodeURIComponent(agreementId)}` : '';
    const res = await fetch(`${API_BASE}/documents${qs}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load documents.');
    return Array.isArray(data) ? data : [];
  },

  async getCertificates(agreementId?: string) {
    const qs = agreementId ? `?agreementId=${encodeURIComponent(agreementId)}` : '';
    const res = await fetch(`${API_BASE}/documents/certificates${qs}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load completion certificates.');
    return Array.isArray(data) ? data : [];
  },

  async verifyDocumentIntegrity(documentId: string, versionId?: string) {
    const qs = versionId ? `?versionId=${encodeURIComponent(versionId)}` : '';
    const res = await fetch(`${API_BASE}/documents/${encodeURIComponent(documentId)}/verify${qs}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to verify document integrity.');
    return data;
  },

  async getDocumentAuditLogs(documentId: string) {
    const res = await fetch(`${API_BASE}/documents/${encodeURIComponent(documentId)}/audit-logs`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load document access logs.');
    return Array.isArray(data) ? data : [];
  },

  async getTenantAuditTrail(params?: { category?: string; search?: string; agreementId?: string }) {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.search) qs.set('search', params.search);
    if (params?.agreementId) qs.set('agreementId', params.agreementId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/documents/audit-trail${suffix}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load audit trail.');
    return Array.isArray(data) ? data : [];
  },

  async downloadDocumentBlob(documentId: string, versionId?: string, fallbackName = 'document.pdf') {
    const qs = versionId ? `?versionId=${encodeURIComponent(versionId)}` : '';
    const res = await fetch(`${API_BASE}/documents/${encodeURIComponent(documentId)}/download${qs}`, {
      credentials: 'include',
    });
    if (!res.ok) {
      const data = await parseJsonSafe(res);
      throw new Error(data.message || `Download failed (HTTP ${res.status}).`);
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (json.presigned_url) {
        const a = document.createElement('a');
        a.href = json.presigned_url;
        a.download = json.file_name || fallbackName;
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
      throw new Error(json.message || 'Unexpected JSON response during download.');
    }

    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const fileName = match?.[1] || fallbackName;

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  getDocumentDownloadUrl(documentId: string, versionId?: string) {
    const qs = versionId ? `?versionId=${encodeURIComponent(versionId)}` : '';
    return `${API_BASE}/documents/${encodeURIComponent(documentId)}/download${qs}`;
  },

  async createTenant(payload: {
    company_name: string;
    admin_email: string;
    admin_password: string;
    plan_slug: string;
    duration_months: number;
    domain?: string;
  }) {
    const res = await fetch(`${API_BASE}/tenants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to provision tenant.');
    return data;
  },

  async deleteTenant(tenantId: string) {
    const res = await fetch(`${API_BASE}/tenants/${encodeURIComponent(tenantId)}?confirm=true`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to remove tenant.');
    return data;
  },

  async getTenantBranding() {
    const res = await fetch(`${API_BASE}/tenants/current/branding`, {
      credentials: 'include',
    });
    if (!res.ok) return null;
    return parseJsonSafe(res);
  },

  async updateTenantBranding(payload: {
    logoText?: string;
    logoUrl?: string | null;
    brandColor?: string;
    emailDisplayName?: string;
    customDomain?: string;
    dnsVerified?: boolean;
    hidePoweredBy?: boolean;
  }) {
    const res = await fetch(`${API_BASE}/tenants/current/branding`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to save branding settings.');
    return data;
  },

  async verifyTenantDomain(domain: string) {
    const res = await fetch(`${API_BASE}/tenants/current/verify-domain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ domain }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to verify domain.');
    return data as {
      verified: boolean;
      domain: string;
      cnameRecords: string[];
      aRecords: string[];
      aaaaRecords: string[];
      message: string;
    };
  },

  async listCustomDomains() {
    const res = await fetch(`${API_BASE}/tenants/current/domains`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load custom domains.');
    return data as Array<any>;
  },

  async addCustomDomain(domain: string) {
    const res = await fetch(`${API_BASE}/tenants/current/domains`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ domain }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to register custom domain.');
    return data;
  },

  async verifyCustomDomain(id: string) {
    const res = await fetch(`${API_BASE}/tenants/current/domains/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to verify custom domain.');
    return data;
  },

  async activateCustomDomain(id: string) {
    const res = await fetch(`${API_BASE}/tenants/current/domains/${encodeURIComponent(id)}/activate`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to activate custom domain.');
    return data;
  },

  async deactivateCustomDomain(id: string) {
    const res = await fetch(`${API_BASE}/tenants/current/domains/${encodeURIComponent(id)}/deactivate`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to deactivate custom domain.');
    return data;
  },

  async setDefaultCustomDomain(id: string) {
    const res = await fetch(`${API_BASE}/tenants/current/domains/${encodeURIComponent(id)}/set-default`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to set default custom domain.');
    return data;
  },

  async removeCustomDomain(id: string) {
    const res = await fetch(`${API_BASE}/tenants/current/domains/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to remove custom domain.');
    return data;
  },

  async listAdminCustomDomains() {
    const res = await fetch(`${API_BASE}/tenants/admin/custom-domains`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load platform custom domains.');
    return data as Array<any>;
  },

  async disableAdminCustomDomain(id: string, reason: string) {
    const res = await fetch(`${API_BASE}/tenants/admin/custom-domains/${encodeURIComponent(id)}/disable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reason }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to disable custom domain.');
    return data;
  },

  // ---- Platform Owner Operations Center ----

  async getPlatformOpsOverview() {
    const res = await fetch(`${API_BASE}/tenants/platform/ops/overview`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load platform overview.');
    return data;
  },

  async getPlatformOpsTenantDetail(id: string) {
    const res = await fetch(`${API_BASE}/tenants/platform/ops/tenants/${encodeURIComponent(id)}/detail`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load tenant details.');
    return data;
  },

  async updatePlatformOpsTenantStatus(id: string, status: 'Active' | 'Suspended', reason: string) {
    const res = await fetch(`${API_BASE}/tenants/platform/ops/tenants/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status, reason }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update tenant status.');
    return data;
  },

  async listPlatformOpsUsers(q?: string, status?: string) {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    const res = await fetch(`${API_BASE}/tenants/platform/ops/users?${params.toString()}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load platform users.');
    return data as Array<any>;
  },

  async updatePlatformOpsUserStatus(id: string, status: 'Active' | 'Suspended', reason: string) {
    const res = await fetch(`${API_BASE}/tenants/platform/ops/users/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status, reason }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update user status.');
    return data;
  },

  async revokePlatformOpsUserSessions(id: string, reason: string) {
    const res = await fetch(`${API_BASE}/tenants/platform/ops/users/${encodeURIComponent(id)}/revoke-sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reason }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to revoke user sessions.');
    return data;
  },

  async getPlatformOpsBilling() {
    const res = await fetch(`${API_BASE}/tenants/platform/ops/billing`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load billing operations.');
    return data;
  },

  async adjustPlatformOpsSubscription(
    tenantId: string,
    payload: { status?: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED'; extendDays?: number; reason: string },
  ) {
    const res = await fetch(`${API_BASE}/tenants/platform/ops/subscriptions/${encodeURIComponent(tenantId)}/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to adjust subscription.');
    return data;
  },

  async getPlatformOpsSystemHealth() {
    const res = await fetch(`${API_BASE}/tenants/platform/ops/system-health`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load system health.');
    return data;
  },

  async searchPlatformOpsAuditLogs(q?: string, action?: string) {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (action) params.set('action', action);
    const res = await fetch(`${API_BASE}/tenants/platform/ops/audit-logs?${params.toString()}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load audit logs.');
    return data as Array<any>;
  },

  async getPlatformIntegrations() {
    const res = await fetch(`${API_BASE}/tenants/platform/integrations`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load platform integrations.');
    return data as Array<{
      id: string;
      name: string;
      category: string;
      connected: boolean;
      status: string;
      details: string;
    }>;
  },

  async getPlatformAnalytics(params?: { from?: string; to?: string; days?: number }) {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.days) qs.set('days', String(params.days));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/tenants/platform/analytics${query}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data?.message || `Failed to load platform analytics (${res.status}).`);
    return data;
  },

  async submitContactSales(payload: {
    contact_name: string;
    company_name: string;
    business_email: string;
    phone_number?: string;
    company_size: string;
    requested_plan?: string;
    monthly_agreements?: string;
    message?: string;
  }) {
    const res = await fetch(`${API_BASE}/tenants/contact-sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data?.message || `Failed to submit inquiry (${res.status}).`);
    return data;
  },

  async getPlatformSalesInquiries(params?: {
    page?: number;
    limit?: number;
    status?: string;
    from?: string;
    to?: string;
  }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/tenants/platform/sales-inquiries${query}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data?.message || `Failed to load sales inquiries (${res.status}).`);
    return data;
  },

  async updatePlatformSalesInquiry(
    id: string,
    payload: {
      status?: string;
      assigned_to_email?: string;
      internal_notes?: string;
    },
  ) {
    const res = await fetch(`${API_BASE}/tenants/platform/sales-inquiries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data?.message || `Failed to update sales inquiry (${res.status}).`);
    return data;
  },

  async getSupportAccessSessions() {
    const res = await fetch(`${API_BASE}/tenants/platform/support-access`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load support access sessions.');
    return data;
  },

  async grantSupportAccess(payload: { tenant_id: string; reason: string; duration_minutes: number }) {
    const res = await fetch(`${API_BASE}/tenants/platform/support-access`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to grant support access.');
    return data;
  },

  async revokeSupportAccess(id: string) {
    const res = await fetch(`${API_BASE}/tenants/platform/support-access/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to revoke support access.');
    return data;
  },

  async getPlatformFeatureFlags() {
    const res = await fetch(`${API_BASE}/tenants/platform/feature-flags`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load feature flags.');
    return data;
  },

  async updateTenantFeatureFlags(tenantId: string, flags: Record<string, boolean>) {
    const res = await fetch(`${API_BASE}/tenants/platform/feature-flags/${encodeURIComponent(tenantId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ flags }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update feature flags.');
    return data;
  },

  async getRoles() {
    const res = await fetch(`${API_BASE}/roles`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load roles.');
    return Array.isArray(data) ? data : [];
  },

  async inviteTeamMember(payload: { email: string; role_name: string; department: string }) {
    const res = await fetch(`${API_BASE}/auth/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to send employee invitation.');
    return data as {
      success: boolean;
      message: string;
      email_delivery?: { sent: boolean; error?: string };
    };
  },

  async getTeamInvitations() {
    const res = await fetch(`${API_BASE}/auth/invitations`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) return [];
    return Array.isArray(data) ? data : [];
  },

  async getInviteInfo(token: string) {
    const res = await fetch(`${API_BASE}/auth/invite-info?token=${encodeURIComponent(token)}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Invalid or expired invitation.');
    return data as {
      valid: boolean;
      email: string;
      workspace_name: string;
      role_name: string;
      department: string;
      expires_at: string;
    };
  },

  async acceptInvite(payload: { token: string; full_name: string; password: string }) {
    const res = await fetch(`${API_BASE}/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to accept invitation.');
    return data;
  },

  async updateUserStatus(userId: string, status: 'Active' | 'Deactivated') {
    const res = await fetch(`${API_BASE}/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update member status.');
    return data;
  },

  async updateUserRole(userId: string, payload: { role_name: string; department?: string }) {
    const res = await fetch(`${API_BASE}/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update member role.');
    return data;
  },

  // 12. AI Ecosystem & Smart Agreements
  async uploadAiAttachment(file: File) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API_BASE}/ai/attachments`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to upload file attachment.');
    return data;
  },

  async sendAiChatMessage(
    payload: {
      conversationId?: string;
      message: string;
      language?: 'en' | 'kn' | 'hi' | 'ta' | 'te';
      agreementLanguage?: 'en' | 'kn' | 'hi' | 'ta' | 'te';
      attachments?: any[];
    },
    options?: { signal?: AbortSignal },
  ) {
    const res = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
      signal: options?.signal,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'AI Assistant request failed.');
    return data;
  },

  async streamAiChatMessage(
    payload: {
      conversationId?: string;
      message: string;
      language?: 'en' | 'kn' | 'hi' | 'ta' | 'te';
      agreementLanguage?: 'en' | 'kn' | 'hi' | 'ta' | 'te';
      attachments?: any[];
    },
    handlers: {
      onMeta?: (data: { conversationId?: string }) => void;
      onTool?: (data: { tool: string; status: 'running' | 'done' }) => void;
      onDelta?: (delta: string) => void;
      onDone?: (finalRes: any) => void;
    },
    options?: { signal?: AbortSignal },
  ) {
    const res = await fetch(`${API_BASE}/ai/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
      signal: options?.signal,
    });

    if (!res.ok) {
      const errData = await parseJsonSafe(res);
      throw new Error(errData.message || 'AI Assistant streaming failed.');
    }

    if (!res.body) {
      return this.sendAiChatMessage(payload, options);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalPayload: any = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';

      for (const frame of frames) {
        const lines = frame.split('\n');
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length === 0) continue;
        let parsed: any;
        try {
          parsed = JSON.parse(dataLines.join('\n'));
        } catch {
          continue;
        }
        if (eventName === 'meta') handlers.onMeta?.(parsed);
        else if (eventName === 'tool') handlers.onTool?.(parsed);
        else if (eventName === 'delta' && typeof parsed?.delta === 'string') handlers.onDelta?.(parsed.delta);
        else if (eventName === 'error') {
          const sseErr: any = new Error(parsed?.message || 'AI streaming failed.');
          sseErr.isSseServerError = true;
          throw sseErr;
        }
        else if (eventName === 'done') {
          finalPayload = parsed;
          handlers.onDone?.(parsed);
        }
      }
    }

    return finalPayload;
  },

  async getAiConversations() {
    const res = await fetch(`${API_BASE}/ai/conversations`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load conversations.');
    return data;
  },

  async getAiConversationMessages(id: string) {
    const res = await fetch(`${API_BASE}/ai/conversations/${encodeURIComponent(id)}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load messages.');
    return data;
  },

  async deleteAiConversation(id: string) {
    const res = await fetch(`${API_BASE}/ai/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to delete conversation.');
    return data;
  },

  async getAiMemories() {
    const res = await fetch(`${API_BASE}/ai/memory`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load memories.');
    return data;
  },

  async saveAiMemory(payload: { category?: string; memoryKey?: string; content: string }) {
    const res = await fetch(`${API_BASE}/ai/memory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to save memory.');
    return data;
  },

  async updateAiMemory(id: string, payload: { category?: string; content: string }) {
    const res = await fetch(`${API_BASE}/ai/memory/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update memory.');
    return data;
  },

  async deleteAiMemory(id: string) {
    const res = await fetch(`${API_BASE}/ai/memory/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to delete memory.');
    return data;
  },

  // --- DYNAMIC AGREEMENT BUILDER (15 HANDBOOK CATEGORIES + CUSTOM) ---
  async getAgreementBuilderCatalog() {
    const res = await fetch(`${API_BASE}/agreements/builder/catalog`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load agreement builder catalog.');
    return data;
  },

  async getAgreementBuilderSchema(typeSlug: string) {
    const res = await fetch(`${API_BASE}/agreements/builder/types/${encodeURIComponent(typeSlug)}/schema`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load agreement type schema.');
    return data;
  },

  async generateAgreementBuilderDraft(payload: {
    typeSlug: string;
    formData: Record<string, any>;
    supportingAttachments?: any[];
  }) {
    const res = await fetch(`${API_BASE}/agreements/builder/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to generate agreement draft.');
    return data;
  },

  async uploadAgreementBuilderAttachment(file: File, checklistLabel?: string) {
    const form = new FormData();
    form.append('file', file);
    if (checklistLabel) form.append('checklistLabel', checklistLabel);
    const res = await fetch(`${API_BASE}/agreements/builder/attachments`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to upload supporting document.');
    return data;
  },

  async listAgreementBuilderDrafts() {
    const res = await fetch(`${API_BASE}/agreements/builder/drafts`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load saved builder drafts.');
    return data;
  },

  async getAgreementBuilderDraft(draftId: string) {
    const res = await fetch(`${API_BASE}/agreements/builder/drafts/${encodeURIComponent(draftId)}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load builder draft.');
    return data;
  },

  async saveAgreementBuilderDraft(payload: any) {
    const res = await fetch(`${API_BASE}/agreements/builder/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to save builder draft.');
    return data;
  },

  async finalizeAgreementBuilderDraft(payload: {
    draftId?: string;
    typeSlug: string;
    formData: Record<string, any>;
    supportingAttachments?: any[];
    editedContent?: string;
    initialStatus?: 'Draft' | 'Awaiting signature' | 'Awaiting OTP';
  }) {
    const res = await fetch(`${API_BASE}/agreements/builder/finalize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create agreement from builder.');
    return data;
  },

  async getAiKnowledge(category?: string) {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await fetch(`${API_BASE}/ai/knowledge${qs}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load knowledge base.');
    return data;
  },

  async addAiKnowledge(dto: {
    category: string;
    title: string;
    content: string;
    department?: string;
    targetDocumentType?: string;
    keywords?: string;
    enforcementLevel?: string;
    actionGuidance?: string;
    metadata?: any;
  }) {
    const res = await fetch(`${API_BASE}/ai/knowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(dto),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to add knowledge base entry.');
    return data;
  },

  async toggleAiKnowledge(id: string, is_active: boolean) {
    const res = await fetch(`${API_BASE}/ai/knowledge/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ is_active }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to toggle knowledge entry.');
    return data;
  },

  async deleteAiKnowledge(id: string) {
    const res = await fetch(`${API_BASE}/ai/knowledge/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to delete knowledge entry.');
    return data;
  },

  async scanAiDocument(dto: {
    fileName: string;
    documentType?: string;
    rawText?: string;
    fileBase64?: string;
    mimeType?: string;
  }) {
    const res = await fetch(`${API_BASE}/ai/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(dto),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to scan document.');
    return data;
  },

  async getScannedAiDocuments() {
    const res = await fetch(`${API_BASE}/ai/scan`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load scanned documents.');
    return data;
  },

  async getWhatsAppConfig() {
    const res = await fetch(`${API_BASE}/ai/whatsapp/config`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load WhatsApp configuration.');
    return data;
  },

  async updateWhatsAppConfig(dto: {
    phoneNumberId?: string;
    businessAccountId?: string;
    webhookVerifyToken?: string;
    isEnabled?: boolean;
  }) {
    const res = await fetch(`${API_BASE}/ai/whatsapp/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(dto),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update WhatsApp configuration.');
    return data;
  },

  async testWhatsAppNotification(phone: string) {
    const res = await fetch(`${API_BASE}/ai/whatsapp/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ phone }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to dispatch WhatsApp notification.');
    return data;
  },

  async getWebhookEventsAndDocs() {
    const res = await fetch(`${API_BASE}/webhooks/events`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load webhook event catalog.');
    return data;
  },

  async getWebhookEndpoints() {
    const res = await fetch(`${API_BASE}/webhooks/endpoints`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load webhook endpoints.');
    return Array.isArray(data) ? data : [];
  },

  async createWebhookEndpoint(payload: {
    url: string;
    description?: string;
    subscribed_events: string[];
    is_enabled?: boolean;
  }) {
    const res = await fetch(`${API_BASE}/webhooks/endpoints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create webhook endpoint.');
    return data;
  },

  async updateWebhookEndpoint(
    id: string,
    payload: {
      url?: string;
      description?: string;
      subscribed_events?: string[];
      is_enabled?: boolean;
    },
  ) {
    const res = await fetch(`${API_BASE}/webhooks/endpoints/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update webhook endpoint.');
    return data;
  },

  async deleteWebhookEndpoint(id: string) {
    const res = await fetch(`${API_BASE}/webhooks/endpoints/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to delete webhook endpoint.');
    return data;
  },

  async rotateWebhookSecret(id: string) {
    const res = await fetch(`${API_BASE}/webhooks/endpoints/${encodeURIComponent(id)}/rotate-secret`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to rotate webhook secret.');
    return data;
  },

  async testWebhookEndpoint(id: string) {
    const res = await fetch(`${API_BASE}/webhooks/endpoints/${encodeURIComponent(id)}/test`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to send test webhook.');
    return data;
  },

  async getWebhookDeliveries(filters?: { endpoint_id?: string; status?: string; event_type?: string }) {
    const qs = new URLSearchParams();
    if (filters?.endpoint_id) qs.set('endpoint_id', filters.endpoint_id);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.event_type) qs.set('event_type', filters.event_type);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/webhooks/deliveries${suffix}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load webhook deliveries.');
    return Array.isArray(data) ? data : [];
  },

  async getWebhookDelivery(id: string) {
    const res = await fetch(`${API_BASE}/webhooks/deliveries/${encodeURIComponent(id)}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load webhook delivery details.');
    return data;
  },

  async retryWebhookDelivery(id: string) {
    const res = await fetch(`${API_BASE}/webhooks/deliveries/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to retry webhook delivery.');
    return data;
  },

  async getPendingWorkSummary() {
    const res = await fetch(`${API_BASE}/pending-work/summary`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load pending work summary.');
    return data;
  },

  async getNotificationPreferences() {
    const res = await fetch(`${API_BASE}/pending-work/preferences`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load notification preferences.');
    return data;
  },

  async updateCompanyNotificationPreferences(payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/pending-work/preferences/company`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to save company preferences.');
    return data;
  },

  async updateUserNotificationPreferences(payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/pending-work/preferences/user`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to save user preferences.');
    return data;
  },

  async getDocumentCreditPackages() {
    const res = await fetch(`${API_BASE}/credits/packages`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load document credit packages.');
    return data;
  },

  async getDocumentCreditWallet() {
    const res = await fetch(`${API_BASE}/credits/wallet`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load document credit wallet.');
    return data;
  },

  async initiateDocumentCreditCheckout(packageCode: 'single' | 'starter_pack' | 'value_pack') {
    const res = await fetch(`${API_BASE}/credits/checkout/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ package_code: packageCode }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to initiate document credit checkout.');
    return data;
  },

  async verifyDocumentCreditCheckout(payload: {
    checkout_reference?: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const res = await fetch(`${API_BASE}/credits/checkout/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to verify document credit payment.');
    return data;
  },

  async getAdminDocumentCreditSummary() {
    const res = await fetch(`${API_BASE}/credits/admin/summary`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load document credit analytics.');
    return data;
  },

  // 13. QR-Based Public Interview Forms & Candidate Submissions
  async getInterviewForms() {
    const res = await fetch(`${API_BASE}/interview-forms/forms`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load interview forms.');
    return Array.isArray(data) ? data : [];
  },

  async createInterviewForm(payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/interview-forms/forms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create interview form.');
    return data;
  },

  async updateInterviewForm(formId: string, payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/interview-forms/forms/${encodeURIComponent(formId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update interview form.');
    return data;
  },

  async regenerateInterviewFormToken(formId: string) {
    const res = await fetch(
      `${API_BASE}/interview-forms/forms/${encodeURIComponent(formId)}/regenerate-token`,
      { method: 'POST', credentials: 'include' },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to regenerate QR link.');
    return data;
  },

  async deleteInterviewForm(formId: string) {
    const res = await fetch(`${API_BASE}/interview-forms/forms/${encodeURIComponent(formId)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to delete interview form.');
    return data;
  },

  async getInterviewSubmissions(filters?: {
    formId?: string;
    status?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const qs = new URLSearchParams();
    if (filters?.formId) qs.set('formId', filters.formId);
    if (filters?.status && filters.status !== 'All') qs.set('status', filters.status);
    if (filters?.search) qs.set('search', filters.search);
    if (filters?.fromDate) qs.set('fromDate', filters.fromDate);
    if (filters?.toDate) qs.set('toDate', filters.toDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/interview-forms/submissions${suffix}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load candidate submissions.');
    return Array.isArray(data) ? data : [];
  },

  async updateInterviewSubmission(
    submissionId: string,
    payload: { status?: string; internal_notes?: string },
  ) {
    const res = await fetch(
      `${API_BASE}/interview-forms/submissions/${encodeURIComponent(submissionId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update submission.');
    return data;
  },

  async deleteInterviewSubmission(submissionId: string) {
    const res = await fetch(
      `${API_BASE}/interview-forms/submissions/${encodeURIComponent(submissionId)}`,
      { method: 'DELETE', credentials: 'include' },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to delete submission.');
    return data;
  },

  async downloadInterviewResume(submissionId: string, fallbackName = 'resume.pdf') {
    const res = await fetch(
      `${API_BASE}/interview-forms/submissions/${encodeURIComponent(submissionId)}/resume`,
      { credentials: 'include' },
    );
    if (!res.ok) {
      const data = await parseJsonSafe(res);
      throw new Error(data.message || 'Failed to download resume.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  getInterviewSubmissionsCsvUrl(filters?: {
    formId?: string;
    status?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const qs = new URLSearchParams();
    if (filters?.formId) qs.set('formId', filters.formId);
    if (filters?.status && filters.status !== 'All') qs.set('status', filters.status);
    if (filters?.search) qs.set('search', filters.search);
    if (filters?.fromDate) qs.set('fromDate', filters.fromDate);
    if (filters?.toDate) qs.set('toDate', filters.toDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return `${API_BASE}/interview-forms/submissions/export/csv${suffix}`;
  },

  async getPublicInterviewForm(token: string) {
    const res = await fetch(`${API_BASE}/interview-forms/public/${encodeURIComponent(token)}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Interview form is unavailable.');
    return data;
  },

  async submitPublicInterviewForm(token: string, formData: FormData) {
    const res = await fetch(
      `${API_BASE}/interview-forms/public/${encodeURIComponent(token)}/submit`,
      {
        method: 'POST',
        body: formData,
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to submit application.');
    return data;
  },

  // 14. WebAuthn / Passkeys
  async listPasskeys() {
    const res = await fetch(`${API_BASE}/auth/passkeys`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load passkeys.');
    return Array.isArray(data) ? data : [];
  },

  async getPasskeyRegisterOptions() {
    const res = await fetch(`${API_BASE}/auth/passkeys/register/options`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to start passkey registration.');
    return data;
  },

  async verifyPasskeyRegistration(payload: {
    challenge_id: string;
    device_name?: string;
    response: any;
  }) {
    const res = await fetch(`${API_BASE}/auth/passkeys/register/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Passkey registration failed.');
    return data;
  },

  async revokePasskey(id: string) {
    const res = await fetch(`${API_BASE}/auth/passkeys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to revoke passkey.');
    return data;
  },

  async renamePasskey(id: string, deviceName: string) {
    const res = await fetch(`${API_BASE}/auth/passkeys/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ device_name: deviceName }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to rename passkey.');
    return data;
  },

  async getMfaStatus() {
    const res = await fetch(`${API_BASE}/auth/mfa/status`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load MFA status.');
    return Boolean(data?.mfa_enabled);
  },

  async enrollMfa() {
    const res = await fetch(`${API_BASE}/auth/mfa/enroll`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to initiate MFA enrollment.');
    return data as { secret: string; qr_code_data_url: string; otpauth_uri: string };
  },

  async confirmMfa(code: string) {
    const res = await fetch(`${API_BASE}/auth/mfa/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ code }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Invalid MFA verification code.');
    return data;
  },

  async disableMfa(password: string, code?: string) {
    const res = await fetch(`${API_BASE}/auth/mfa/disable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ password, code: code?.trim() || undefined }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to disable MFA.');
    return data;
  },

  async getPasskeyLoginOptions(email?: string) {
    const res = await fetch(`${API_BASE}/auth/passkeys/login/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: email?.trim() || undefined }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to start passkey sign-in.');
    return data;
  },

  async verifyPasskeyLogin(payload: { challenge_id: string; response: any }) {
    const res = await fetch(`${API_BASE}/auth/passkeys/login/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Passkey sign-in failed.');
    return data;
  },

  // 15. Reports & Analytics
  async getReportsDashboard(filters?: {
    fromDate?: string;
    toDate?: string;
    status?: string;
    teamMemberId?: string;
    search?: string;
    granularity?: 'daily' | 'weekly' | 'monthly';
  }) {
    const qs = new URLSearchParams();
    if (filters?.fromDate) qs.set('fromDate', filters.fromDate);
    if (filters?.toDate) qs.set('toDate', filters.toDate);
    if (filters?.status && filters.status !== 'All') qs.set('status', filters.status);
    if (filters?.teamMemberId) qs.set('teamMemberId', filters.teamMemberId);
    if (filters?.search) qs.set('search', filters.search);
    if (filters?.granularity) qs.set('granularity', filters.granularity);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/reports/dashboard${suffix}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load reports dashboard.');
    return data;
  },

  async getAdvancedReport(filters?: {
    reportType?: 'agreements' | 'recipients' | 'team' | 'usage' | 'payments' | 'audit';
    fromDate?: string;
    toDate?: string;
    status?: string;
    teamMemberId?: string;
    search?: string;
  }) {
    const qs = new URLSearchParams();
    if (filters?.reportType) qs.set('reportType', filters.reportType);
    if (filters?.fromDate) qs.set('fromDate', filters.fromDate);
    if (filters?.toDate) qs.set('toDate', filters.toDate);
    if (filters?.status && filters.status !== 'All') qs.set('status', filters.status);
    if (filters?.teamMemberId) qs.set('teamMemberId', filters.teamMemberId);
    if (filters?.search) qs.set('search', filters.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/reports/advanced${suffix}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load advanced report.');
    return data;
  },

  async downloadReportExport(
    format: 'csv' | 'xlsx' | 'pdf',
    filters?: {
      reportType?: 'agreements' | 'recipients' | 'team' | 'usage' | 'payments' | 'audit';
      fromDate?: string;
      toDate?: string;
      status?: string;
      teamMemberId?: string;
      search?: string;
    },
  ) {
    const qs = new URLSearchParams({ format });
    if (filters?.reportType) qs.set('reportType', filters.reportType);
    if (filters?.fromDate) qs.set('fromDate', filters.fromDate);
    if (filters?.toDate) qs.set('toDate', filters.toDate);
    if (filters?.status && filters.status !== 'All') qs.set('status', filters.status);
    if (filters?.teamMemberId) qs.set('teamMemberId', filters.teamMemberId);
    if (filters?.search) qs.set('search', filters.search);
    const res = await fetch(`${API_BASE}/reports/export?${qs.toString()}`, {
      credentials: 'include',
    });
    if (!res.ok) {
      const data = await parseJsonSafe(res);
      throw new Error(data.message || `Failed to export ${format.toUpperCase()} report.`);
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gsign-${filters?.reportType || 'agreements'}-report.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async getPlatformReports(filters?: { fromDate?: string; toDate?: string }) {
    const qs = new URLSearchParams();
    if (filters?.fromDate) qs.set('fromDate', filters.fromDate);
    if (filters?.toDate) qs.set('toDate', filters.toDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/reports/platform${suffix}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load platform reports.');
    return data;
  },

  // 16. WhatsApp Business Cloud API Extensions
  async getWhatsAppTemplates() {
    const res = await fetch(`${API_BASE}/ai/whatsapp/templates`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load WhatsApp templates.');
    return Array.isArray(data) ? data : [];
  },

  async upsertWhatsAppTemplate(payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/ai/whatsapp/templates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to save WhatsApp template.');
    return data;
  },

  async getWhatsAppMessages(agreementId?: string) {
    const suffix = agreementId ? `?agreementId=${encodeURIComponent(agreementId)}` : '';
    const res = await fetch(`${API_BASE}/ai/whatsapp/messages${suffix}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load WhatsApp message history.');
    return Array.isArray(data) ? data : [];
  },

  async retryWhatsAppMessage(id: string) {
    const res = await fetch(`${API_BASE}/ai/whatsapp/messages/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to retry WhatsApp message.');
    return data;
  },

  async sendWhatsAppAgreementMessage(payload: {
    templateKey: 'agreement_invitation' | 'agreement_reminder' | 'agreement_completed' | 'agreement_rejected' | 'agreement_expired';
    recipientPhone: string;
    variables: Record<string, string>;
    agreementId?: string;
    recipientId?: string;
    idempotencyKey?: string;
  }) {
    const res = await fetch(`${API_BASE}/ai/whatsapp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to send WhatsApp message.');
    return data;
  },

  // 17. Support Desk
  async getSupportDashboard() {
    const res = await fetch(`${API_BASE}/support-desk/dashboard`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load Support Desk dashboard.');
    return data;
  },

  async getSupportReports() {
    const res = await fetch(`${API_BASE}/support-desk/reports`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load Support Desk reports.');
    return data;
  },

  async getSupportStaff() {
    const res = await fetch(`${API_BASE}/support-desk/staff`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load support staff.');
    return Array.isArray(data) ? data : [];
  },

  async getMySupportTickets(filters?: { search?: string; status?: string }) {
    const qs = new URLSearchParams();
    if (filters?.search) qs.set('search', filters.search);
    if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/support-desk/tickets/my${suffix}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load your support tickets.');
    return Array.isArray(data) ? data : [];
  },

  async getAllSupportTickets(filters?: {
    search?: string;
    status?: string;
    priority?: string;
    category?: string;
    assigned_to?: string;
    overdue?: boolean;
  }) {
    const qs = new URLSearchParams();
    if (filters?.search) qs.set('search', filters.search);
    if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
    if (filters?.priority && filters.priority !== 'all') qs.set('priority', filters.priority);
    if (filters?.category && filters.category !== 'all') qs.set('category', filters.category);
    if (filters?.assigned_to && filters.assigned_to !== 'all') qs.set('assigned_to', filters.assigned_to);
    if (filters?.overdue) qs.set('overdue', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/support-desk/tickets${suffix}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load support tickets.');
    return Array.isArray(data) ? data : [];
  },

  async createSupportTicket(payload: {
    subject: string;
    description: string;
    category: string;
    priority: string;
    attachments?: File[];
  }) {
    const form = new FormData();
    form.append('subject', payload.subject);
    form.append('description', payload.description);
    form.append('category', payload.category);
    form.append('priority', payload.priority);
    for (const file of payload.attachments || []) {
      form.append('attachments', file);
    }
    const res = await fetch(`${API_BASE}/support-desk/tickets`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create support ticket.');
    return data;
  },

  async getSupportTicketDetail(ticketId: string) {
    const res = await fetch(`${API_BASE}/support-desk/tickets/${encodeURIComponent(ticketId)}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load support ticket details.');
    return data;
  },

  async updateSupportTicket(
    ticketId: string,
    payload: { status?: string; priority?: string; assigned_to_user_id?: string | null },
  ) {
    const res = await fetch(`${API_BASE}/support-desk/tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update support ticket.');
    return data;
  },

  async addSupportTicketMessage(
    ticketId: string,
    payload: { body: string; is_internal_note?: boolean; attachments?: File[] },
  ) {
    const form = new FormData();
    form.append('body', payload.body);
    form.append('is_internal_note', payload.is_internal_note ? 'true' : 'false');
    for (const file of payload.attachments || []) {
      form.append('attachments', file);
    }
    const res = await fetch(`${API_BASE}/support-desk/tickets/${encodeURIComponent(ticketId)}/messages`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to post ticket message.');
    return data;
  },

  async downloadSupportAttachment(ticketId: string, attachmentId: string, fileName: string) {
    const res = await fetch(
      `${API_BASE}/support-desk/tickets/${encodeURIComponent(ticketId)}/attachments/${encodeURIComponent(attachmentId)}/download`,
      { credentials: 'include' },
    );
    if (!res.ok) {
      const data = await parseJsonSafe(res);
      throw new Error(data.message || 'Failed to download attachment.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async getSupportKbArticles(filters?: { search?: string; category?: string }) {
    const qs = new URLSearchParams();
    if (filters?.search) qs.set('search', filters.search);
    if (filters?.category && filters.category !== 'All') qs.set('category', filters.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/support-desk/kb${suffix}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load Knowledge Base articles.');
    return Array.isArray(data) ? data : [];
  },

  async createSupportKbArticle(payload: {
    title: string;
    category: string;
    summary?: string;
    content: string;
    is_published?: boolean;
  }) {
    const res = await fetch(`${API_BASE}/support-desk/kb`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to publish Knowledge Base article.');
    return data;
  },

  async getSupportFeatureRequests() {
    const res = await fetch(`${API_BASE}/support-desk/feature-requests`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load feature requests.');
    return Array.isArray(data) ? data : [];
  },

  async createSupportFeatureRequest(payload: {
    title: string;
    description: string;
    category?: string;
  }) {
    const res = await fetch(`${API_BASE}/support-desk/feature-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to submit feature request.');
    return data;
  },

  async reviewSupportFeatureRequest(
    requestId: string,
    payload: { status: string; admin_notes?: string },
  ) {
    const res = await fetch(
      `${API_BASE}/support-desk/feature-requests/${encodeURIComponent(requestId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to review feature request.');
    return data;
  },

  // 18. Agreement Modification Requests & Versioning
  async submitSigningModificationRequest(
    token: string,
    payload: {
      field_or_section: string;
      current_value?: string;
      requested_value: string;
      reason: string;
      attachment?: File | null;
    },
  ) {
    const form = new FormData();
    form.append('field_or_section', payload.field_or_section);
    form.append('current_value', payload.current_value || '');
    form.append('requested_value', payload.requested_value);
    form.append('reason', payload.reason);
    if (payload.attachment) {
      form.append('attachment', payload.attachment);
    }
    const res = await fetch(
      `${API_BASE}/signing/portal/${encodeURIComponent(token)}/modification-requests`,
      {
        method: 'POST',
        body: form,
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to submit modification request.');
    return data;
  },

  async reviewUpdatedAgreementVersion(token: string, reviewedVersion: number) {
    const res = await fetch(
      `${API_BASE}/signing/portal/${encodeURIComponent(token)}/review-version`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewed_version: reviewedVersion }),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to acknowledge updated version.');
    return data;
  },

  async downloadPortalModificationAttachment(token: string, requestId: string, fileName: string) {
    const res = await fetch(
      `${API_BASE}/signing/portal/${encodeURIComponent(token)}/modification-requests/${encodeURIComponent(requestId)}/attachment`,
    );
    if (!res.ok) {
      const data = await parseJsonSafe(res);
      throw new Error(data.message || 'Failed to download attachment.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async getPendingModificationRequests() {
    const res = await fetch(`${API_BASE}/agreements/modification-requests/pending`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load modification requests.');
    return Array.isArray(data) ? data : [];
  },

  async getAgreementModificationRequests(agreementId: string) {
    const res = await fetch(
      `${API_BASE}/agreements/${encodeURIComponent(agreementId)}/modification-requests`,
      { credentials: 'include' },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load agreement modification history.');
    return data;
  },

  async approveModificationRequest(
    agreementId: string,
    requestId: string,
    payload: {
      owner_response?: string;
      apply_correction?: boolean;
      updated_content?: string;
      updated_fee_amount?: number;
      updated_period?: string;
    },
  ) {
    const res = await fetch(
      `${API_BASE}/agreements/${encodeURIComponent(agreementId)}/modification-requests/${encodeURIComponent(requestId)}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to approve modification request.');
    return data;
  },

  async rejectModificationRequest(agreementId: string, requestId: string, reason: string) {
    const res = await fetch(
      `${API_BASE}/agreements/${encodeURIComponent(agreementId)}/modification-requests/${encodeURIComponent(requestId)}/reject`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reason }),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to reject modification request.');
    return data;
  },

  async downloadOwnerModificationAttachment(agreementId: string, requestId: string, fileName: string) {
    const res = await fetch(
      `${API_BASE}/agreements/${encodeURIComponent(agreementId)}/modification-requests/${encodeURIComponent(requestId)}/attachment`,
      { credentials: 'include' },
    );
    if (!res.ok) {
      const data = await parseJsonSafe(res);
      throw new Error(data.message || 'Failed to download attachment.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // --- EMPLOYEES ---
  async getEmployeeSettings() {
    const res = await fetch(`${API_BASE}/employees/settings`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load employee settings.');
    return data as { auto_create_employee_on_offer_sign: boolean };
  },

  async updateEmployeeSettings(autoCreate: boolean) {
    const res = await fetch(`${API_BASE}/employees/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ auto_create_employee_on_offer_sign: autoCreate }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update employee settings.');
    return data;
  },

  async listEmployees(params: { search?: string; status?: string; department?: string; sort?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.status) qs.set('status', params.status);
    if (params.department) qs.set('department', params.department);
    if (params.sort) qs.set('sort', params.sort);
    const res = await fetch(`${API_BASE}/employees${qs.toString() ? `?${qs}` : ''}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load employees.');
    return data;
  },

  async getEmployee(id: string) {
    const res = await fetch(`${API_BASE}/employees/${encodeURIComponent(id)}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load employee profile.');
    return data;
  },

  async createEmployee(payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create employee.');
    return data;
  },

  async createEmployeeFromOffer(agreementId: string) {
    const res = await fetch(`${API_BASE}/employees/from-offer/${encodeURIComponent(agreementId)}`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to convert Offer Letter to Employee.');
    return data;
  },

  async updateEmployee(id: string, payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/employees/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update employee.');
    return data;
  },

  async archiveEmployee(id: string) {
    const res = await fetch(`${API_BASE}/employees/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to archive employee.');
    return data;
  },

  // --- DOCUMENT VAULT ---
  async listVaultDocuments(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v)));
    const res = await fetch(`${API_BASE}/vault/documents${qs.toString() ? `?${qs}` : ''}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load vault documents.');
    return data;
  },

  async uploadVaultDocument(file: File, meta: Record<string, any>) {
    const DIRECT_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
    if (file.size > DIRECT_UPLOAD_MAX_BYTES) {
      const presignRes = await fetch(`${API_BASE}/vault/documents/presign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          file_name: file.name,
          mime_type: file.type || 'application/octet-stream',
          byte_size: file.size,
          owner_type: meta.owner_type,
        }),
      });
      const presign = await parseJsonSafe(presignRes);
      if (!presignRes.ok) {
        throw new Error(presign.message || 'Failed to prepare large file upload.');
      }
      if (presign.mode !== 'presigned' || !presign.uploadUrl) {
        throw new Error(
          'File exceeds the 4 MB direct upload limit. Please upload a file under 4 MB.',
        );
      }

      let putRes: Response;
      try {
        putRes = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': presign.contentType || file.type || 'application/octet-stream' },
          body: file,
        });
      } catch {
        throw new Error(
          'Direct storage upload was blocked (CORS/network). Please upload a file under 4 MB.',
        );
      }
      if (!putRes.ok) {
        throw new Error(`Storage upload failed (HTTP ${putRes.status}).`);
      }

      const completeRes = await fetch(`${API_BASE}/vault/documents/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...meta,
          storage_key: presign.storageKey,
          storage_bucket: presign.bucket,
          file_name: file.name,
          mime_type: presign.contentType || file.type || 'application/octet-stream',
          byte_size: file.size,
        }),
      });
      const completed = await parseJsonSafe(completeRes);
      if (!completeRes.ok) {
        throw new Error(completed.message || 'Failed to finalize document upload.');
      }
      return completed;
    }

    const form = new FormData();
    form.append('file', file);
    Object.entries(meta).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') form.append(k, String(v));
    });
    const res = await fetch(`${API_BASE}/vault/documents`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to upload document.');
    return data;
  },

  async downloadVaultDocument(id: string, fileName: string, inline = false) {
    const res = await fetch(
      `${API_BASE}/vault/documents/${encodeURIComponent(id)}/download${inline ? '?inline=1' : ''}`,
      { credentials: 'include' },
    );
    if (!res.ok) {
      const data = await parseJsonSafe(res);
      throw new Error(data.message || 'Failed to download document.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    if (inline) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    }
  },

  async verifyVaultDocument(id: string, status: 'verified' | 'rejected', comment?: string) {
    const res = await fetch(`${API_BASE}/vault/documents/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status, comment }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to verify document.');
    return data;
  },

  async bulkVerifyVaultDocuments(ids: string[], status: 'verified' | 'rejected', comment?: string) {
    const res = await fetch(`${API_BASE}/vault/documents/bulk-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ ids, status, comment }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Bulk verification failed.');
    return data;
  },

  async deleteVaultDocument(id: string) {
    const res = await fetch(`${API_BASE}/vault/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to delete document.');
    return data;
  },

  // --- EMPLOYEE ONBOARDING ---
  async listOnboardings(params: { status?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    const res = await fetch(`${API_BASE}/onboarding${qs.toString() ? `?${qs}` : ''}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load onboarding records.');
    return data;
  },

  async createOnboarding(payload: { employee_id: string; joining_date?: string; required_categories?: string[] }) {
    const res = await fetch(`${API_BASE}/onboarding`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to start onboarding.');
    return data;
  },

  async getOnboarding(id: string) {
    const res = await fetch(`${API_BASE}/onboarding/${encodeURIComponent(id)}`, { credentials: 'include' });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load onboarding details.');
    return data;
  },

  async updateOnboarding(id: string, payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/onboarding/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update onboarding.');
    return data;
  },

  async updateOnboardingTask(id: string, taskId: string, status: string) {
    const res = await fetch(
      `${API_BASE}/onboarding/${encodeURIComponent(id)}/tasks/${encodeURIComponent(taskId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status }),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update onboarding task.');
    return data;
  },

  async revokeOnboardingToken(id: string) {
    const res = await fetch(`${API_BASE}/onboarding/${encodeURIComponent(id)}/revoke-token`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to revoke onboarding token.');
    return data;
  },

  async regenerateOnboardingToken(id: string) {
    const res = await fetch(`${API_BASE}/onboarding/${encodeURIComponent(id)}/regenerate-token`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to regenerate onboarding token.');
    return data;
  },

  async getPublicOnboardingPortal(token: string) {
    const res = await fetch(`${API_BASE}/onboarding/portal/${encodeURIComponent(token)}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Invalid or expired onboarding link.');
    return data;
  },

  async uploadPublicOnboardingDocument(token: string, file: File, meta: Record<string, any>) {
    const form = new FormData();
    form.append('file', file);
    Object.entries(meta).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') form.append(k, String(v));
    });
    const res = await fetch(`${API_BASE}/onboarding/portal/${encodeURIComponent(token)}/documents`, {
      method: 'POST',
      body: form,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to upload onboarding document.');
    return data;
  },

  async completePublicOnboardingTask(token: string, taskId: string) {
    const res = await fetch(
      `${API_BASE}/onboarding/portal/${encodeURIComponent(token)}/tasks/${encodeURIComponent(taskId)}/complete`,
      { method: 'POST' },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to complete onboarding task.');
    return data;
  },

  // --- OPERATIONAL TRACKING & NOTES ---
  async getOperationsDashboard(params: { fromDate?: string; toDate?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    const res = await fetch(`${API_BASE}/operations/dashboard${qs.toString() ? `?${qs}` : ''}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load operations dashboard.');
    return data;
  },

  async listOperationalTasks(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v)));
    const res = await fetch(`${API_BASE}/operations/tasks${qs.toString() ? `?${qs}` : ''}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load operational tasks.');
    return data;
  },

  async createOperationalTask(payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/operations/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create operational task.');
    return data;
  },

  async updateOperationalTask(id: string, payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/operations/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update operational task.');
    return data;
  },

  async exportOperationalTasksCsv() {
    const res = await fetch(`${API_BASE}/operations/export/csv`, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to export CSV.');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gsign-operational-tasks.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async listOperationalNotes(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v)));
    const res = await fetch(`${API_BASE}/operations/notes${qs.toString() ? `?${qs}` : ''}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load internal notes.');
    return data;
  },

  async createOperationalNote(payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/operations/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create internal note.');
    return data;
  },

  async updateOperationalNote(id: string, payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/operations/notes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update internal note.');
    return data;
  },

  // --- INTERVIEW APPOINTMENT SCHEDULING ---
  async listInterviewAppointments(params: { status?: string; submissionId?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.submissionId) qs.set('submissionId', params.submissionId);
    const res = await fetch(
      `${API_BASE}/interview-forms/appointments${qs.toString() ? `?${qs}` : ''}`,
      { credentials: 'include' },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load interview appointments.');
    return data;
  },

  async getInterviewAppointmentHistory(appointmentId: string) {
    const res = await fetch(
      `${API_BASE}/interview-forms/appointments/${encodeURIComponent(appointmentId)}/history`,
      { credentials: 'include' },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load appointment history.');
    return data;
  },

  async scheduleInterviewAppointment(payload: Record<string, any>) {
    const res = await fetch(`${API_BASE}/interview-forms/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to schedule interview.');
    return data;
  },

  async rescheduleInterviewAppointment(appointmentId: string, payload: Record<string, any>) {
    const res = await fetch(
      `${API_BASE}/interview-forms/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to reschedule interview.');
    return data;
  },

  async cancelInterviewAppointment(appointmentId: string, reason?: string) {
    const res = await fetch(
      `${API_BASE}/interview-forms/appointments/${encodeURIComponent(appointmentId)}/cancel`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reason }),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to cancel interview.');
    return data;
  },

  async completeInterviewAppointment(appointmentId: string, notes?: string) {
    const res = await fetch(
      `${API_BASE}/interview-forms/appointments/${encodeURIComponent(appointmentId)}/complete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ notes }),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to mark interview completed.');
    return data;
  },

  async sendInterviewReminder(appointmentId: string) {
    const res = await fetch(
      `${API_BASE}/interview-forms/appointments/${encodeURIComponent(appointmentId)}/remind`,
      {
        method: 'POST',
        credentials: 'include',
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to send interview reminder.');
    return data;
  },

  // --- AI AGREEMENT UNDERSTANDING & RISK REVIEW ---
  async runAiAgreementReview(payload: {
    agreementId?: string;
    sourceTitle?: string;
    documentText?: string;
    jurisdiction?: string;
    documentContext?: string;
  }) {
    const res = await fetch(`${API_BASE}/ai/agreement-review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'AI agreement review failed.');
    return data;
  },

  async uploadAndReviewAgreement(
    file: File,
    meta: { sourceTitle?: string; jurisdiction?: string; documentContext?: string } = {},
  ) {
    const form = new FormData();
    form.append('file', file);
    if (meta.sourceTitle) form.append('sourceTitle', meta.sourceTitle);
    if (meta.jurisdiction) form.append('jurisdiction', meta.jurisdiction);
    if (meta.documentContext) form.append('documentContext', meta.documentContext);
    const res = await fetch(`${API_BASE}/ai/agreement-review/upload`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to upload and review agreement.');
    return data;
  },

  async listAiAgreementReviews(agreementId?: string) {
    const qs = agreementId ? `?agreementId=${encodeURIComponent(agreementId)}` : '';
    const res = await fetch(`${API_BASE}/ai/agreement-reviews${qs}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load AI reviews.');
    return data;
  },

  // --- COMPLETED AGREEMENT SHARE & EMAIL ---
  async listAgreementShareLinks(agreementId: string) {
    const res = await fetch(
      `${API_BASE}/documents/agreements/${encodeURIComponent(agreementId)}/share-links`,
      { credentials: 'include' },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load share links.');
    return data;
  },

  async createAgreementShareLink(agreementId: string, payload: Record<string, any> = {}) {
    const res = await fetch(
      `${API_BASE}/documents/agreements/${encodeURIComponent(agreementId)}/share-links`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create share link.');
    return data;
  },

  async revokeAgreementShareLink(linkId: string) {
    const res = await fetch(
      `${API_BASE}/documents/share-links/${encodeURIComponent(linkId)}/revoke`,
      {
        method: 'POST',
        credentials: 'include',
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to revoke share link.');
    return data;
  },

  async emailCompletedAgreement(agreementId: string, payload: Record<string, any>) {
    const res = await fetch(
      `${API_BASE}/documents/agreements/${encodeURIComponent(agreementId)}/email-completed`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to email completed agreement.');
    return data;
  },

  async getPublicSharedAgreement(token: string, passcode?: string) {
    const qs = passcode ? `?passcode=${encodeURIComponent(passcode)}` : '';
    const res = await fetch(`${API_BASE}/documents/shared/${encodeURIComponent(token)}${qs}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load shared agreement.');
    return data;
  },

  getPublicSharedAgreementDownloadUrl(token: string, passcode?: string) {
    const qs = passcode ? `?passcode=${encodeURIComponent(passcode)}` : '';
    return `${API_BASE}/documents/shared/${encodeURIComponent(token)}/download${qs}`;
  },

  // --- DRAFT PDF & SCANNED AGREEMENT REVIEW ---
  async listDraftReviews(status?: string) {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`${API_BASE}/agreements/draft-reviews${qs}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load draft reviews.');
    return data;
  },

  async getDraftReview(reviewId: string) {
    const res = await fetch(`${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}`, {
      credentials: 'include',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load draft review.');
    return data;
  },

  async createDraftReview(payload: {
    agreement_id?: string;
    title: string;
    description?: string;
    draft_source?: 'prepared' | 'uploaded_pdf';
  }) {
    const res = await fetch(`${API_BASE}/agreements/draft-reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create draft review.');
    return data;
  },

  async uploadDraftReviewFile(reviewId: string, kind: 'draft' | 'scanned', file: File) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(
      `${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}/upload/${kind}`,
      {
        method: 'POST',
        credentials: 'include',
        body: form,
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || `Failed to upload ${kind} file.`);
    return data;
  },

  async generateDraftReviewPdf(reviewId: string) {
    const res = await fetch(
      `${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}/generate-pdf`,
      {
        method: 'POST',
        credentials: 'include',
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to generate draft PDF.');
    return data;
  },

  async sendDraftForReview(
    reviewId: string,
    payload: { reviewers: Array<{ name: string; email: string }>; message?: string; send_emails?: boolean },
  ) {
    const res = await fetch(
      `${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}/send`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to send draft for review.');
    return data;
  },

  async addDraftReviewFeedback(
    reviewId: string,
    payload: { action: 'comment' | 'changes_requested' | 'approved'; comment: string },
  ) {
    const res = await fetch(
      `${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}/feedback`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to submit review feedback.');
    return data;
  },

  async reviseDraftReview(reviewId: string, note?: string) {
    const res = await fetch(
      `${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}/revise`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ note }),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create new draft revision.');
    return data;
  },

  async approveDraftReview(reviewId: string, note?: string) {
    const res = await fetch(
      `${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ note }),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to approve draft.');
    return data;
  },

  async finaliseDraftReview(reviewId: string, note?: string) {
    const res = await fetch(
      `${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}/finalise`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ note }),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to finalise draft.');
    return data;
  },

  getDraftReviewFileUrl(reviewId: string, kind: 'draft' | 'scanned') {
    return `${API_BASE}/agreements/draft-reviews/${encodeURIComponent(reviewId)}/files/${kind}`;
  },

  async getPublicDraftReview(token: string) {
    const res = await fetch(`${API_BASE}/agreements/draft-reviews/public/${encodeURIComponent(token)}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load draft review.');
    return data;
  },

  async submitPublicDraftReviewFeedback(
    token: string,
    payload: { action: 'comment' | 'changes_requested' | 'approved'; comment: string },
  ) {
    const res = await fetch(
      `${API_BASE}/agreements/draft-reviews/public/${encodeURIComponent(token)}/respond`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to submit review response.');
    return data;
  },

  getPublicDraftReviewFileUrl(token: string, kind: 'draft' | 'scanned') {
    return `${API_BASE}/agreements/draft-reviews/public/${encodeURIComponent(token)}/files/${kind}`;
  },

  // --- BUSINESS GST & PAYMENT INVOICES ---

  async listBusinessInvoices(params?: { kind?: string; status?: string; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.kind) qs.set('kind', params.kind);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/invoices${suffix}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load invoices.');
    return data;
  },

  async getBusinessInvoice(id: string) {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load invoice.');
    return data;
  },

  async createBusinessInvoice(payload: any) {
    const res = await fetch(`${API_BASE}/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create invoice.');
    return data;
  },

  async finalizeBusinessInvoice(id: string) {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}/finalize`, {
      method: 'POST',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to finalize invoice.');
    return data;
  },

  async cancelBusinessInvoice(id: string) {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to cancel invoice.');
    return data;
  },

  async issueInvoiceCreditNote(id: string, reason?: string) {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}/credit-note`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to issue credit note.');
    return data;
  },

  async recordBusinessInvoicePayment(id: string, payload: any) {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to record payment.');
    return data;
  },

  getBusinessInvoicePdfUrl(id: string) {
    return `${API_BASE}/invoices/${encodeURIComponent(id)}/pdf`;
  },

  async shareBusinessInvoice(id: string) {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}/share`, {
      method: 'POST',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create share link.');
    return data;
  },

  async shareBusinessInvoiceEmail(id: string, payload: { recipient_email: string; recipient_name?: string; message?: string }) {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}/share-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to email invoice.');
    return data;
  },

  async listInvoiceCustomers(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    const res = await fetch(`${API_BASE}/invoices/customers${qs}`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load customers.');
    return data;
  },

  async createInvoiceCustomer(payload: any) {
    const res = await fetch(`${API_BASE}/invoices/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to create customer.');
    return data;
  },

  async updateInvoiceCustomer(customerId: string, payload: any) {
    const res = await fetch(`${API_BASE}/invoices/customers/${encodeURIComponent(customerId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to update customer.');
    return data;
  },

  async deleteInvoiceCustomer(customerId: string) {
    const res = await fetch(`${API_BASE}/invoices/customers/${encodeURIComponent(customerId)}`, {
      method: 'DELETE',
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to delete customer.');
    return data;
  },

  async getGstSummary() {
    const res = await fetch(`${API_BASE}/invoices/reports/gst-summary`);
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data.message || 'Failed to load GST summary.');
    return data;
  },
};
