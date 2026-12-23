// Pure pricing tests — node built-in runner, no dependencies.
// Run: npm test   (node --test tests/pricing.test.mjs)
// pricing.ts is type-annotated only, so Node >= 22.6 type-stripping imports
// it directly.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  effectivePrice,
  shippingFeeFor,
  normalizeRequestedItems,
  priceOrderFromCatalog,
  computeTotals,
  parseDeliveryConfig,
  FREE_DELIVERY_THRESHOLD,
  FLAT_DELIVERY_FEE,
} from '../src/lib/pricing.ts'

const catalog = [
  { id: 'a', title: 'Book A', author: 'X', price: 10000, sale_price: 8000, stock: 5, status: 'published' },
  { id: 'b', title: 'Book B', author: 'Y', price: 6000, sale_price: null, stock: 3, status: 'published' },
  { id: 'draft', title: 'Secret Draft', author: 'Z', price: 5000, stock: 9, status: 'draft' },
  { id: 'pre', title: 'Preorder', author: 'P', price: 4000, stock: 0, pre_order: true, status: 'published' },
]

test('effectivePrice: sale price only when 0 < sale < price', () => {
  assert.equal(effectivePrice({ price: 10000, salePrice: 8000 }), 8000)
  assert.equal(effectivePrice({ price: 10000, sale_price: 8000 }), 8000)
  assert.equal(effectivePrice({ price: 10000, salePrice: 10000 }), 10000)
  assert.equal(effectivePrice({ price: 10000, salePrice: 12000 }), 10000)
  assert.equal(effectivePrice({ price: 10000, salePrice: 0 }), 10000)
  assert.equal(effectivePrice({ price: 10000, salePrice: -5 }), 10000)
  assert.equal(effectivePrice({ price: 10000 }), 10000)
  assert.equal(effectivePrice({ price: '10000', sale_price: '7500' }), 7500)
})

test('shipping: pickup free, flat fee under threshold, free at/over ₦20,000', () => {
  assert.equal(shippingFeeFor(100, 'pickup'), 0)
  assert.equal(shippingFeeFor(19999, 'delivery'), FLAT_DELIVERY_FEE)
  assert.equal(shippingFeeFor(FREE_DELIVERY_THRESHOLD, 'delivery'), 0)
  assert.equal(shippingFeeFor(50000, 'delivery'), 0)
})

test('normalize: only id + quantity survive, legacy cart shape tolerated', () => {
  const items = normalizeRequestedItems([
    { bookId: 'a', quantity: 2, price: 1, total: 1 },
    { book: { id: 'b', price: 1, salePrice: 1 }, quantity: 1 },
    { id: 'a', quantity: 1 },
  ])
  assert.deepEqual(items, [
    { bookId: 'a', quantity: 3 },
    { bookId: 'b', quantity: 1 },
  ])
})

test('normalize: rejects empty, bad quantities and over-cap orders', () => {
  assert.throws(() => normalizeRequestedItems([]), /empty/)
  assert.throws(() => normalizeRequestedItems([{ bookId: 'a', quantity: 0 }]), /quantit/)
  assert.throws(() => normalizeRequestedItems([{ bookId: 'a', quantity: 1.5 }]), /quantit/)
  assert.throws(() => normalizeRequestedItems([{ bookId: 'a', quantity: 21 }]), /at most/)
  assert.throws(() => normalizeRequestedItems([{ quantity: 1 }]), /invalid/)
})

test('tampered client total/prices are ignored: charged from catalogue', () => {
  // Buyer tries to pay ₦1 for two ₦8,000 (sale) copies + free shipping.
  const requested = normalizeRequestedItems([
    { book: { id: 'a', price: 1, salePrice: 1 }, quantity: 2, total: 1, shippingFee: 0 },
  ])
  const priced = priceOrderFromCatalog(requested, catalog, 'delivery')
  assert.equal(priced.subtotal, 16000)
  assert.equal(priced.shippingFee, FLAT_DELIVERY_FEE)
  assert.equal(priced.total, 18500)
  assert.equal(priced.items[0].unitPrice, 8000)
  assert.equal(priced.items[0].book.price, 8000)
})

test('free delivery at exactly ₦20,000 subtotal', () => {
  const priced = priceOrderFromCatalog(
    [{ bookId: 'a', quantity: 1 }, { bookId: 'b', quantity: 2 }],
    catalog,
    'delivery',
  )
  assert.equal(priced.subtotal, 20000)
  assert.equal(priced.shippingFee, 0)
  assert.equal(priced.total, 20000)
  assert.equal(priced.freeDelivery, true)
})

test('pickup is always free', () => {
  const priced = priceOrderFromCatalog([{ bookId: 'b', quantity: 1 }], catalog, 'pickup')
  assert.equal(priced.shippingFee, 0)
  assert.equal(priced.total, 6000)
})

test('draft, missing and out-of-stock books are rejected; preorder allowed', () => {
  assert.throws(
    () => priceOrderFromCatalog([{ bookId: 'draft', quantity: 1 }], catalog, 'pickup'),
    /not available/,
  )
  assert.throws(
    () => priceOrderFromCatalog([{ bookId: 'nope', quantity: 1 }], catalog, 'pickup'),
    /no longer available/,
  )
  assert.throws(
    () => priceOrderFromCatalog([{ bookId: 'b', quantity: 4 }], catalog, 'pickup'),
    /Only 3 copies/,
  )
  const pre = priceOrderFromCatalog([{ bookId: 'pre', quantity: 2 }], catalog, 'pickup')
  assert.equal(pre.total, 8000)
  assert.equal(pre.items[0].book.preOrder, true)
})

test('missing status column (pre-migration rows) still sells', () => {
  const legacy = [{ id: 'a', title: 'Book A', price: 10000, stock: 2 }]
  const priced = priceOrderFromCatalog([{ bookId: 'a', quantity: 1 }], legacy, 'pickup')
  assert.equal(priced.total, 10000)
})

test('computeTotals matches priceOrderFromCatalog maths', () => {
  const t = computeTotals(
    [{ price: 10000, salePrice: 8000, quantity: 2 }, { price: 6000, quantity: 1 }],
    'delivery',
  )
  assert.deepEqual(t, { subtotal: 22000, shippingFee: 0, total: 22000, freeDelivery: true })
})

test('manual delivery: zone fees + threshold from settings, defaults when missing', () => {
  const cfg = parseDeliveryConfig({
    delivery_fee_port_harcourt: '1500',
    delivery_fee_nationwide: '4000',
    free_delivery_threshold: '30000',
  })
  assert.equal(shippingFeeFor(10000, 'delivery', 'port_harcourt', cfg), 1500)
  assert.equal(shippingFeeFor(10000, 'delivery', 'nationwide', cfg), 4000)
  assert.equal(shippingFeeFor(30000, 'delivery', 'nationwide', cfg), 0)
  assert.equal(shippingFeeFor(10000, 'pickup', 'nationwide', cfg), 0)
  const dflt = parseDeliveryConfig(null)
  assert.equal(shippingFeeFor(100, 'delivery', 'nationwide', dflt), FLAT_DELIVERY_FEE)
  assert.equal(parseDeliveryConfig({ delivery_fee_nationwide: 'junk' }).nationwideFee, FLAT_DELIVERY_FEE)
  const priced = priceOrderFromCatalog([{ bookId: 'b', quantity: 1 }], catalog, 'delivery', 'nationwide', cfg)
  assert.equal(priced.shippingFee, 4000)
  assert.equal(priced.total, 10000)
})
