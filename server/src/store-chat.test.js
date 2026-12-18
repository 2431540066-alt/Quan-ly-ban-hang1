const test = require('node:test');
const assert = require('node:assert');
const { buildStoreReply, getSearchTerms } = require('./store-chat');

test('store chat answers common delivery and payment questions', () => {
  const delivery = buildStoreReply('Phí giao hàng bao nhiêu?', [], { shippingFee: 30000 });
  assert.match(delivery.text, /30\.000 ₫/);

  const payment = buildStoreReply('Có thanh toán MoMo không?', [], { paymentMethods: ['COD', 'MOMO'] });
  assert.match(payment.text, /MoMo/);
  assert.doesNotMatch(payment.text, /VNPay/);
});

test('store chat explains how to place an order', () => {
  const reply = buildStoreReply('Cách đặt hàng?', []);
  assert.match(reply.text, /Thêm vào giỏ/);
});

test('store chat finds matching products without exposing stock counts', () => {
  const reply = buildStoreReply('Tìm sữa tươi', [
    { id: 1, name: 'Sữa tươi', price: 18000, stock: 120, inStock: true },
    { id: 2, name: 'Nước suối', price: 5000, stock: 40, inStock: true },
  ]);
  assert.equal(reply.products.length, 1);
  assert.deepEqual(reply.products[0], { id: 1, name: 'Sữa tươi', price: 18000, imageUrl: undefined, inStock: true });
  assert.match(reply.text, /sản phẩm phù hợp/);
});

test('store chat can find products by category', () => {
  const reply = buildStoreReply('đồ uống', [
    { id: 1, name: 'Nước cam', price: 12000, category: { name: 'Đồ uống' }, inStock: true },
    { id: 2, name: 'Bánh quy', price: 15000, category: { name: 'Bánh kẹo' }, inStock: true },
  ]);
  assert.deepEqual(reply.products.map(product => product.name), ['Nước cam']);

  const stringCategoryReply = buildStoreReply('đồ uống', [
    { id: 3, name: 'Trà xanh', price: 10000, category: 'Đồ uống', inStock: true },
  ]);
  assert.deepEqual(stringCategoryReply.products.map(product => product.name), ['Trà xanh']);
});

test('chat search terms ignore common Vietnamese request words', () => {
  assert.deepEqual(getSearchTerms('Tìm giúp tôi nước cam'), ['nước', 'cam']);
  assert.deepEqual(getSearchTerms('Cần xem hàng sữa tươi'), ['sữa', 'tươi']);
});

test('store chat handles polite thanks', () => {
  const reply = buildStoreReply('Cảm ơn nhé', []);
  assert.match(reply.text, /Không có gì/);
  assert.deepEqual(reply.products, []);
});

test('store chat recommends in-stock products and returns follow-up suggestions', () => {
  const reply = buildStoreReply('Gợi ý sản phẩm', [
    { id: 1, name: 'Nước suối', price: 6000, inStock: true },
    { id: 2, name: 'Dầu ăn', price: 32000, inStock: false },
  ]);
  assert.equal(reply.products.length, 1);
  assert.equal(reply.products[0].name, 'Nước suối');
  assert.ok(reply.suggestions.includes('Tìm đồ uống'));
});

test('store chat filters affordable in-stock products', () => {
  const reply = buildStoreReply('Sản phẩm dưới 15000', [
    { id: 1, name: 'Nước suối', price: 6000, inStock: true },
    { id: 2, name: 'Dầu ăn', price: 32000, inStock: true },
  ]);
  assert.equal(reply.products.length, 1);
  assert.equal(reply.products[0].name, 'Nước suối');
  assert.match(reply.text, /15\.000/);

  const shorthandReply = buildStoreReply('dưới 20k', [
    { id: 1, name: 'Nước suối', price: 6000, inStock: true },
    { id: 2, name: 'Dầu ăn', price: 32000, inStock: true },
  ]);
  assert.deepEqual(shorthandReply.products.map(p => p.id), [1]);
  assert.match(shorthandReply.text, /20\.000/);

  const emptyBudgetReply = buildStoreReply('dưới 2k', [
    { id: 1, name: 'Nước suối', price: 6000, inStock: true },
  ]);
  assert.deepEqual(emptyBudgetReply.products, []);
  assert.match(emptyBudgetReply.text, /Hiện chưa có sản phẩm còn hàng/);
});

test('store chat prioritizes in-stock matches over out-of-stock matches', () => {
  const reply = buildStoreReply('Tìm sữa', [
    { id: 1, name: 'Sữa đặc', price: 22000, inStock: false },
    { id: 2, name: 'Sữa tươi', price: 18000, inStock: true },
  ]);
  assert.deepEqual(reply.products.map(p => p.id), [2, 1]);
});
