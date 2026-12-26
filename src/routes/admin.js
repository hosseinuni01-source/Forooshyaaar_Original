const express = require('express');
const prisma = require('../prisma');
const { authenticate, requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireSuperAdmin);

// GET /api/admin/payments
router.get('/payments', async (req, res, next) => {
  try {
    const { status } = req.query;
    const where = status ? { status: String(status).toUpperCase() } : {};

    const payments = await prisma.subscriptionPayment.findMany({
      where,
      include: {
        shop: {
          select: {
            id: true,
            name: true,
            ownerName: true,
            email: true,
            plan: true,
            planExpiresAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({ payments });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/payments/:id/approve
router.post('/payments/:id/approve', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { note } = req.body || {};

    const payment = await prisma.subscriptionPayment.findUnique({
      where: { id },
      include: { shop: true },
    });

    if (!payment) {
      return res.status(404).json({ error: 'درخواست پرداخت یافت نشد.' });
    }

    if (payment.status !== 'PENDING') {
      return res.status(400).json({ error: 'این درخواست قبلاً بررسی شده است.' });
    }

    // اگر فروشگاه هنوز اشتراک فعال دارد، ۳۰ روز به تاریخ انقضای فعلی اضافه شود
    const now = new Date();
    const baseDate =
      payment.shop.plan === 'PRO' &&
      payment.shop.planExpiresAt &&
      new Date(payment.shop.planExpiresAt) > now
        ? new Date(payment.shop.planExpiresAt)
        : now;

    const newExpiresAt = new Date(baseDate);
    newExpiresAt.setDate(newExpiresAt.getDate() + 30);

    const [updatedPayment, updatedShop] = await prisma.$transaction([
      prisma.subscriptionPayment.update({
        where: { id },
        data: {
          status: 'APPROVED',
          reviewedAt: now,
          ...(note !== undefined ? { note: String(note).trim() } : {}),
        },
      }),
      prisma.shop.update({
        where: { id: payment.shopId },
        data: {
          plan: 'PRO',
          planExpiresAt: newExpiresAt,
        },
        select: {
          id: true,
          name: true,
          email: true,
          plan: true,
          planExpiresAt: true,
        },
      }),
    ]);

    return res.json({
      message: 'فیش پرداخت تأیید شد و پلن فروشگاه به مدت ۳۰ روز به PRO ارتقا یافت.',
      payment: updatedPayment,
      shop: updatedShop,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/payments/:id/reject
router.post('/payments/:id/reject', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { note } = req.body || {};

    const payment = await prisma.subscriptionPayment.findUnique({
      where: { id },
    });

    if (!payment) {
      return res.status(404).json({ error: 'درخواست پرداخت یافت نشد.' });
    }

    if (payment.status !== 'PENDING') {
      return res.status(400).json({ error: 'این درخواست قبلاً بررسی شده است.' });
    }

    const updatedPayment = await prisma.subscriptionPayment.update({
      where: { id },
      data: {
        status: 'REJECTED',
        reviewedAt: new Date(),
        ...(note !== undefined ? { note: String(note).trim() } : {}),
      },
    });

    return res.json({
      message: 'درخواست پرداخت رد شد.',
      payment: updatedPayment,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;