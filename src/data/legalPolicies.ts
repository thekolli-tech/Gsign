export type LegalPolicySlug =
  | 'terms'
  | 'privacy'
  | 'electronic-signature-disclosure'
  | 'ai-usage'
  | 'acceptable-use'
  | 'cookies'
  | 'subscription-refunds'
  | 'retention-deletion'
  | 'data-processing-agreement'
  | 'security'
  | 'grievance'
  | 'disclaimer';

export interface LegalPolicySection {
  heading: string;
  body?: string;
  bullets?: string[];
}

export interface LegalPolicyDocument {
  slug: LegalPolicySlug;
  number: string;
  title: string;
  shortTitle: string;
  path: string;
  contactEmail: string;
  intro: string;
  sections: LegalPolicySection[];
}

export const LEGAL_EFFECTIVE_DATE = '09 December 2026';

export const LEGAL_REFERENCE_SOURCES: Array<{ title: string; url: string }> = [
  { title: 'India Code — Information Technology Act, 2000', url: 'https://www.indiacode.nic.in/' },
  { title: 'MeitY — Digital Personal Data Protection Act and Rules', url: 'https://www.meity.gov.in/' },
  { title: 'Controller of Certifying Authorities — eSign & DSC Information', url: 'https://cca.gov.in/' },
  { title: 'CERT-In — Directions and Cybersecurity Advisories', url: 'https://www.cert-in.org.in/' },
  { title: 'Department of Consumer Affairs — Consumer Protection Resources', url: 'https://consumeraffairs.nic.in/' },
  { title: 'MCA — Company and Registered Office Records', url: 'https://www.mca.gov.in/' },
];

export const LEGAL_POLICIES: LegalPolicyDocument[] = [
  {
    slug: 'terms',
    number: '01',
    title: 'Terms and Conditions',
    shortTitle: 'Terms & Conditions',
    path: '/legal/terms',
    contactEmail: 'legal@gsign.in',
    intro:
      'These Terms and Conditions govern access to and use of GSign, operated by Genemax IT Solution Private Limited ("Genemax", "GSign", "we", "us", or "our"). By registering, accessing, purchasing, or using GSign, you agree to these Terms.',
    sections: [
      {
        heading: '1. Services',
        body: 'GSign provides software technology services including AI-assisted agreement and document generation (INK AI), reusable templates, document editing, electronic-signing workflows, document sharing and approvals, scanning and text extraction, multi-language assistance, document storage, and integrations with third-party providers. Features may evolve, be added, or be updated over time.',
      },
      {
        heading: '2. User Eligibility',
        body: 'Users must be at least 18 years old to independently register and use GSign. Users must provide accurate details, hold legal authority to represent their organisation, and possess authority to create, upload, share, or sign the documents they process.',
      },
      {
        heading: '3. Account Responsibilities',
        body: 'Users are responsible for maintaining account confidentiality, protecting login credentials and OTPs, keeping account details accurate, preventing unauthorised access, and promptly reporting suspected compromise. Credential sharing or impersonation is strictly prohibited.',
      },
      {
        heading: '4. AI-Generated Documents',
        body: 'AI-generated content from INK AI may contain errors, omissions, or outdated provisions. Users must independently review and approve every generated document—verifying party names, commercial values, dates, clauses, and statutory requirements—before signing or sharing. INK AI is not a substitute for qualified legal advice.',
      },
      {
        heading: '5. Electronic Signatures',
        body: 'GSign facilitates electronic-signing workflows such as drawn ink, typed monograms, Email OTP verification, and WebAuthn device/biometric confirmation where supported. Legal validity depends on applicable law, signer authentication, affirmative consent, document category, and circumstances. Not every signing method is equivalent to a licensed Certifying Authority Digital Signature Certificate (DSC) or Aadhaar eSign.',
      },
      {
        heading: '6. User Documents',
        body: 'Customers retain ownership of agreements and files they upload or create, subject to third-party rights. Users grant GSign a limited licence to host, process, transmit, and display documents strictly to deliver requested services, maintain security, and fulfil legal obligations.',
      },
      {
        heading: '7. Prohibited Activities',
        bullets: [
          'Uploading forged, fabricated, or fraudulent documents or impersonating another person.',
          'Collecting signatures without authority or affirmative signer consent.',
          'Uploading malware, violating intellectual property or privacy rights, or circumventing security or billing controls.',
          'Using INK AI to generate unlawful, deceptive, or impersonating agreements.',
        ],
      },
      {
        heading: '8. Subscription and Payments',
        body: 'Paid workspaces are governed by plan pricing, 18% GST invoicing, document quotas, AI allowances, and cancellation/refund rules set out in our Subscription, Billing and Refund Policy.',
      },
      {
        heading: '9. Third-Party Services',
        body: 'GSign integrates with authorised cloud hosting, AI inference, payment gateway (Razorpay), messaging (Email/WhatsApp), and identity providers, each subject to its own service terms and availability.',
      },
      {
        heading: '10. Suspension and Termination',
        body: 'GSign may restrict, suspend, or terminate access where reasonably necessary due to suspected fraud, unlawful use, security threats, non-payment, or material breach of these Terms.',
      },
      {
        heading: '11. Intellectual Property',
        body: 'GSign’s platform software, branding, INK companion assets, original templates, UI designs, and proprietary workflows remain the intellectual property of Genemax IT Solution Private Limited or its licensors.',
      },
      {
        heading: '12. Service Availability & Limitation of Liability',
        body: 'While GSign aims for high reliability, uninterrupted error-free operation is not guaranteed. To the maximum extent permitted by applicable law, GSign is not liable for indirect or consequential losses resulting from misuse, inaccurate user inputs, or unreviewed documents.',
      },
      {
        heading: '13. Governing Law and Jurisdiction',
        body: 'These Terms are governed by the laws of India. Subject to applicable law, courts having competent jurisdiction in Bengaluru, Karnataka, India shall have jurisdiction over disputes.',
      },
    ],
  },
  {
    slug: 'privacy',
    number: '02',
    title: 'Privacy Policy',
    shortTitle: 'Privacy Policy',
    path: '/legal/privacy',
    contactEmail: 'privacy@gsign.in',
    intro:
      'This Privacy Policy explains how Genemax IT Solution Private Limited collects, uses, stores, processes, and protects personal information across GSign.',
    sections: [
      {
        heading: '1. Information We Collect',
        bullets: [
          'Account information: name, email address, mobile number, company/organisation details, role, and authentication records.',
          'Document information: agreements, uploaded PDFs, signatory names and contact details, field inputs, workflow events, and SHA-256 audit metadata.',
          'Technical information: IP address, browser/device metadata, operating system, login timestamps, and diagnostics.',
          'Payment information: transaction IDs, plan tier, GST billing details, and payment status processed via authorised payment gateways (card/UPI credentials are never stored directly by GSign).',
        ],
      },
      {
        heading: '2. Purpose of Processing',
        body: 'We process personal data to provision and secure accounts, generate and route agreements, capture OTP/electronic signatures, deliver notifications, process subscriptions and GST invoices, prevent fraud, provide customer support, and comply with Indian law.',
      },
      {
        heading: '3. AI Processing',
        body: 'Prompts and document snippets submitted to INK AI are transmitted over encrypted channels to contracted AI inference providers strictly to fulfil your request. Personal agreements are not used to train publicly available foundation models unless separately authorised and transparently disclosed.',
      },
      {
        heading: '4. Sharing & Disclosure',
        body: 'Information is shared only with infrastructure, AI, payment, communication, and verification subprocessors under contractual safeguards, authorised organisation administrators, and government/judicial authorities when legally compelled. We never sell personal data.',
      },
      {
        heading: '5. Document Confidentiality & Security',
        body: 'Documents are isolated per company tenant and accessible only to authorised workspace members and intended signing recipients. Safeguards include TLS encryption in transit, role-based access control, OTP authentication, audit logs, and backups.',
      },
      {
        heading: '6. Retention & User Rights',
        body: 'Data is retained only as reasonably necessary for active subscriptions, dispute resolution, security logging, and legal obligations. Subject to applicable Indian data-protection law, individuals may request access, correction, erasure, consent withdrawal, or grievance redressal via privacy@gsign.in.',
      },
      {
        heading: '7. Children’s Information & International Processing',
        body: 'GSign is not intended for independent use by individuals under 18. Where contracted infrastructure or AI providers process data outside India, GSign complies with applicable Government of India data-transfer directions.',
      },
    ],
  },
  {
    slug: 'electronic-signature-disclosure',
    number: '03',
    title: 'Electronic Signature Disclosure and Consent',
    shortTitle: 'E-Signature Disclosure',
    path: '/legal/electronic-signature-disclosure',
    contactEmail: 'legal@gsign.in',
    intro:
      'Before reviewing or executing any record through GSign’s signing workflows, signatories must read and affirmatively consent to this Electronic Signature Disclosure.',
    sections: [
      {
        heading: '1. Signer Acknowledgements',
        bullets: [
          'You consent to receive, review, and sign records electronically where legally permitted.',
          'You confirm you hold legal authority to execute the document in your personal or corporate capacity.',
          'You understand that legal validity depends on applicable statute, document type, authentication method, and circumstances.',
          'You agree that authentication events, OTP logs, IP addresses, timestamps, and SHA-256 document hashes are retained as audit evidence.',
          'You must review the entire document prior to signing and must not sign on behalf of another without valid legal authority.',
        ],
      },
      {
        heading: '2. Statutory Exclusions Under the IT Act, 2000',
        body: 'The Information Technology Act, 2000 recognises electronic records and specified electronic/digital signatures, but excludes certain categories from its electronic-record framework—including negotiable instruments (other than cheques), specified powers of attorney, trusts, wills/testamentary dispositions, and contracts for sale or conveyance of immovable property. GSign does not warrant that every uploaded document can be validly executed electronically.',
      },
      {
        heading: '3. Signing Methods & Third-Party Providers',
        body: 'GSign supports electronic acceptance (drawn signature, typed initials, Email OTP verification, and WebAuthn biometric confirmation where enabled) and may integrate with authorised eSign/DSC partners. GSign acts solely as a software technology facilitator and does not claim to be a licensed Certifying Authority under the IT Act.',
      },
    ],
  },
  {
    slug: 'ai-usage',
    number: '04',
    title: 'AI Usage Policy',
    shortTitle: 'AI Usage Policy',
    path: '/legal/ai-usage',
    contactEmail: 'legal@gsign.in',
    intro:
      'GSign integrates INK AI to assist users with agreement drafting, clause suggestions, summaries, translations, and document analysis.',
    sections: [
      {
        heading: '1. Assistive Nature & No Legal Advice',
        body: 'INK AI outputs are provided solely for drafting convenience and informational support. INK AI is not an advocate, law firm, or legal advisor, and its outputs do not constitute formal legal advice.',
      },
      {
        heading: '2. Missing-Fact Guardrails & User Verification',
        body: 'INK AI is engineered to avoid inventing missing commercial figures, dates, or party names, but automated outputs can still contain inaccuracies or omissions. Users remain solely responsible for selecting the right contract type, verifying every figure, checking state stamp-duty/registration laws, and obtaining qualified legal review before execution.',
      },
      {
        heading: '3. Prohibited AI Uses',
        body: 'Users must never use INK AI to fabricate fraudulent agreements, backdate contracts, impersonate individuals or authorities, or facilitate illegal transactions.',
      },
    ],
  },
  {
    slug: 'acceptable-use',
    number: '05',
    title: 'Acceptable Use Policy',
    shortTitle: 'Acceptable Use',
    path: '/legal/acceptable-use',
    contactEmail: 'abuse@gsign.in',
    intro:
      'All workspace administrators, team members, and external signers must use GSign lawfully and responsibly.',
    sections: [
      {
        heading: 'Prohibited Conduct',
        bullets: [
          'Creating forged agreements, fake audit certificates, or fraudulent employment/financial records.',
          'Signing without authorisation or impersonating any individual or legal entity.',
          'Uploading malware, viruses, or malicious payloads.',
          'Circumventing subscription limits, AI credit rules, OTP checks, or tenant isolation.',
          'Reverse engineering, scraping, stress-testing, or attacking GSign infrastructure.',
          'Sending unsolicited spam or unlawful harassment via Email or WhatsApp signing links.',
        ],
      },
      {
        heading: 'Enforcement & Reporting',
        body: 'GSign reserves the right to investigate abuse reports, suspend offending accounts, preserve audit logs, and report unlawful activity to competent authorities. Report suspected misuse to abuse@gsign.in.',
      },
    ],
  },
  {
    slug: 'cookies',
    number: '06',
    title: 'Cookie Policy',
    shortTitle: 'Cookie Policy',
    path: '/legal/cookies',
    contactEmail: 'privacy@gsign.in',
    intro:
      'GSign uses cookies, browser storage, and similar technologies strictly necessary for authentication, security, theme preferences, and reliable platform operation.',
    sections: [
      {
        heading: '1. Essential Storage & Cookies',
        body: 'Required for session authentication, CSRF/security protection, tenant context, and core application routing. Disabling essential cookies may prevent login or signing workflows.',
      },
      {
        heading: '2. Functional Preferences',
        body: 'Used to remember UI preferences such as light/dark theme mode (`gsign_theme`) and active workspace view state.',
      },
      {
        heading: '3. Analytics, Marketing & Third-Party Technologies',
        body: 'Optional diagnostics or third-party payment/messaging integrations (such as Razorpay checkout) may set their own security or fraud-prevention cookies under their respective privacy policies.',
      },
    ],
  },
  {
    slug: 'subscription-refunds',
    number: '07',
    title: 'Subscription, Billing and Refund Policy',
    shortTitle: 'Billing & Refunds',
    path: '/legal/subscription-refunds',
    contactEmail: 'billing@gsign.in',
    intro:
      'Transparent commercial terms governing GSign subscription plans, add-on credits, GST invoicing, cancellations, and refunds.',
    sections: [
      {
        heading: '1. Subscription Tiers & Credits',
        body: 'GSign offers Starter, Business, Professional, Complete AI, and custom Enterprise plans. Each plan states its monthly/annual base price, agreement quota, INK AI drafting allowances, and team seat limits prior to checkout.',
      },
      {
        heading: '2. Payments & 18% GST',
        body: 'Payments are processed in INR via authorised payment gateways (Razorpay). Applicable 18% Goods and Services Tax (GST) is itemized transparently before checkout and reflected on tax receipts.',
      },
      {
        heading: '3. Cancellations & Renewals',
        body: 'Workspace administrators may cancel subscriptions prior to the next billing cutoff to prevent future charges. Access continues until the end of the active paid billing period.',
      },
      {
        heading: '4. Refunds & Billing Disputes',
        body: 'Refund requests are reviewed for duplicate charges, failed transactions where funds were debited without plan activation, incorrect billing, or verified technical non-delivery. Consumed agreement credits or completed billing cycles are generally non-refundable unless required by Indian consumer law. Contact billing@gsign.in with your transaction reference.',
      },
    ],
  },
  {
    slug: 'retention-deletion',
    number: '08',
    title: 'Document Retention and Deletion Policy',
    shortTitle: 'Retention & Deletion',
    path: '/legal/retention-deletion',
    contactEmail: 'support@gsign.in',
    intro:
      'Guidelines explaining how GSign stores, retains, archives, and deletes agreements, audit trails, and account records.',
    sections: [
      {
        heading: '1. Document Ownership & Access',
        body: 'Customers retain full ownership of uploaded and created agreements. Access is restricted to authorised organisation users and verified recipients per workflow permissions.',
      },
      {
        heading: '2. Active Retention & Signed Evidence',
        body: 'Active agreements, completion certificates, and SHA-256 audit logs remain accessible during your active subscription. Customers are encouraged to download local archival copies of fully executed contracts and completion certificates.',
      },
      {
        heading: '3. Deletion Requests & Backups',
        body: 'Authorised account owners may request deletion of eligible records or workspace closure via support@gsign.in. Deletion excludes records subject to active disputes, fraud investigations, or mandatory statutory retention, and purged items clear from encrypted backups on scheduled rotation cycles.',
      },
    ],
  },
  {
    slug: 'data-processing-agreement',
    number: '09',
    title: 'Data Processing Agreement (DPA)',
    shortTitle: 'Data Processing (DPA)',
    path: '/legal/data-processing-agreement',
    contactEmail: 'privacy@gsign.in',
    intro:
      'Applies where a business Customer uses GSign to process personal information relating to its employees, candidates, vendors, clients, or counterparties.',
    sections: [
      {
        heading: '1. Roles of the Parties',
        body: 'The subscribing organisation acts as the Data Fiduciary / Controller, and Genemax IT Solution Private Limited (operating GSign) acts as the Data Processor handling personal data solely on documented Customer instructions.',
      },
      {
        heading: '2. Processor Commitments',
        bullets: [
          'Process personal data strictly to deliver contracted GSign agreement and signing services.',
          'Enforce row-level multi-tenant logical isolation, role-based access control, and security monitoring.',
          'Bind subprocessors (cloud hosting, AI inference, email/WhatsApp, payment gateways) to equivalent confidentiality and data-protection terms.',
          'Notify affected enterprise customers promptly of confirmed security incidents as required by law.',
          'Support eligible data-subject correction, access, and post-termination deletion requests.',
        ],
      },
      {
        heading: '3. Governing Law',
        body: 'This DPA is governed by the laws of India and read alongside the GSign Terms and Conditions and Privacy Policy.',
      },
    ],
  },
  {
    slug: 'security',
    number: '10',
    title: 'Security Policy',
    shortTitle: 'Security Policy',
    path: '/legal/security',
    contactEmail: 'security@gsign.in',
    intro:
      'GSign implements layered technical and organisational controls to safeguard tenant workspaces, agreements, and audit records.',
    sections: [
      {
        heading: '1. Platform Security Controls',
        bullets: [
          'HTTPS / TLS encryption for all API and client traffic in transit.',
          'Row-level multi-tenant company isolation separating workspace data.',
          'Role-based access control (RBAC) for Company Admins, Legal/HR teams, and external signers.',
          'Email OTP verification and SHA-256 cryptographic document hashing with chronological audit trails.',
          'Restricted production access, security logging, and automated database backups.',
        ],
      },
      {
        heading: '2. Security Incidents & Responsible Disclosure',
        body: 'Suspected security incidents are investigated promptly with containment and statutory notification (including CERT-In requirements where applicable). Report security vulnerabilities responsibly to security@gsign.in without conducting unauthorised testing.',
      },
    ],
  },
  {
    slug: 'grievance',
    number: '11',
    title: 'Grievance Redressal Policy',
    shortTitle: 'Grievance Redressal',
    path: '/legal/grievance',
    contactEmail: 'grievance@gsign.in',
    intro:
      'GSign provides a dedicated mechanism for users and signatories to raise complaints regarding privacy, document access, signing disputes, billing, AI content, or abuse.',
    sections: [
      {
        heading: '1. How to Submit a Grievance',
        body: 'Write to grievance@gsign.in from your registered email address including your agreement reference ID or payment transaction ID, a concise summary of the issue, and supporting evidence (never include passwords or card numbers).',
      },
      {
        heading: '2. Acknowledgement & Resolution Timelines',
        body: 'GSign acknowledges and addresses grievances within timeframes prescribed under applicable Indian law.',
      },
      {
        heading: '3. Grievance Officer Escalation',
        body: 'Grievance Desk · Genemax IT Solution Private Limited · Email: grievance@gsign.in · Jurisdiction: Bengaluru, Karnataka, India.',
      },
    ],
  },
  {
    slug: 'disclaimer',
    number: '12',
    title: 'Legal Disclaimer',
    shortTitle: 'Legal Disclaimer',
    path: '/legal/disclaimer',
    contactEmail: 'legal@gsign.in',
    intro:
      'Important disclaimers regarding the software nature of GSign, statutory execution rules, and third-party dependencies.',
    sections: [
      {
        heading: '1. Software Platform — No Legal Representation',
        body: 'GSign is a software productivity platform operated by Genemax IT Solution Private Limited. GSign is not a law firm and does not provide legal representation or an advocate-client relationship.',
      },
      {
        heading: '2. No Guarantee of Enforceability & Stamp Duty',
        body: 'Providing a template, INK AI draft, or electronic signature workflow does not guarantee legal validity or court enforceability in every jurisdiction or transaction. Users must independently confirm signatory authority, applicable state stamp duty, notarisation, and registration formalities.',
      },
      {
        heading: '3. Statutory Exclusions',
        body: 'Documents excluded under the First Schedule of the Information Technology Act, 2000 (such as wills, specified powers of attorney, trusts, and immovable property conveyances) should not be executed solely through ordinary electronic signing.',
      },
    ],
  },
];

export function getLegalPolicyBySlug(slug?: string | null): LegalPolicyDocument {
  if (slug) {
    const found = LEGAL_POLICIES.find((p) => p.slug === slug);
    if (found) return found;
  }
  return LEGAL_POLICIES[0];
}
