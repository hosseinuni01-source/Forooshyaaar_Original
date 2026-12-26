const express = require('express');
const prisma = require('../prisma');
const { authenticate } = require('../middleware/auth');
const {
  FREE_LIMITS,
  isOrderCancelled,
  generateCode,
  toInt,
  parseDateOrDefault,
} = require('../utils/helpers');

const router = express.Router();

router.use(authenticate);

// GET /api/orders
router.get('/', async (req, res, next) => {
  try {
    const { shippingStatus, paymentStatus } = req.query;
    const where = { shopId: req.user.shopId };

    if (shippingStatus) where.shippingStatus = String(shippingStatus);
    if (paymentStatus) where.paymentStatus = String(paymentStatus);

    const orders = await prisma.order.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, phone: true, city: true } },
        product: { select: { id: true, code: true, name: true, stock: true } },
      },
      orderBy: { date: 'desc' },
    });

    return res.json({ orders });
  } catch (error) {
    next(error);
  }
});

// POST /api/orders
router.post('/', async (req, res, next) => {
  try {
    const shopId = req.user.shopId;

    // بررسی محدودیت پلن رایگان (حداکثر ۲۰ سفارش)
    if (req.user.effectivePlan === 'FREE') {
      const currentOrderCount = await prisma.order.count({ where: { shopId } });
      if (currentOrderCount >= FREE_LIMITS.MAX_ORDERS) {
        return res.status(403).json({
          error: 'ظرفیت پلن رایگان (۲۰ سفارش) تکمیل شده است. لطفاً اشتراک خود را ارتقا دهید.',
          code: 'FREE_PLAN_ORDER_LIMIT',
        });
      }
    }

    const {
      orderCode,
      customerId,
      productId,
      qty,
      unitPrice,
      unitCost,
      channel = 'اینستاگرام',
      paymentStatus = 'PAID',
      shippingStatus = 'PENDING',
      date,
      note,
    } = req.body;

    if (!customerId || !productId) {
      return res.status(400).json({ error: 'انتخاب مشتری و محصول الزامی است.' });
    }

    const parsedQty = toInt(qty);
    if (parsedQty === null || parsedQty <= 0) {
      return res.status(400).json({ error: 'تعداد سفارش (qty) باید عدد صحیح بزرگتر از صفر باشد.' });
    }

    const [customer, product] = await Promise.all([
      prisma.customer.findFirst({ where: { id: String(customerId), shopId } }),
      prisma.product.findFirst({ where: { id: String(productId), shopId } }),
    ]);

    if (!customer) {
      return res.status(404).json({ error: 'مشتری انتخاب‌شده در فروشگاه شما یافت نشد.' });
    }
    if (!product) {
      return res.status(404).json({ error: 'محصول انتخاب‌شده در فروشگاه شما یافت نشد.' });
    }

    const finalUnitPrice = unitPrice !== undefined ? toInt(unitPrice) : product.sellPrice;
    const finalUnitCost = unitCost !== undefined ? toInt(unitCost) : product.buyPrice;

    if (finalUnitPrice === null || finalUnitPrice < 0 || finalUnitCost === null || finalUnitCost < 0) {
      return res.status(400).json({ error: 'قیمت فروش و قیمت تمام‌شده واحد باید غیرمنفی باشند.' });
    }

    const cancelled = isOrderCancelled(shippingStatus, paymentStatus);

    const order = await prisma.$transaction(async (tx) => {
      if (!cancelled) {
        const freshProduct = await tx.product.findUnique({ where: { id: product.id } });
        if (freshProduct.stock < parsedQty) {
          const err = new Error(`موجودی کالای «${freshProduct.name}» کافی نیست. موجودی فعلی: ${freshProduct.stock}`);
          err.statusCode = 400;
          throw err;
        }

        await tx.product.update({
          where: { id: product.id },
          data: { stock: { decrement: parsedQty } },
        });
      }

      return tx.order.create({
        data: {
          shopId,
          orderCode: orderCode && String(orderCode).trim() ? String(orderCode).trim() : generateCode('ORD'),
          customerId: customer.id,
          productId: product.id,
          qty: parsedQty,
          unitPrice: finalUnitPrice,
          unitCost: finalUnitCost,
          channel: String(channel).trim(),
          paymentStatus: String(paymentStatus).trim(),
          shippingStatus: String(shippingStatus).trim(),
          date: parseDateOrDefault(date),
          note: note ? String(note).trim() : null,
        },
        include: {
          customer: { select: { id: true, name: true, phone: true, city: true } },
          product: { select: { id: true, code: true, name: true, stock: true } },
        },
      });
    });

    return res.status(201).json({ order });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    next(error);
  }
});

// PUT /api/orders/:id
router.put('/:id', async (req, res, next) => {
  try {
    const shopId = req.user.shopId;
    const existing = await prisma.order.findFirst({
      where: { id: req.params.id, shopId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'سفارش یافت نشد.' });
    }

    const {
      customerId,
      productId,
      qty,
      unitPrice,
      unitCost,
      channel,
      paymentStatus,
      shippingStatus,
      date,
      note,
    } = req.body;

    const newCustomerId = customerId !== undefined ? String(customerId) : existing.customerId;
    const newProductId = productId !== undefined ? String(productId) : existing.productId;
    const newQty = qty !== undefined ? toInt(qty) : existing.qty;
    const newUnitPrice = unitPrice !== undefined ? toInt(unitPrice) : existing.unitPrice;
    const newUnitCost = unitCost !== undefined ? toInt(unitCost) : existing.unitCost;
    const newPaymentStatus = paymentStatus !== undefined ? String(paymentStatus).trim() : existing.paymentStatus;
    const newShippingStatus = shippingStatus !== undefined ? String(shippingStatus).trim() : existing.shippingStatus;

    if (newQty === null || newQty <= 0) {
      return res.status(400).json({ error: 'تعداد سفارش باید عدد صحیح بزرگتر از صفر باشد.' });
    }
    if (newUnitPrice === null || newUnitPrice < 0 || newUnitCost === null || newUnitCost < 0) {
      return res.status(400).json({ error: 'قیمت‌ها باید غیرمنفی باشند.' });
    }

    if (newCustomerId !== existing.customerId) {
      const customerExists = await prisma.customer.findFirst({
        where: { id: newCustomerId, shopId },
      });
      if (!customerExists) {
        return res.status(404).json({ error: 'مشتری جدید در فروشگاه شما یافت نشد.' });
      }
    }

    if (newProductId !== existing.productId) {
      const productExists = await prisma.product.findFirst({
        where: { id: newProductId, shopId },
      });
      if (!productExists) {
        return res.status(404).json({ error: 'محصول جدید در فروشگاه شما یافت نشد.' });
      }
    }

    const wasCancelled = isOrderCancelled(existing.shippingStatus, existing.paymentStatus);
    const willBeCancelled = isOrderCancelled(newShippingStatus, newPaymentStatus);

    const updatedOrder = await prisma.$transaction(async (tx) => {
      // حالت ۱: سفارش فعال بود و اکنون لغو می‌شود -> بازگشت موجودی به انبار
      if (!wasCancelled && willBeCancelled) {
        await tx.product.update({
          where: { id: existing.productId },
          data: { stock: { increment: existing.qty } },
        });
      }
      // حالت ۲: سفارش قبلاً لغو بود و اکنون دوباره فعال می‌شود -> کسر موجودی از انبار
      else if (wasCancelled && !willBeCancelled) {
        const targetProduct = await tx.product.findUnique({ where: { id: newProductId } });
        if (targetProduct.stock < newQty) {
          const err = new Error(`موجودی کالای «${targetProduct.name}» برای فعال‌سازی مجدد سفارش کافی نیست.`);
          err.statusCode = 400;
          throw err;
        }
        await tx.product.update({
          where: { id: newProductId },
          data: { stock: { decrement: newQty } },
        });
      }
      // حالت ۳: سفارش فعال بوده و همچنان فعال است -> تنظیم اختلاف تعداد یا تغییر محصول
      else if (!wasCancelled && !willBeCancelled) {
        if (existing.productId === newProductId) {
          const diff = newQty - existing.qty;
          if (diff > 0) {
            const currentProduct = await tx.product.findUnique({ where: { id: newProductId } });
            if (currentProduct.stock < diff) {
              const err = new Error(`موجودی کالا برای افزایش تعداد کافی نیست. موجودی فعلی: ${currentProduct.stock}`);
              err.statusCode = 400;
              throw err;
            }
            await tx.product.update({
              where: { id: newProductId },
              data: { stock: { decrement: diff } },
            });
          } else if (diff < 0) {
            await tx.product.update({
              where: { id: newProductId },
              data: { stock: { increment: Math.abs(diff) } },
            });
          }
        } else {
          // بازگشت موجودی محصول قبلی و کسر از محصول جدید
          await tx.product.update({
            where: { id: existing.productId },
            data: { stock: { increment: existing.qty } },
          });

          const newProduct = await tx.product.findUnique({ where: { id: newProductId } });
          if (newProduct.stock < newQty) {
            const err = new Error(`موجودی کالای «${newProduct.name}» کافی نیست. موجودی فعلی: ${newProduct.stock}`);
            err.statusCode = 400;
            throw err;
          }
          await tx.product.update({
            where: { id: newProductId },
            data: { stock: { decrement: newQty } },
          });
        }
      }

      return tx.order.update({
        where: { id: existing.id },
        data: {
          customerId: newCustomerId,
          productId: newProductId,
          qty: newQty,
          unitPrice: newUnitPrice,
          unitCost: newUnitCost,
          channel: channel !== undefined ? String(channel).trim() : existing.channel,
          paymentStatus: newPaymentStatus,
          shippingStatus: newShippingStatus,
          date: date !== undefined ? parseDateOrDefault(date, existing.date) : existing.date,
          note: note !== undefined ? (note ? String(note).trim() : null) : existing.note,
        },
        include: {
          customer: { select: { id: true, name: true, phone: true, city: true } },
          product: { select: { id: true, code: true, name: true, stock: true } },
        },
      });
    });

    return res.json({ order: updatedOrder });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    next(error);
  }
});

// DELETE /api/orders/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.order.findFirst({
      where: { id: req.params.id, shopId: req.user.shopId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'سفارش یافت نشد.' });
    }

    const wasCancelled = isOrderCancelled(existing.shippingStatus, existing.paymentStatus);

    await prisma.$transaction(async (tx) => {
      // اگر سفارش پیش از حذف لغو نشده بود، موجودی به انبار بازگردد
      if (!wasCancelled) {
        await tx.product.update({
          where: { id: existing.productId },
          data: { stock: { increment: existing.qty } },
        });
      }

      await tx.order.delete({ where: { id: existing.id } });
    });

    return res.json({ message: 'سفارش با موفقیت حذف شد و موجودی انبار به‌روزرسانی گردید.' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;