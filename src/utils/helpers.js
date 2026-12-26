const FREE_LIMITS = {
  MAX_PRODUCTS: 5,
  MAX_ORDERS: 20,
};

/**
 * تشخیص پلن فعال واقعی فروشگاه با در نظر گرفتن تاریخ انقضا
 */
function getEffectivePlan(shop) {
  if (!shop) return 'FREE';
  if (shop.role === 'SUPER_ADMIN') return 'PRO';
  if (shop.plan !== 'PRO') return 'FREE';
  if (shop.planExpiresAt && new Date(shop.planExpiresAt) < new Date()) {
    return 'FREE';
  }
  return 'PRO';
}

/**
 * حذف passwordHash از خروجی اطلاعات فروشگاه
 */
function sanitizeShop(shop) {
  if (!shop) return null;
  const { passwordHash, ...safeShop } = shop;
  return {
    ...safeShop,
    effectivePlan: getEffectivePlan(shop),
  };
}

/**
 * تبدیل امن attributes ورودی به رشته JSON معتبر برای ذخیره در SQLite
 */
function serializeAttributes(input) {
  let list = input;

  if (typeof input === 'string') {
    try {
      list = JSON.parse(input);
    } catch {
      return '[]';
    }
  }

  if (!Array.isArray(list)) {
    return '[]';
  }

  const normalized = list
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      key: String(item.key ?? '').trim(),
      value: String(item.value ?? '').trim(),
    }))
    .filter((item) => item.key.length > 0);

  return JSON.stringify(normalized);
}

/**
 * پارس امن JSON رشته attributes به آرایه جاوااسکریپت
 */
function parseAttributes(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatProduct(product) {
  if (!product) return null;
  return {
    ...product,
    attributes: parseAttributes(product.attributes),
  };
}

/**
 * بررسی لغو بودن سفارش (پشتیبانی از وضعیت‌های انگلیسی و فارسی)
 */
function isOrderCancelled(shippingStatus, paymentStatus) {
  const cancelledValues = new Set(['CANCELLED', 'CANCELED', 'لغو شده', 'لغو']);
  const ship = String(shippingStatus || '').trim().toUpperCase();
  const pay = String(paymentStatus || '').trim().toUpperCase();
  return cancelledValues.has(ship) || cancelledValues.has(pay);
}

/**
 * تولید کد یکتا برای سفارش یا خرید در صورت خالی بودن ورودی
 */
function generateCode(prefix) {
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  const timePart = String(Date.now()).slice(-4);
  return `${prefix}-${timePart}${randomPart}`;
}

/**
 * تبدیل ورودی به عدد صحیح معتبر
 */
function toInt(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.trunc(num);
}

/**
 * پارس تاریخ معتبر
 */
function parseDateOrDefault(value, fallback = new Date()) {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

module.exports = {
  FREE_LIMITS,
  getEffectivePlan,
  sanitizeShop,
  serializeAttributes,
  parseAttributes,
  formatProduct,
  isOrderCancelled,
  generateCode,
  toInt,
  parseDateOrDefault,
};