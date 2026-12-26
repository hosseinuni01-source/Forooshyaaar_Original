const express = require('express');
const prisma = require('../prisma');
const { authenticate } = require('../middleware/auth');
const { toInt, parseDateOrDefault } = require('../utils/helpers');

const router = express.Router();

router.use(authenticate);

// GET /api/expenses
router.get('/', async (req, res, next) => {
  try {
    const expenses = await prisma.expense.findMany({
      where: { shopId: req.user.shopId },
      orderBy: { date: 'desc' },
    });

    return res.json({ expenses });
  } catch (error) {
    next(error);
  }
});

// POST /api/expenses
router.post('/', async (req, res, next) => {
  try {
    const { title, category, amount, date, note } = req.body;

    if (!title || !String(title).trim() || !category || !String(category).trim()) {
      return res.status(400).json({ error: 'عنوان و دسته‌بندی هزینه الزامی است.' });
    }

    const parsedAmount = toInt(amount);
    if (parsedAmount === null || parsedAmount <= 0) {
      return res.status(400).json({ error: 'مبلغ هزینه باید عدد صحیح بزرگتر از صفر باشد.' });
    }

    const expense = await prisma.expense.create({
      data: {
        shopId: req.user.shopId,
        title: String(title).trim(),
        category: String(category).trim(),
        amount: parsedAmount,
        date: parseDateOrDefault(date),
        note: note ? String(note).trim() : null,
      },
    });

    return res.status(201).json({ expense });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.expense.findFirst({
      where: { id: req.params.id, shopId: req.user.shopId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'هزینه یافت نشد.' });
    }

    await prisma.expense.delete({ where: { id: existing.id } });
    return res.json({ message: 'هزینه با موفقیت حذف شد.' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;