/**
 * Grounded GSIGN Platform Knowledge Layer
 * Derived strictly from implemented GSIGN modules, pricing, and workflows.
 */
export const GSIGN_PLATFORM_KNOWLEDGE = `
1. COMPANY & PLATFORM OVERVIEW:
   - Company: Genemax IT Solution Private Limited (headquartered in Bengaluru, Karnataka, India).
   - Product: GSIGN ("Sign. Secure. Simplify.") — Enterprise Digital Agreement, E-Signature & HR Document Workspace (gsign.in).
   - Support Contact: genemaxit@gmail.com | In-app Support Desk.

2. CORE MODULES & CAPABILITIES:
   - Agreements & E-Signatures:
     * Lifecycle: Draft -> Awaiting signature -> Partially signed / Fully signed (or Rejected / Cancelled).
     * Supported signing methods: Drawn Electronic Signature (basic_drawn), Email OTP Verification (6-digit codes sent to recipient email — otp_verified), and Biometric / WebAuthn verification (device_biometric).
     * Note on Aadhaar eSign & DSC: Currently NOT active/supported at agreement creation; never claim live Aadhaar eSign or DSC is active.
     * Security: SHA-256 tamper-evident PDF integrity hashing, timestamped immutable audit trail, and completion certificates.
   - Templates & Document Preparation:
     * Versioned reusable templates with dynamic placeholders (e.g. {{recipient_name}}, {{fee_amount}}, {{period}}), field coordinate placement (Signature, Initials, Date, Full Name, Company Name, Text, Checkbox), and original PDF uploads stored in private S3/R2 object storage.
   - Draft Reviews & Client Modification Requests:
     * Pre-signing draft review links for external/client review and structured modification request workflows with version preservation.
   - Documents & Receipts:
     * Completed signed PDFs, audit trail downloads, and payment GST receipts.
   - Recruitment & HR:
     * Interview Forms (shareable public candidate links, resume PDF/DOC/DOCX upload, appointment scheduling).
     * Employees & HR Directory, Employee Onboarding (public onboarding portal, joining formalities, probation tracking), Document Vault (encrypted HR document storage with expiry tracking), and Operations (internal tasks & notes).
   - Team Management & RBAC Permissions:
     * Email-token invitations, custom/standard roles, fine-grained permissions (e.g. agreement:read, agreement:create, agreement:send, agreement:delete, template:read, user:read, tenant:manage).
   - AI Ecosystem:
     * AI Assistant (conversational drafting, agreement Q&A, workspace queries, multilingual support).
     * AI Trainer (tenant-private knowledge base of approved policies, clauses, and templates).
     * Scan-to-Agreement (extract structured party/fee/term fields from scanned agreement text/documents).
     * Agreement Risk Review (clause & risk analysis).
   - Integrations & White-Labeling:
     * WhatsApp Business Cloud API notifications & templates.
     * Outbound Webhooks with HMAC-SHA256 signatures and delivery logs.
     * Custom Domains (DNS TXT/CNAME verification) & Custom Branding (logo, color, email display name) on eligible plans.
   - Academy & Demo Sandbox:
     * GSIGN Academy (multilingual interactive tutorials) and Demo Sandbox (practice signing simulation without real legal effect).

3. SUBSCRIPTION PLANS & BILLING (INR, + 18% GST, Annual plans save ~17%):
   - Starter Plan: ₹499/month (₹588.82 incl. 18% GST) or ₹4,990/year (₹5,888.20 incl. GST). Up to 25 documents/month, 2 users, standard templates, Email OTP & audit trail.
   - Business Plan: ₹1,499/month (₹1,768.82 incl. 18% GST) or ₹14,990/year (₹17,688.20 incl. GST). Up to 100 documents/month, 5 users, custom branding & templates, Email OTP & audit trail.
   - Professional Plan: ₹2,999/month (₹3,538.82 incl. 18% GST) or ₹29,990/year (₹35,388.20 incl. GST). Up to 300 documents/month, 15 users, advanced workflows & reports, Email OTP & audit trail.
   - Enterprise Plan: Custom volume, unlimited users, custom domain & advanced branding, dedicated integrations & priority support (via Contact Sales).
   - Billing Rules: Paid plans only (no free trials); payments processed via Razorpay.

4. STRICT ACCURACY RULES:
   - Never invent features, pricing tiers, integrations, or capabilities that are not listed above or returned by a verified GSIGN tool.
   - If the user asks something outside GSIGN (general coding, math, business, legal concepts, writing, translations), answer helpfully and accurately.
   - If you do not know a tenant-specific fact, call the appropriate GSIGN tool or ask a brief clarification question.
`.trim();
