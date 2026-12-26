const express = require('express');
const prisma = require('../prisma');
const { authenticate } = require('../middleware/auth');
const { FREE_LIMITS, sanitizeShop, getEffectivePlan, toInt } = require('../utils/helpers');

const router = express.Router();

router.use(authenticate);

// GET /api/settings
router.get('/settings', async (req, res) => {
  return res.json({ settings: sanitizeShop(req.user.shop) });
});

// PUT /api/settings
router.put('/settings', async (req, res, next) => {
  try {
    const {
      name,
      ownerName,
      instagram,
      whatsapp,
      website,
      defaultLeadDays,
      defaultPackagingCost,
    } = req.body;

    const data = {};

    if (name !== undefined) data.name = String(name).trim();
    if (ownerName !== undefined) data.ownerName = String(ownerName).trim();
    if (instagram !== undefined) data.instagram = instagram ? String(instagram).trim() : null;
    if (whatsapp !== undefined) data.whatsapp = whatsapp ? String(whatsapp).trim() : null;
    if (website !== undefined) data.website = website ? String(website).trim() : null;

    if (defaultLeadDays !== undefined) {
      const leadDays = toInt(defaultLeadDays);
      if (leadDays === null || leadDays < 1) {
        return res.status(400).json({ error: 'تعداد روز تأمین کالا باید عدد صحیح مثبت باشد.' });
      }
      data.defaultLeadDays = leadDays;
    }

    if (defaultPackagingCost !== undefined) {
      const packagingCost = toInt(defaultPackagingCost);
      if (packagingCost === null || packagingCost < 0) {
        return res.status(400).json({ error: 'هزینه بسته‌بندی باید عدد صحیح غیرمنفی باشد.' });
      }
      data.defaultPackagingCost = packagingCost;
    }

    const updated = await prisma.shop.update({
      where: { id: req.user.shopId },
      data,
    });

    return res.json({
      message: 'تنظیمات فروشگاه با موفقیت ذخیره شد.',
      settings: sanitizeShop(updated),
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/subscription
router.get('/subscription', async (req, res, next) => {
  try {
    const shopId = req.user.shopId;
    const shop = req.user.shop;
    const effectivePlan = getEffectivePlan(shop);

    const [productsCount, ordersCount, payments] = await Promise.all([
      prisma.product.count({ where: { shopId } }),
      prisma.order.count({ where: { shopId } }),
      prisma.subscriptionPayment.findMany({
        where: { shopId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return res.json({
      plan: shop.plan,
      effectivePlan,
      planExpiresAt: shop.planExpiresAt,
      usage: {
        productsCount,
        productsLimit: effectivePlan === 'FREE' ? FREE_LIMITS.MAX_PRODUCTS : null,
        ordersCount,
        ordersLimit: effectivePlan === 'FREE' ? FREE_LIMITS.MAX_ORDERS : null,
      },
      payments,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/subscription/request
router.post('/subscription/request', async (req, res, next) => {
  try {
    const { amount, planName = 'PRO_MONTHLY', trackingCode, note } = req.body;

    const parsedAmount = toInt(amount);
    if (parsedAmount === null || parsedAmount <= 0) {
      return res.status(400).json({ error: 'مبلغ پرداختی معتبر نیست.' });
    }

    if (!trackingCode || String(trackingCode).trim().length < 4) {
      return res.status(400).json({ error: 'کد پیگیری یا ۴ رقم آخر کارت الزامی است.' });
    }

    const payment = await prisma.subscriptionPayment.create({
      data: {
        shopId: req.user.shopId,
        amount: parsedAmount,
        planName: String(planName).trim() || 'PRO_MONTHLY',
        trackingCode: String(trackingCode).trim(),
        status: 'PENDING',
        note: note ? String(note).trim() : null,
      },
    });

    return res.status(201).json({
      message: 'درخواست پرداخت شما با موفقیت ثبت شد و پس از بررسی ادمین، اشتراک فعال می‌شود.',
      payment,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;