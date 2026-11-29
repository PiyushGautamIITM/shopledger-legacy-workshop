const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

test('pricing calculates HSN GST on the discounted taxable amount', () => {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }];
  const totals = pricing.computeTotals(items, 'SAVE10');

  assert.equal(totals.subtotal, 600);
  assert.equal(totals.discount, 60);
  assert.equal(totals.tax, 27);
  assert.equal(totals.total, 567);
  assert.deepEqual(
    { cgst: totals.cgst, sgst: totals.sgst },
    { cgst: 13.5, sgst: 13.5 }
  );
});

test('invoice uses the same HSN GST and subtotal-based coupon calculation as order pricing', () => {
  const order = {
    id: 1,
    coupon: 'SAVE10',
    items: [{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }]
  };
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, 600);
  assert.equal(figures.tax, 27);
  assert.equal(figures.discount, 60);
  assert.equal(figures.total, 567);
});

test('invoice GST breakdown and total match the values recorded on the order', () => {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }];
  const ledger = pricing.computeTotals(items, 'SAVE10');
  const order = {
    id: 1,
    date: '01/01/2024',
    customer: 'Test customer',
    coupon: 'SAVE10',
    subtotal: ledger.subtotal,
    discount: ledger.discount,
    tax: ledger.tax,
    total: ledger.total,
    items
  };
  const reconciliation = reports.getGstReconciliation({
    orders: [order],
    products: [],
    customers: []
  });

  assert.equal(reconciliation.totalChecked, 1);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.rows[0].invoiceTax, 27);
  assert.equal(reconciliation.rows[0].ledgerTax, 27);
  assert.equal(reconciliation.rows[0].invoiceTotal, 567);
  assert.equal(reconciliation.rows[0].ledgerTotal, 567);
  assert.equal(reconciliation.rows[0].delta, 0);
});

test('CURRENT BEHAVIOUR: reconciliation excludes cancelled orders', () => {
  const reconciliation = reports.getGstReconciliation({
    orders: [{ id: 2, status: 'cancelled', items: [], total: 0, tax: 0 }],
    products: [],
    customers: []
  });

  assert.equal(reconciliation.totalChecked, 0);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.deepEqual(reconciliation.rows, []);
});

test('invoice renderer escapes customer and item text and omits mismatch notice for matching totals', () => {
  const html = invoice.render({
    id: 3,
    date: '02/01/2024',
    customer: '<Customer & Co>',
    total: 11.8,
    items: [{ name: '<Rice & Beans>', price: 10, qty: 1 }]
  });

  assert.match(html, /&lt;Customer &amp; Co&gt;/);
  assert.match(html, /&lt;Rice &amp; Beans&gt;/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});
