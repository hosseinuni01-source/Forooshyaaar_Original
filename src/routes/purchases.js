const express = require('express');
const prisma = require('../prisma');
const { authenticate } = require('../middleware/auth');
const { generateCode, toInt, parseDateOrDefault } = require('../utils/helpers');

const router = express.Router();

router.use(authenticate);

// GET /api/purchases
router.get('/', async (req, res, next) => {
  try {
    const purchases = await prisma.purchase.findMany({
      where: { shopId: req.user.shopId },
      include: {
        product: { select: { id: true, code: true, name: true, stock: true, buyPrice: true } },
      },
      orderBy: { date: 'desc' },
    });

    return res.json({ purchases });
  } catch (error) {
    next(error);
  }
});

// POST /api/purchases
router.post('/', async (req, res, next) => {
  try {
    const shopId = req.user.shopId;
    const {
      purchaseCode,
      supplier,
      productId,
      qty,
      unitCost,
      date,
      status = 'RECEIVED',
    } = req.body;

    if (!supplier || !String(supplier).trim() || !productId) {
      return res.status(400).json({ error: 'نام تأمین‌کننده و انتخاب محصول الزامی است.' });
    }

    const parsedQty = toInt(qty);
    const parsedUnitCost = toInt(unitCost);

    if (parsedQty === null || parsedQty <= 0) {
      return res.status(400).json({ error: 'تعداد خرید باید عدد صحیح بزرگتر از صفر باشد.' });
    }
    if (parsedUnitCost === null || parsedUnitCost < 0) {
      return res.status(400).json({ error: 'قیمت خرید واحد باید عدد صحیح غیرمنفی باشد.' });
    }

    const product = await prisma.product.findFirst({
      where: { id: String(productId), shopId },
    });

    if (!product) {
      return res.status(404).json({ error: 'محصول انتخاب‌شده در فروشگاه شما یافت نشد.' });
    }

    const normalizedStatus = String(status).trim();
    const isCancelled = ['CANCELLED', 'CANCELED', 'لغو شده'].includes(normalizedStatus.toUpperCase());

    const purchase = await prisma.$transaction(async (tx) => {
      if (!isCancelled) {
        // افزایش موجودی انبار و به‌روزرسانی قیمت خرید محصول
        await tx.product.update({
          where: { id: product.id },
          data: {
            stock: { increment: parsedQty },
            buyPrice: parsedUnitCost,
          },
        });
      }

      return tx.purchase.create({
        data: {
          shopId,
          purchaseCode:
            purchaseCode && String(purchaseCode).trim()
              ? String(purchaseCode).trim()
              : generateCode('PUR'),
          supplier: String(supplier).trim(),
          productId: product.id,
          qty: parsedQty,
          unitCost: parsedUnitCost,
          date: parseDateOrDefault(date),
          status: normalizedStatus,
        },
        include: {
          product: { select: { id: true, code: true, name: true, stock: true, buyPrice: true } },
        },
      });
    });

    return res.status(201).json({ purchase });
  } catch (error) {
    next(error);
  }
});

module.exports = router;