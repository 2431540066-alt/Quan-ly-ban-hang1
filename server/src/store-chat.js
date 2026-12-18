function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd');
}

const stopWords = new Set([
  'cach', 'cho', 'co', 'cua', 'dat', 'gi', 'gio', 'giup', 'hay', 'la', 'mua', 'nao',
  'oi', 'san', 'shop', 'toi', 'tim', 'voi', 'xin', 'ban', 'bao', 'nhieu',
  'em', 'anh', 'chi', 'day', 'duoc', 'khong', 'cac', 'gia', 're', 'tot', 'nhe',
  'can', 'muon', 'xem', 'hoi', 'hang',
]);

function getSearchTerms(message) {
  return String(message || '')
    .trim()
    .split(/[^\p{L}\p{N}]+/u)
    .map(term => ({ raw: term, norm: normalizeText(term) }))
    .filter(({ raw, norm }) => raw.length > 1 && norm.length > 1 && !stopWords.has(norm))
    .map(({ raw }) => raw)
    .slice(0, 5);
}

function parseBudgetLimit(normalized) {
  const match = normalized.match(/\b(?:duoi|toi da|khong qua)\s*([\d.,]+)\s*(k|nghin|ngan|trieu|tr)?\b/);
  if (!match) return null;

  const rawNum = match[1];
  const unit = match[2] || '';
  let value = Number(rawNum.replace(/[.,]/g, ''));
  if (!Number.isFinite(value) || value <= 0) return null;

  if (unit === 'k' || unit === 'nghin' || unit === 'ngan') {
    value *= 1000;
  } else if (unit === 'trieu' || unit === 'tr') {
    value *= 1_000_000;
  } else if (value < 1000) {
    // Assume thousands if someone writes e.g. "dưới 50" for a convenience store
    value *= 1000;
  }
  return Math.round(value);
}

function formatProduct(product) {
  return {
    id: product.id,
    name: product.name,
    price: product.price,
    imageUrl: product.imageUrl,
    inStock: Boolean(product.inStock),
  };
}

function buildStoreReply(message, products, { shippingFee = 0, paymentMethods = ['COD'] } = {}) {
  const normalized = normalizeText(message);
  const safeProducts = Array.isArray(products) ? products : [];
  const suggestions = ['Tìm sản phẩm', 'Phí giao hàng', 'Cách thanh toán', 'Cách đặt hàng'];

  if (/^(xin chao|chao|hello|hi|hey)\b/.test(normalized)) {
    return { text: 'Xin chào! Mình có thể giúp bạn tìm sản phẩm, hỏi phí giao hàng, thanh toán hoặc cách đặt hàng.', products: [], suggestions };
  }
  if (/^(cam on|thanks?|thank you|cam u)/.test(normalized)) {
    return { text: 'Không có gì ạ! Bạn cần mình hỗ trợ tìm sản phẩm hoặc kiểm tra thông tin đặt hàng thêm không?', products: [], suggestions };
  }
  if (/(phi ship|phi giao|giao hang|van chuyen|ship hang)/.test(normalized)) {
    return { text: `Phí giao hàng hiện tại là ${Number(shippingFee || 0).toLocaleString('vi-VN')} ₫. Phí sẽ được hiển thị trong giỏ hàng trước khi bạn đặt đơn.`, products: [], suggestions: ['Cách đặt hàng', 'Cách thanh toán', 'Tìm sản phẩm'] };
  }
  if (/(thanh toan|tra tien|cod|vnpay|momo)/.test(normalized)) {
    const labels = { COD: 'thanh toán khi nhận hàng (COD)', VNPAY: 'VNPay', MOMO: 'MoMo' };
    const methods = (Array.isArray(paymentMethods) && paymentMethods.length ? paymentMethods : ['COD'])
      .map(method => labels[method] || method);
    return { text: `Cửa hàng hỗ trợ ${methods.join(', ')}. Các phương thức đang khả dụng sẽ xuất hiện khi bạn đặt hàng.`, products: [], suggestions: ['Cách đặt hàng', 'Phí giao hàng', 'Khuyến mãi'] };
  }
  if (/(khuyen mai|giam gia|ma giam|voucher|uu dai)/.test(normalized)) {
    return { text: 'Bạn có thể nhập mã khuyến mãi ở giỏ hàng trước khi đặt đơn. Hệ thống sẽ kiểm tra mã còn hiệu lực và tính mức giảm cho bạn.', products: [], suggestions: ['Cách đặt hàng', 'Cách thanh toán', 'Tìm sản phẩm'] };
  }
  if (/(don hang|theo doi|kiem tra don)/.test(normalized)) {
    return { text: 'Đăng nhập tài khoản khách hàng, rồi mở mục “Đơn hàng của tôi” để xem trạng thái và mã vận đơn.', products: [], suggestions: ['Cách đặt hàng', 'Phí giao hàng', 'Cách thanh toán'] };
  }
  if (/(cach dat hang|huong dan dat hang|dat hang the nao|mua hang the nao|gio hang)/.test(normalized)) {
    return { text: 'Bạn chọn sản phẩm rồi nhấn “Thêm vào giỏ”. Trong giỏ hàng, nhập địa chỉ nhận hàng và chọn “Đặt hàng” để hoàn tất.', products: [], suggestions: ['Phí giao hàng', 'Cách thanh toán', 'Khuyến mãi'] };
  }
  if (/(goi y|noi bat|ban chay|san pham hot)/.test(normalized)) {
    const picks = safeProducts.filter(product => product.inStock).sort((a, b) => a.price - b.price).slice(0, 5);
    if (picks.length) {
      return {
        text: 'Đây là một số lựa chọn đang có hàng:',
        products: picks.map(formatProduct),
        suggestions: ['Tìm đồ uống', 'Tìm đồ ăn vặt', 'Tìm gia dụng'],
      };
    }
  }

  const budgetLimit = parseBudgetLimit(normalized);
  if (budgetLimit !== null || /\bgia re\b/.test(normalized)) {
    const limit = budgetLimit ?? 20000;
    const picks = safeProducts
      .filter(product => product.inStock && Number(product.price) <= limit)
      .sort((a, b) => a.price - b.price)
      .slice(0, 5);

    if (picks.length) {
      return {
        text: `Mình tìm thấy sản phẩm đang có hàng với giá không quá ${limit.toLocaleString('vi-VN')} ₫:`,
        products: picks.map(formatProduct),
        suggestions: ['Tìm đồ uống', 'Tìm đồ ăn vặt', 'Gợi ý sản phẩm'],
      };
    }
    return {
      text: `Hiện chưa có sản phẩm còn hàng nào có giá không quá ${limit.toLocaleString('vi-VN')} ₫. Bạn thử mức giá khác hoặc xem gợi ý nhé.`,
      products: [],
      suggestions: ['Gợi ý sản phẩm', 'Tìm đồ uống', 'Tìm đồ ăn vặt'],
    };
  }

  const terms = getSearchTerms(message).map(normalizeText);
  const scored = safeProducts
    .map(product => {
      const categoryName = typeof product.category === 'string'
        ? product.category
        : product.category?.name || '';
      const searchable = normalizeText(`${product.name || ''} ${product.description || ''} ${categoryName}`);
      const score = terms.reduce((acc, term) => acc + (searchable.includes(term) ? 1 : 0), 0);
      return { product, score };
    })
    .filter(result => result.score > 0)
    .sort((a, b) =>
      Number(b.product.inStock) - Number(a.product.inStock) ||
      b.score - a.score ||
      String(a.product.name || '').localeCompare(String(b.product.name || ''), 'vi')
    );

  const matches = scored.slice(0, 5).map(({ product }) => formatProduct(product));

  if (matches.length) {
    return {
      text: 'Mình tìm thấy những sản phẩm phù hợp:',
      products: matches,
      suggestions: ['Tìm đồ uống', 'Tìm đồ ăn vặt', 'Tìm gia dụng'],
    };
  }
  if (terms.length) {
    return {
      text: 'Mình chưa tìm thấy sản phẩm phù hợp. Bạn thử tên sản phẩm khác hoặc hỏi về giao hàng, thanh toán nhé.',
      products: [],
      suggestions: ['Gợi ý sản phẩm', 'Phí giao hàng', 'Cách đặt hàng'],
    };
  }
  return {
    text: 'Mình có thể giúp tìm sản phẩm, phí giao hàng, phương thức thanh toán, khuyến mãi hoặc cách theo dõi đơn hàng.',
    products: [],
    suggestions,
  };
}

module.exports = { buildStoreReply, getSearchTerms };
