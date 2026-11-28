const assert = require('node:assert/strict');
const { test } = require('node:test');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

const mixedGstItems = [
  { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 },
  { id: 2, name: 'Ghee', hsn: '0405', price: 100, qty: 1 },
  { id: 3, name: 'Tea', hsn: '0902', price: 100, qty: 1 }
];

function billedOrder(id, items, coupon = '') {
  const { subtotal, discount, tax, total } = pricing.computeTotals(items, coupon);
  return { id, items, coupon, subtotal, discount, tax, total };
}

test('an invoice uses the checkout GST rates for HSN-only lines billed at 5%, 12%, and 18%', () => {
  const checkout = pricing.computeTotals(mixedGstItems, '');
  const figures = invoice.computeInvoiceFigures(billedOrder(1, mixedGstItems));

  assert.deepEqual(checkout.lines.map(line => line.gstPercent), [5, 12, 18]);
  assert.deepEqual(checkout.lines.map(line => line.tax), [5, 12, 18]);
  assert.equal(checkout.tax, 35);
  assert.equal(checkout.total, 335);

  assert.deepEqual(figures.rows.map(row => row.gstPercent), [5, 12, 18]);
  assert.deepEqual(figures.rows.map(row => row.lineTax), [5, 12, 18]);
  assert.equal(figures.tax, 35);
  assert.equal(figures.cgst, 17.50);
  assert.equal(figures.sgst, 17.50);
  assert.equal(figures.total, 335);
});

test('the invoice applies SAVE10 before GST', () => {
  const order = billedOrder(2, [{ id: 3, name: 'Tea', hsn: '0902', price: 1000, qty: 1 }], 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 100);
  assert.equal(order.tax, 162);
  assert.equal(order.total, 1062);
  assert.equal(figures.discount, 100);
  assert.equal(figures.tax, 162);
  assert.equal(figures.total, 1062);
});

test('the invoice applies the SAVE10 discount cap', () => {
  const order = billedOrder(3, [{ id: 3, name: 'Tea', hsn: '0902', price: 2240, qty: 1 }], 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 150);
  assert.equal(order.tax, 376.20);
  assert.equal(order.total, 2466.20);
  assert.equal(figures.discount, 150);
  assert.equal(figures.tax, 376.20);
  assert.equal(figures.total, 2466.20);
});

test('a flat invoice discount reduces the GST taxable amount', () => {
  const order = billedOrder(4, [{ id: 3, name: 'Tea', hsn: '0902', price: 400, qty: 1 }], 'FLAT50');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 50);
  assert.equal(order.tax, 63);
  assert.equal(order.total, 413);
  assert.equal(figures.discount, 50);
  assert.equal(figures.tax, 63);
  assert.equal(figures.total, 413);
});

test('an 18% order without a coupon has matching invoice and checkout figures', () => {
  const order = billedOrder(5, [{ id: 3, name: 'Tea', hsn: '0902', price: 250, qty: 2 }]);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.tax, 90);
  assert.equal(order.total, 590);
  assert.equal(figures.tax, 90);
  assert.equal(figures.total, 590);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('the printable invoice shows the checkout GST and total without a mismatch warning', () => {
  const html = invoice.render(billedOrder(1, mixedGstItems));

  assert.match(html, /Total GST\)<\/td><td class="r">₹35\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹335\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('the printable invoice still warns when the recorded total differs', () => {
  const order = { ...billedOrder(7, mixedGstItems), total: 330 };
  const html = invoice.render(order);

  assert.match(html, /Accountant Reconciliation Notice/);
  assert.match(html, /₹330\.00/);
  assert.match(html, /\+₹5\.00/);
});

test('GST reconciliation matches an invoice with the same total and discounted GST', () => {
  const order = billedOrder(2, [{ id: 3, name: 'Tea', hsn: '0902', price: 1000, qty: 1 }], 'SAVE10');
  const report = reports.getGstReconciliation({ orders: [order] });

  assert.equal(report.totalChecked, 1);
  assert.equal(report.mismatchCount, 0);
  assert.equal(report.rows[0].matched, true);
  assert.equal(report.rows[0].ledgerTax, 162);
  assert.equal(report.rows[0].invoiceTax, 162);
  assert.equal(report.rows[0].delta, 0);
});

test('a mixed-rate invoice matches checkout when SAVE10 reaches its cap', () => {
  const items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 500, qty: 2 },
    { id: 2, name: 'Ghee', hsn: '0405', price: 500, qty: 1 },
    { id: 3, name: 'Tea', hsn: '0902', price: 1000, qty: 1 }
  ];
  const order = billedOrder(6, items, 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.total, 2622.60);
  assert.equal(figures.total, 2622.60);
  assert.equal(figures.discount, 150);
  assert.equal(figures.tax, 272.60);
  assert.equal(figures.cgst, 136.30);
  assert.equal(figures.sgst, 136.30);
  assert.deepEqual(figures.rows.map(row => row.gstPercent), [5, 12, 18]);
  assert.deepEqual(figures.rows.map(row => row.lineTax), [47, 56.40, 169.20]);
});

test('an old invoice keeps the recorded discount after its coupon expires', () => {
  const order = {
    id: 8,
    items: [{ id: 3, name: 'Tea', hsn: '0902', price: 1000, qty: 1 }],
    coupon: 'DIWALI20',
    subtotal: 1000,
    discount: 200,
    tax: 144,
    total: 944
  };
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.discount, 200);
  assert.equal(figures.rows[0].lineTax, 144);
  assert.equal(figures.tax, 144);
  assert.equal(figures.total, 944);
});
