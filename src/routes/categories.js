const express = require('express');
const prisma = require('../prisma');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// GET /api/categories
router.get('/', async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { shopId: req.user.shopId },
      include: {
        _count: { select: { products: true } },
      },
      orderBy: { name: 'asc' },
    });

    return res.json({ categories });
  } catch (error) {
    next(error);
  }
});

// POST /api/categories
router.post('/', async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'نام دسته‌بندی الزامی است.' });
    }

    const category = await prisma.category.create({
      data: {
        shopId: req.user.shopId,
        name: String(name).trim(),
      },
    });

    return res.status(201).json({ category });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/categories/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.category.findFirst({
      where: { id: req.params.id, shopId: req.user.shopId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'دسته‌بندی یافت نشد.' });
    }

    await prisma.category.delete({ where: { id: existing.id } });
    return res.json({ message: 'دسته‌بندی با موفقیت حذف شد.' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;