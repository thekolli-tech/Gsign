export type NotificationTemplateKey =
  | 'email_verification'
  | 'password_reset'
  | 'employee_invitation'
  | 'agreement_sent'
  | 'agreement_signed'
  | 'agreement_completed'
  | 'payment_confirmation'
  | 'payment_failure'
  | 'company_registration_ack'
  | 'contact_sales_ack'
  | 'signing_otp'
  | 'pending_work_reminder'
  | 'interview_submission_received'
  | 'interview_candidate_confirmation'
  | 'support_ticket_update'
  | 'agreement_modification_update'
  | 'interview_appointment_update'
  | 'completed_agreement_shared'
  | 'draft_review_invitation'
  | 'business_invoice_shared';

export type NotificationPayloadMap = {
  email_verification: {
    recipientName: string;
    companyName: string;
    verifyUrl: string;
    verificationToken?: string;
  };
  password_reset: { recipientName: string; otp: string; expiresMinutes?: number };
  employee_invitation: { tenantName: string; roleName: string; department: string; inviteUrl: string };
  agreement_sent: {
    recipientName: string;
    agreementTitle: string;
    agreementNumber: string;
    signingUrl: string;
    senderName?: string;
    companyName?: string;
    recipientRole?: string;
    actionInstructions?: string;
    expiresAtText?: string;
    isReminder?: boolean;
  };
  agreement_signed: { recipientName: string; signerName: string; agreementNumber: string; agreementTitle: string };
  agreement_completed: { recipientName: string; agreementNumber: string; agreementTitle: string };
  support_ticket_update: { ticketNumber: string; subject: string; message: string };
  agreement_modification_update: {
    agreementNumber: string;
    recipientName: string;
    subject: string;
    message: string;
  };
  payment_confirmation: { recipientName: string; companyName: string; planName: string; amountInr: number; checkoutReference: string };
  payment_failure: { recipientName: string; companyName: string; planName: string; checkoutReference: string; reason?: string };
  company_registration_ack: { recipientName: string; companyName: string };
  contact_sales_ack: { recipientName: string; companyName: string; requestedPlan: string };
  signing_otp: { recipientName: string; agreementNumber: string; agreementTitle: string; otp: string };
  pending_work_reminder: {
    subjectLine: string;
    companyName: string;
    recipientName: string;
    taskDescription: string;
    taskReference: string;
    pendingDuration: string;
    nextAction: string;
    actionUrl: string;
    preferenceNote?: string;
  };
  interview_submission_received: {
    companyName: string;
    formTitle: string;
    candidateName: string;
    candidateEmail?: string;
    candidatePhone?: string;
    positionApplied?: string;
    submissionReference: string;
    answers: Array<{ label: string; value: string }>;
    dashboardUrl: string;
    resumeFileName?: string;
  };
  interview_candidate_confirmation: {
    companyName: string;
    formTitle: string;
    candidateName: string;
    positionApplied?: string;
    submissionReference: string;
  };
  interview_appointment_update: {
    companyName: string;
    recipientName: string;
    candidateName: string;
    interviewTitle: string;
    actionLabel: string;
    scheduledTimeText: string;
    durationMinutes: number;
    timezone: string;
    interviewMode: string;
    locationOrLink?: string;
    notes?: string;
  };
  completed_agreement_shared: {
    recipientName: string;
    senderName: string;
    companyName: string;
    agreementTitle: string;
    agreementNumber: string;
    shareUrl: string;
    message?: string;
    expiresAtText?: string;
  };
  draft_review_invitation: {
    reviewerName: string;
    senderName: string;
    companyName: string;
    reviewTitle: string;
    revisionNumber: number;
    reviewUrl: string;
    hasScannedCopy: boolean;
    message?: string;
  };
  business_invoice_shared: {
    recipientName: string;
    sellerName: string;
    invoiceKindLabel: string;
    invoiceNumber: string;
    totalAmountInr: number;
    balanceDueInr: number;
    shareUrl: string;
    message?: string;
  };
};

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#0f172a;color:#ffffff;padding:18px 24px;">
      <div style="font-size:16px;font-weight:700;letter-spacing:0.4px;">GSIGN</div>
      <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">${escapeHtml(title)}</div>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;color:#334155;">
      ${bodyHtml}
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
      Powered by Genemax IT Solution Private Limited &bull; GSIGN Enterprise Platform
    </div>
  </div>
</body>
</html>`;
}

export function renderEmailTemplate<K extends NotificationTemplateKey>(
  key: K,
  data: NotificationPayloadMap[K],
): RenderedEmail {
  switch (key) {
    case 'email_verification': {
      const p = data as NotificationPayloadMap['email_verification'];
      const subject = 'Verify Your GSIGN Company Registration';
      const tokenBlock = p.verificationToken
        ? `<p style="font-size:13px;color:#334155;margin-top:16px;">Or copy and paste this verification token on Step 2:</p>
           <p style="margin:8px 0 18px 0;padding:10px 12px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;font-family:monospace;font-size:12px;word-break:break-all;color:#0f172a;">${escapeHtml(p.verificationToken)}</p>`
        : '';
      return {
        subject,
        html: wrapLayout(
          subject,
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>Thank you for registering <strong>${escapeHtml(p.companyName)}</strong> on GSIGN.</p>
           <p>Click the button below to verify your work email address (expires in 24 hours):</p>
           <p style="margin:20px 0;"><a href="${escapeHtml(p.verifyUrl)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Verify Company Email</a></p>
           ${tokenBlock}
           <p style="font-size:12px;color:#64748b;">If you did not initiate this registration, you can safely ignore this email.</p>`,
        ),
        text: `Hello ${p.recipientName}, verify your GSIGN registration for ${p.companyName}: ${p.verifyUrl}${p.verificationToken ? `\n\nOr paste this verification token on Step 2: ${p.verificationToken}` : ''}`,
      };
    }

    case 'password_reset': {
      const p = data as NotificationPayloadMap['password_reset'];
      const mins = p.expiresMinutes ?? 10;
      const subject = 'GSIGN Password Reset Verification Code';
      return {
        subject,
        html: wrapLayout(
          subject,
          `<p>Hello ${escapeHtml(p.recipientName || 'User')},</p>
           <p>Use the verification code below to reset your GSIGN password:</p>
           <div style="margin:18px 0;padding:14px;background:#f1f5f9;border-radius:8px;text-align:center;font-size:24px;font-weight:700;letter-spacing:6px;color:#0f172a;">${escapeHtml(p.otp)}</div>
           <p style="font-size:12px;color:#64748b;">This code expires in ${mins} minutes. Do not share it with anyone.</p>`,
        ),
        text: `Hello ${p.recipientName || 'User'}, your GSIGN password reset code is ${p.otp} (expires in ${mins} minutes).`,
      };
    }

    case 'employee_invitation': {
      const p = data as NotificationPayloadMap['employee_invitation'];
      const subject = `You're invited to join ${p.tenantName} on GSIGN`;
      return {
        subject,
        html: wrapLayout(
          'Workspace Invitation',
          `<p>Hello,</p>
           <p>You have been invited to join <strong>${escapeHtml(p.tenantName)}</strong> on GSIGN as <strong>${escapeHtml(p.roleName)}</strong> (${escapeHtml(p.department)}).</p>
           <p style="margin:20px 0;"><a href="${escapeHtml(p.inviteUrl)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Accept Workspace Invitation</a></p>
           <p style="font-size:12px;color:#64748b;">This invitation expires in 7 days.</p>`,
        ),
        text: `You are invited to join ${p.tenantName} on GSIGN as ${p.roleName} (${p.department}): ${p.inviteUrl}`,
      };
    }

    case 'agreement_sent': {
      const p = data as NotificationPayloadMap['agreement_sent'];
      const role = String(p.recipientRole || 'SIGNER').toUpperCase();
      const isPassive = role === 'VIEWER' || role === 'CC';
      const senderLabel = [p.senderName, p.companyName].filter(Boolean).join(' from ');
      const sharedByText = senderLabel ? ` by <strong>${escapeHtml(senderLabel)}</strong>` : '';
      const sharedByPlain = senderLabel ? ` by ${senderLabel}` : '';
      const defaultInstruction = isPassive
        ? 'Please open the secure link below to review the agreement details and track its progress.'
        : role === 'APPROVER'
          ? 'Please open the secure link below to review the agreement, verify your identity if prompted, and record your approval.'
          : 'Please open the secure link below to review the full agreement, verify your identity if prompted, and submit your signature.';
      const instructions = p.actionInstructions || defaultInstruction;
      const subject = p.isReminder
        ? `Reminder — ${isPassive ? 'Agreement Shared' : 'Signature Requested'}: ${p.agreementTitle} (${p.agreementNumber})`
        : `${isPassive ? 'Agreement Shared' : 'Signature Requested'}: ${p.agreementTitle} (${p.agreementNumber})`;
      return {
        subject,
        html: wrapLayout(
          p.isReminder ? 'Agreement Reminder' : isPassive ? 'Agreement Shared for Review' : 'Signature Requested',
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>${p.isReminder ? 'This is a reminder regarding' : 'An agreement has been shared with you'}${sharedByText}: <strong>${escapeHtml(p.agreementTitle)}</strong> (${escapeHtml(p.agreementNumber)}).</p>
           <p>${escapeHtml(instructions)}</p>
           <p style="margin:20px 0;"><a href="${escapeHtml(p.signingUrl)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">${isPassive ? 'View Agreement' : 'Open Secure Signing Portal'}</a></p>
           ${p.expiresAtText ? `<p style="font-size:12px;color:#64748b;">This link expires at ${escapeHtml(p.expiresAtText)}.</p>` : ''}`,
        ),
        text: `Hello ${p.recipientName}, an agreement has been shared with you${sharedByPlain}: ${p.agreementTitle} (${p.agreementNumber}). ${instructions} Link: ${p.signingUrl}`,
      };
    }

    case 'agreement_signed': {
      const p = data as NotificationPayloadMap['agreement_signed'];
      const subject = `Agreement Signed: ${p.agreementNumber}`;
      return {
        subject,
        html: wrapLayout(
          'Signatory Action Recorded',
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p><strong>${escapeHtml(p.signerName)}</strong> has signed <strong>${escapeHtml(p.agreementTitle)}</strong> (${escapeHtml(p.agreementNumber)}).</p>`,
        ),
        text: `${p.signerName} has signed ${p.agreementTitle} (${p.agreementNumber}).`,
      };
    }

    case 'agreement_completed': {
      const p = data as NotificationPayloadMap['agreement_completed'];
      const subject = `Agreement Completed: ${p.agreementNumber}`;
      return {
        subject,
        html: wrapLayout(
          'Agreement Finalized',
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>All required signatures have been collected for <strong>${escapeHtml(p.agreementTitle)}</strong> (${escapeHtml(p.agreementNumber)}). Your completion certificate is ready in GSIGN.</p>`,
        ),
        text: `Agreement ${p.agreementTitle} (${p.agreementNumber}) is now completed.`,
      };
    }

    case 'payment_confirmation': {
      const p = data as NotificationPayloadMap['payment_confirmation'];
      const subject = `Payment Confirmed — ${p.companyName} (${p.checkoutReference})`;
      return {
        subject,
        html: wrapLayout(
          'Subscription Payment Confirmed',
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>We have verified your payment of <strong>INR ${Number(p.amountInr).toLocaleString('en-IN')}</strong> for <strong>${escapeHtml(p.planName)}</strong> (Reference: <code>${escapeHtml(p.checkoutReference)}</code>).</p>
           <p>Your <strong>${escapeHtml(p.companyName)}</strong> workspace is now active.</p>`,
        ),
        text: `Payment confirmed for ${p.companyName} (${p.planName}, INR ${p.amountInr}, ref ${p.checkoutReference}).`,
      };
    }

    case 'payment_failure': {
      const p = data as NotificationPayloadMap['payment_failure'];
      const subject = `Payment Failed — ${p.companyName} (${p.checkoutReference})`;
      return {
        subject,
        html: wrapLayout(
          'Subscription Payment Failed',
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>Your payment attempt for <strong>${escapeHtml(p.planName)}</strong> (Reference: <code>${escapeHtml(p.checkoutReference)}</code>) could not be completed${p.reason ? `: ${escapeHtml(p.reason)}` : '.'}</p>
           <p>You can retry checkout from the GSIGN registration portal.</p>`,
        ),
        text: `Payment failed for ${p.companyName} (${p.planName}, ref ${p.checkoutReference}).`,
      };
    }

    case 'company_registration_ack': {
      const p = data as NotificationPayloadMap['company_registration_ack'];
      const subject = `Registration Received — ${p.companyName}`;
      return {
        subject,
        html: wrapLayout(
          'Company Registration Received',
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>We have received the workspace registration for <strong>${escapeHtml(p.companyName)}</strong>. Please complete email verification and plan checkout to activate access.</p>`,
        ),
        text: `Company registration received for ${p.companyName}.`,
      };
    }

    case 'contact_sales_ack': {
      const p = data as NotificationPayloadMap['contact_sales_ack'];
      const subject = `Enterprise Inquiry Received — ${p.companyName}`;
      return {
        subject,
        html: wrapLayout(
          'Enterprise Sales Inquiry',
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>Thank you for contacting GSIGN Enterprise Sales regarding <strong>${escapeHtml(p.requestedPlan)}</strong> for <strong>${escapeHtml(p.companyName)}</strong>. Our team will reach out shortly.</p>`,
        ),
        text: `Thank you ${p.recipientName}, we received your enterprise inquiry for ${p.companyName} (${p.requestedPlan}).`,
      };
    }

    case 'signing_otp': {
      const p = data as NotificationPayloadMap['signing_otp'];
      const subject = `Your GSIGN Verification Code — ${p.agreementNumber}`;
      return {
        subject,
        html: wrapLayout(
          'Signing Verification Code',
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>Use the following 6-digit verification code to unlock <strong>${escapeHtml(p.agreementTitle)}</strong>:</p>
           <div style="margin:18px 0;padding:14px;background:#f1f5f9;border-radius:8px;text-align:center;font-size:24px;font-weight:700;letter-spacing:6px;color:#0f172a;">${escapeHtml(p.otp)}</div>
           <p style="font-size:12px;color:#64748b;">This code expires in 10 minutes. Do not share it with anyone.</p>`,
        ),
        text: `Hello ${p.recipientName}, your GSIGN signing verification code for ${p.agreementNumber} is ${p.otp}.`,
      };
    }

    case 'pending_work_reminder': {
      const p = data as NotificationPayloadMap['pending_work_reminder'];
      const subject = p.subjectLine;
      const prefNote =
        p.preferenceNote ||
        'You can manage your reminder frequency and category preferences inside GSIGN Dashboard -> Notification Preferences.';
      return {
        subject,
        html: wrapLayout(
          p.subjectLine,
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>There is an actionable pending item for <strong>${escapeHtml(p.companyName)}</strong> in GSIGN:</p>
           <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
             <tr><td style="padding:8px 0;color:#64748b;width:140px;">Reference</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(p.taskReference)}</td></tr>
             <tr><td style="padding:8px 0;color:#64748b;">Task</td><td style="padding:8px 0;">${escapeHtml(p.taskDescription)}</td></tr>
             <tr><td style="padding:8px 0;color:#64748b;">Pending Duration</td><td style="padding:8px 0;">${escapeHtml(p.pendingDuration)}</td></tr>
             <tr><td style="padding:8px 0;color:#64748b;">Required Action</td><td style="padding:8px 0;font-weight:600;color:#4f46e5;">${escapeHtml(p.nextAction)}</td></tr>
           </table>
           <p style="margin:20px 0;"><a href="${escapeHtml(p.actionUrl)}" style="display:inline-block;padding:10px 20px;background:#5b13ec;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Open in GSIGN</a></p>
           <p style="font-size:12px;color:#64748b;">${escapeHtml(prefNote)}</p>`,
        ),
        text: `${p.subjectLine}\nCompany: ${p.companyName}\nReference: ${p.taskReference}\nTask: ${p.taskDescription}\nPending: ${p.pendingDuration}\nNext Action: ${p.nextAction}\nOpen: ${p.actionUrl}\n\n${prefNote}`,
      };
    }

    case 'interview_submission_received': {
      const p = data as NotificationPayloadMap['interview_submission_received'];
      const subject = `New Candidate Application: ${p.candidateName} (${p.formTitle})`;
      const answerRows = (p.answers || [])
        .map(
          (a) =>
            `<tr><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;width:180px;vertical-align:top;">${escapeHtml(a.label)}</td><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(a.value || '—')}</td></tr>`,
        )
        .join('');
      const resumeLine = p.resumeFileName
        ? `<tr><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Resume</td><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(p.resumeFileName)} (Download securely in GSIGN Dashboard)</td></tr>`
        : '';
      return {
        subject,
        html: wrapLayout(
          `New Candidate Submission · ${p.companyName}`,
          `<p>A candidate has submitted an application for <strong>${escapeHtml(p.formTitle)}</strong>.</p>
           <table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:13px;">
             <tr><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;width:180px;">Submission Ref</td><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(p.submissionReference)}</td></tr>
             <tr><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Candidate Name</td><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(p.candidateName)}</td></tr>
             ${p.candidateEmail ? `<tr><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Email</td><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(p.candidateEmail)}</td></tr>` : ''}
             ${p.candidatePhone ? `<tr><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Phone</td><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(p.candidatePhone)}</td></tr>` : ''}
             ${p.positionApplied ? `<tr><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Position Applied</td><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(p.positionApplied)}</td></tr>` : ''}
             ${resumeLine}
             ${answerRows}
           </table>
           <p style="margin:20px 0;"><a href="${escapeHtml(p.dashboardUrl)}" style="display:inline-block;padding:10px 20px;background:#0284c7;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">View Submission in GSIGN</a></p>`,
        ),
        text: `${subject}\nRef: ${p.submissionReference}\nCandidate: ${p.candidateName}\nEmail: ${p.candidateEmail || '-'}\nPhone: ${p.candidatePhone || '-'}\nPosition: ${p.positionApplied || '-'}\nView in GSIGN: ${p.dashboardUrl}`,
      };
    }

    case 'interview_candidate_confirmation': {
      const p = data as NotificationPayloadMap['interview_candidate_confirmation'];
      const subject = `Application Received: ${p.formTitle} — ${p.companyName}`;
      return {
        subject,
        html: wrapLayout(
          `Application Confirmation · ${p.companyName}`,
          `<p>Hello ${escapeHtml(p.candidateName)},</p>
           <p>Thank you for applying to <strong>${escapeHtml(p.companyName)}</strong> for <strong>${escapeHtml(p.formTitle)}</strong>.</p>
           <div style="margin:16px 0;padding:12px 16px;background:#f1f5f9;border-radius:8px;font-size:13px;">
             <div><strong>Submission Reference:</strong> ${escapeHtml(p.submissionReference)}</div>
             ${p.positionApplied ? `<div style="margin-top:4px;"><strong>Position:</strong> ${escapeHtml(p.positionApplied)}</div>` : ''}
           </div>
           <p style="font-size:12px;color:#64748b;">The hiring team will review your submission and contact you if your profile matches their requirements.</p>`,
        ),
        text: `Hello ${p.candidateName}, your application for ${p.formTitle} at ${p.companyName} has been received. Reference: ${p.submissionReference}.`,
      };
    }

    case 'support_ticket_update': {
      const p = data as NotificationPayloadMap['support_ticket_update'];
      const subject = `[${p.ticketNumber}] ${p.subject}`;
      return {
        subject,
        html: wrapLayout(
          `Support Desk · ${p.ticketNumber}`,
          `<p><strong>Ticket:</strong> ${escapeHtml(p.ticketNumber)}</p>
           <p><strong>Subject:</strong> ${escapeHtml(p.subject)}</p>
           <div style="margin:12px 0;padding:12px;background:#f8fafc;border-radius:8px;">${escapeHtml(p.message).replace(/\n/g, '<br/>')}</div>`,
        ),
        text: `${subject}\n\n${p.message}`,
      };
    }

    case 'agreement_modification_update': {
      const p = data as NotificationPayloadMap['agreement_modification_update'];
      const subject = `[${p.agreementNumber}] ${p.subject}`;
      return {
        subject,
        html: wrapLayout(
          `Agreement Modification · ${p.agreementNumber}`,
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p><strong>Agreement:</strong> ${escapeHtml(p.agreementNumber)}</p>
           <div style="margin:12px 0;padding:12px;background:#f8fafc;border-radius:8px;">${escapeHtml(p.message).replace(/\n/g, '<br/>')}</div>`,
        ),
        text: `${subject}\n\n${p.message}`,
      };
    }

    case 'interview_appointment_update': {
      const p = data as NotificationPayloadMap['interview_appointment_update'];
      const subject = `[${p.companyName}] Interview ${p.actionLabel}: ${p.interviewTitle} (${p.candidateName})`;
      return {
        subject,
        html: wrapLayout(
          `Interview ${p.actionLabel} · ${p.companyName}`,
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p>Your recruitment interview has been <strong>${escapeHtml(p.actionLabel.toLowerCase())}</strong>.</p>
           <div style="margin:14px 0;padding:14px;background:#f8fafc;border-radius:8px;font-size:13px;">
             <div><strong>Candidate:</strong> ${escapeHtml(p.candidateName)}</div>
             <div style="margin-top:4px;"><strong>Interview:</strong> ${escapeHtml(p.interviewTitle)}</div>
             <div style="margin-top:4px;"><strong>When:</strong> ${escapeHtml(p.scheduledTimeText)} (${escapeHtml(p.timezone)})</div>
             <div style="margin-top:4px;"><strong>Duration:</strong> ${p.durationMinutes} minutes · <strong>Mode:</strong> ${escapeHtml(p.interviewMode)}</div>
             ${p.locationOrLink ? `<div style="margin-top:4px;"><strong>Location / Meeting Link:</strong> ${escapeHtml(p.locationOrLink)}</div>` : ''}
             ${p.notes ? `<div style="margin-top:8px;color:#475569;"><strong>Notes:</strong> ${escapeHtml(p.notes)}</div>` : ''}
           </div>`,
        ),
        text: `${subject}\nWhen: ${p.scheduledTimeText} (${p.timezone})\nDuration: ${p.durationMinutes}m (${p.interviewMode})\nLocation/Link: ${p.locationOrLink || '-'}\n${p.notes || ''}`,
      };
    }

    case 'completed_agreement_shared': {
      const p = data as NotificationPayloadMap['completed_agreement_shared'];
      const subject = `Completed Agreement Shared: ${p.agreementTitle} (${p.agreementNumber})`;
      return {
        subject,
        html: wrapLayout(
          `Completed Agreement · ${p.companyName}`,
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p><strong>${escapeHtml(p.senderName)}</strong> at <strong>${escapeHtml(p.companyName)}</strong> shared the completed, signed agreement <strong>${escapeHtml(p.agreementTitle)}</strong> (${escapeHtml(p.agreementNumber)}) with you.</p>
           ${p.message ? `<div style="margin:12px 0;padding:12px;background:#f8fafc;border-radius:8px;">${escapeHtml(p.message).replace(/\n/g, '<br/>')}</div>` : ''}
           <p style="margin:20px 0;"><a href="${escapeHtml(p.shareUrl)}" style="display:inline-block;padding:10px 20px;background:#6d28d9;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">View &amp; Download Completed Agreement</a></p>
           ${p.expiresAtText ? `<p style="font-size:12px;color:#64748b;">Link expires: ${escapeHtml(p.expiresAtText)}</p>` : ''}`,
        ),
        text: `${subject}\nShared by ${p.senderName} (${p.companyName}).\nOpen: ${p.shareUrl}${p.expiresAtText ? `\nExpires: ${p.expiresAtText}` : ''}`,
      };
    }

    case 'draft_review_invitation': {
      const p = data as NotificationPayloadMap['draft_review_invitation'];
      const subject = `Draft Review Requested (Rev ${p.revisionNumber}): ${p.reviewTitle}`;
      return {
        subject,
        html: wrapLayout(
          `Draft Agreement Review · ${p.companyName}`,
          `<p>Hello ${escapeHtml(p.reviewerName)},</p>
           <p><strong>${escapeHtml(p.senderName)}</strong> at <strong>${escapeHtml(p.companyName)}</strong> has invited you to review <strong>${escapeHtml(p.reviewTitle)}</strong> (Revision ${p.revisionNumber}${p.hasScannedCopy ? ' · includes scanned copy' : ''}).</p>
           ${p.message ? `<div style="margin:12px 0;padding:12px;background:#f8fafc;border-radius:8px;">${escapeHtml(p.message).replace(/\n/g, '<br/>')}</div>` : ''}
           <p style="margin:20px 0;"><a href="${escapeHtml(p.reviewUrl)}" style="display:inline-block;padding:10px 20px;background:#6d28d9;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Review Draft &amp; Add Comments</a></p>`,
        ),
        text: `${subject}\nReview here: ${p.reviewUrl}`,
      };
    }

    case 'business_invoice_shared': {
      const p = data as NotificationPayloadMap['business_invoice_shared'];
      const subject = `${p.invoiceKindLabel} ${p.invoiceNumber} from ${p.sellerName}`;
      return {
        subject,
        html: wrapLayout(
          `${p.invoiceKindLabel} · ${p.sellerName}`,
          `<p>Hello ${escapeHtml(p.recipientName)},</p>
           <p><strong>${escapeHtml(p.sellerName)}</strong> has shared <strong>${escapeHtml(p.invoiceKindLabel)} ${escapeHtml(p.invoiceNumber)}</strong> with you.</p>
           <p>Total Amount: <strong>INR ${Number(p.totalAmountInr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> · Balance Due: <strong>INR ${Number(p.balanceDueInr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></p>
           ${p.message ? `<div style="margin:12px 0;padding:12px;background:#f8fafc;border-radius:8px;">${escapeHtml(p.message).replace(/\n/g, '<br/>')}</div>` : ''}
           <p style="margin:20px 0;"><a href="${escapeHtml(p.shareUrl)}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">View &amp; Download PDF</a></p>`,
        ),
        text: `${subject}\nTotal: INR ${p.totalAmountInr}\nView: ${p.shareUrl}`,
      };
    }
  }
}
