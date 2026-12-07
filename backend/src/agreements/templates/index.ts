import { StructuredTemplateContext, StructuredTemplateRenderer } from './template.types';
import { renderNdaTemplate } from './nda.template';
import { renderEmploymentTemplate } from './employment.template';
import { renderOfferLetterTemplate } from './offer-letter.template';
import { renderAppointmentLetterTemplate } from './appointment-letter.template';
import { renderSaasSubscriptionTemplate } from './saas-subscription.template';
import { renderDpaTemplate } from './dpa.template';
import { renderPartnershipTemplate } from './partnership.template';
import { renderShareholdersTemplate } from './shareholders.template';

export const STRUCTURED_AGREEMENT_TEMPLATES: Record<string, StructuredTemplateRenderer> = {
  'non-disclosure-agreement-nda': renderNdaTemplate,
  'employment-agreement': renderEmploymentTemplate,
  'offer-letter': renderOfferLetterTemplate,
  'appointment-letter': renderAppointmentLetterTemplate,
  'saas-subscription-agreement': renderSaasSubscriptionTemplate,
  'data-processing-agreement-dpa': renderDpaTemplate,
  'partnership-agreement': renderPartnershipTemplate,
  'shareholders-agreement': renderShareholdersTemplate,
};

export function getStructuredAgreementTemplate(
  typeSlug: string,
): StructuredTemplateRenderer | undefined {
  return STRUCTURED_AGREEMENT_TEMPLATES[typeSlug];
}

export function renderStructuredAgreementDraft(
  ctx: StructuredTemplateContext,
): string | null {
  const renderer = getStructuredAgreementTemplate(ctx.schema.slug);
  return renderer ? renderer(ctx) : null;
}
