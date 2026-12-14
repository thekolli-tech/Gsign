import test from 'node:test';
import assert from 'node:assert/strict';

function computePreviewGst(params: {
  isIntraState: boolean;
  items: Array<{ quantity: number; unitPrice: number; discount: number; gstRate: number }>;
}) {
  let taxable = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const item of params.items) {
    const lineSub = item.quantity * item.unitPrice;
    const lineTaxable = Math.max(0, lineSub - item.discount);
    taxable += lineTaxable;
    if (params.isIntraState) {
      cgst += (lineTaxable * (item.gstRate / 2)) / 100;
      sgst += (lineTaxable * (item.gstRate / 2)) / 100;
    } else {
      igst += (lineTaxable * item.gstRate) / 100;
    }
  }
  return {
    taxable,
    cgst,
    sgst,
    igst,
    total: taxable + cgst + sgst + igst,
  };
}

test('GST invoice frontend preview splits CGST/SGST for intra-state and IGST for inter-state', () => {
  const intra = computePreviewGst({
    isIntraState: true,
    items: [{ quantity: 2, unitPrice: 1000, discount: 0, gstRate: 18 }],
  });
  assert.equal(intra.taxable, 2000);
  assert.equal(intra.cgst, 180);
  assert.equal(intra.sgst, 180);
  assert.equal(intra.igst, 0);
  assert.equal(intra.total, 2360);

  const inter = computePreviewGst({
    isIntraState: false,
    items: [{ quantity: 1, unitPrice: 5000, discount: 500, gstRate: 12 }],
  });
  assert.equal(inter.taxable, 4500);
  assert.equal(inter.cgst, 0);
  assert.equal(inter.sgst, 0);
  assert.equal(inter.igst, 540);
  assert.equal(inter.total, 5040);
});
