import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getAgreementFinancialProfile } from './agreementFinancialConfig.ts';

describe('getAgreementFinancialProfile', () => {
  it('customizes Offer Letter with Annual CTC and probation term', () => {
    const profile = getAgreementFinancialProfile('Offer Letter', 'offer-letter');
    assert.equal(profile.key, 'offer');
    assert.match(profile.feeLabel, /Annual Compensation \(CTC\)/);
    assert.equal(profile.defaultFee, '600000');
    assert.match(profile.defaultContent, /annual compensation \(CTC\)/);
  });

  it('customizes NDA with zero default fee and confidentiality term', () => {
    const profile = getAgreementFinancialProfile('Mutual NDA', 'mutual-nda');
    assert.equal(profile.key, 'nda');
    assert.equal(profile.defaultFee, '0');
    assert.equal(profile.periodLabel, 'Confidentiality Term');
    assert.match(profile.defaultContent, /Non-Disclosure Agreement/);
  });

  it('customizes Rental/Lease with Monthly Rent and lease term', () => {
    const profile = getAgreementFinancialProfile('Residential Lease Agreement', 'residential-lease');
    assert.equal(profile.key, 'rental');
    assert.equal(profile.feeLabel, 'Monthly Rent (INR)');
    assert.equal(profile.periodLabel, 'Lease / Lock-in Term');
  });

  it('customizes Service/Vendor agreements with Service Fee', () => {
    const profile = getAgreementFinancialProfile('Master Service Agreement', 'msa');
    assert.equal(profile.key, 'service');
    assert.equal(profile.feeLabel, 'Service Fee / Contract Value (INR)');
  });

  it('customizes Loan agreements with Principal Loan Amount and tenure', () => {
    const profile = getAgreementFinancialProfile('Business Loan Agreement', 'loan-agreement');
    assert.equal(profile.key, 'loan');
    assert.equal(profile.feeLabel, 'Principal Loan Amount (INR)');
    assert.equal(profile.periodLabel, 'Repayment Tenure');
  });
});
