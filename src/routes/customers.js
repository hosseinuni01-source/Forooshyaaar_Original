const express = require('express');
const prisma = require('../prisma');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// GET /api/customers
router.get('/', async (req, res, next) => {
  try {
    const { search } = req.query;
    const where = { shopId: req.user.shopId };

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q } },
        { phone: { contains: q } },
        { city: { contains: q } },
      ];
    }

    const customers = await prisma.customer.findMany({
      where,
      include: {
        _count: { select: { orders: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({ customers });
  } catch (error) {
    next(error);
  }
});

// POST /api/customers
router.post('/', async (req, res, next) => {
  try {
    const { name, phone, city, address, instagram } = req.body;

    if (!name || !String(name).trim() || !phone || !String(phone).trim()) {
      return res.status(400).json({ error: 'نام و شماره تماس مشتری الزامی است.' });
    }

    const customer = await prisma.customer.create({
      data: {
        shopId: req.user.shopId,
        name: String(name).trim(),
        phone: String(phone).trim(),
        city: city ? String(city).trim() : null,
        address: address ? String(address).trim() : null,
        instagram: instagram ? String(instagram).trim() : null,
      },
    });

    return res.status(201).json({ customer });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/customers/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.customer.findFirst({
      where: { id: req.params.id, shopId: req.user.shopId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'مشتری یافت نشد.' });
    }

    await prisma.customer.delete({ where: { id: existing.id } });
    return res.json({ message: 'مشتری با موفقیت حذف شد.' });
  } catch (error) {
    if (error.code === 'P2003') {
      return res.status(409).json({
        error: 'این مشتری دارای سفارش ثبت‌شده است و قابل حذف نیست.',
      });
    }
    next(error);
  }
});

module.exports = router;