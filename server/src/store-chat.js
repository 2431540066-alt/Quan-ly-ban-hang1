function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
}

const stopWords = new Set([
  'cach', 'cho', 'co', 'cua', 'dat', 'gi', 'gio', 'giup', 'hay', 'la', 'mua', 'nao',
  'oi', 'san', 'shop', 'toi', 'tim', 'voi', 'xin', 'ban', 'bao', 'nhieu',
  'em', 'anh', 'chi', 'day', 'duoc', 'khong', 'cac',
]);

function getSearchTerms(message) {
  return String(message || '')
    .trim()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(term => term.length > 1 && !stopWords.has(normalizeText(term)) && term.toLocaleLowerCase('vi') !== 'hàng')
    .slice(0, 5);
}

function buildStoreReply(message, products, { shippingFee = 0, paymentMethods = ['COD'] } = {}) {
  const normalized = normalizeText(message);
  if (/^(xin chao|chao|hello|hi|hey)\b/.test(normalized)) {
    return { text: 'Xin chào! Mình có thể giúp bạn tìm sản phẩm, hỏi phí giao hàng, thanh toán hoặc cách đặt hàng.', products: [] };
  }
  if (/^(cam on|thanks?|thank you|cam u)/.test(normalized)) {
    return { text: 'Không có gì ạ! Bạn cần mình hỗ trợ tìm sản phẩm hoặc kiểm tra thông tin đặt hàng thêm không?', products: [] };
  }
  if (/(phi ship|phi giao|giao hang|van chuyen|ship hang)/.test(normalized)) {
    return { text: `Phí giao hàng hiện tại là ${Number(shippingFee).toLocaleString('vi-VN')} ₫. Phí sẽ được hiển thị trong giỏ hàng trước khi bạn đặt đơn.`, products: [] };
  }
  if (/(thanh toan|tra tien|cod|vnpay|momo)/.test(normalized)) {
    const labels = { COD: 'thanh toán khi nhận hàng (COD)', VNPAY: 'VNPay', MOMO: 'MoMo' };
    const methods = paymentMethods.map(method => labels[method] || method);
    return { text: `Cửa hàng hỗ trợ ${methods.join(', ')}. Các phương thức đang khả dụng sẽ xuất hiện khi bạn đặt hàng.`, products: [] };
  }
  if (/(khuyen mai|giam gia|ma giam|voucher|uu dai)/.test(normalized)) {
    return { text: 'Bạn có thể nhập mã khuyến mãi ở giỏ hàng trước khi đặt đơn. Hệ thống sẽ kiểm tra mã còn hiệu lực và tính mức giảm cho bạn.', products: [] };
  }
  if (/(don hang|theo doi|kiem tra don)/.test(normalized)) {
    return { text: 'Đăng nhập tài khoản khách hàng, rồi mở mục “Đơn hàng của tôi” để xem trạng thái và mã vận đơn.', products: [] };
  }
  if (/(cach dat hang|huong dan dat hang|dat hang the nao|mua hang the nao|gio hang)/.test(normalized)) {
    return { text: 'Bạn chọn sản phẩm rồi nhấn “Thêm vào giỏ”. Trong giỏ hàng, nhập địa chỉ nhận hàng và chọn “Đặt hàng” để hoàn tất.', products: [] };
  }

  const terms = getSearchTerms(message).map(normalizeText);
  const matches = (products || [])
    .map(product => {
      const searchable = normalizeText(`${product.name} ${product.description || ''} ${product.category?.name || ''}`);
      return { product, score: terms.filter(term => searchable.includes(term)).length };
    })
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name, 'vi'))
    .slice(0, 5)
    .map(({ product }) => ({
      id: product.id,
      name: product.name,
      price: product.price,
      imageUrl: product.imageUrl,
      inStock: product.inStock,
    }));

  if (matches.length) return { text: 'Mình tìm thấy những sản phẩm phù hợp:', products: matches };
  if (terms.length) return { text: 'Mình chưa tìm thấy sản phẩm phù hợp. Bạn thử tên sản phẩm khác hoặc hỏi về giao hàng, thanh toán nhé.', products: [] };
  return { text: 'Mình có thể giúp tìm sản phẩm, phí giao hàng, phương thức thanh toán, khuyến mãi hoặc cách theo dõi đơn hàng.', products: [] };
}

module.exports = { buildStoreReply, getSearchTerms };
