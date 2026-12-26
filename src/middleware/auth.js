const jwt = require('jsonwebtoken');
const prisma = require('../prisma');
const { getEffectivePlan } = require('../utils/helpers');

const JWT_SECRET = process.env.JWT_SECRET || 'modirforoosh-dev-secret-key';

function signToken(shop) {
  return jwt.sign(
    {
      shopId: shop.id,
      email: shop.email,
      role: shop.role,
    },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * احراز هویت و تزریق req.user.shopId و اطلاعات به‌روز فروشگاه
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'توکن احراز هویت ارسال نشده است.' });
    }

    const token = authHeader.slice(7).trim();
    const payload = jwt.verify(token, JWT_SECRET);

    const shop = await prisma.shop.findUnique({
      where: { id: payload.shopId },
    });

    if (!shop) {
      return res.status(401).json({ error: 'حساب کاربری یافت نشد.' });
    }

    req.user = {
      shopId: shop.id,
      email: shop.email,
      role: shop.role,
      plan: shop.plan,
      effectivePlan: getEffectivePlan(shop),
      shop,
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'نشست کاربری شما منقضی شده است. لطفاً مجدداً وارد شوید.' });
    }
    return res.status(401).json({ error: 'توکن نامعتبر است.' });
  }
}

/**
 * محدودسازی دسترسی فقط برای نقش SUPER_ADMIN
 */
function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'دسترسی غیرمجاز. این بخش مخصوص سوپر ادمین است.' });
  }
  next();
}

module.exports = {
  signToken,
  authenticate,
  requireSuperAdmin,
};