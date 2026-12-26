const express = require('express');
const prisma = require('../prisma');
const { authenticate } = require('../middleware/auth');
const {
  FREE_LIMITS,
  serializeAttributes,
  formatProduct,
  generateCode,
  toInt,
} = require('../utils/helpers');

const router = express.Router();

router.use(authenticate);

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const { categoryId, search } = req.query;
    const where = { shopId: req.user.shopId };

    if (categoryId) {
      where.categoryId = String(categoryId);
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q } },
        { code: { contains: q } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });

    return res.json({
      products: products.map(formatProduct),
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/products
router.post('/', async (req, res, next) => {
  try {
    const shopId = req.user.shopId;

    // بررسی محدودیت پلن رایگان (حداکثر ۵ محصول)
    if (req.user.effectivePlan === 'FREE') {
      const currentCount = await prisma.product.count({ where: { shopId } });
      if (currentCount >= FREE_LIMITS.MAX_PRODUCTS) {
        return res.status(403).json({
          error: 'ظرفیت پلن رایگان (۵ محصول) تکمیل شده است. لطفاً اشتراک خود را ارتقا دهید.',
          code: 'FREE_PLAN_PRODUCT_LIMIT',
        });
      }
    }

    const {
      categoryId,
      code,
      name,
      buyPrice,
      sellPrice,
      stock = 0,
      minStock = 5,
      baseSales30d = 0,
      attributes = [],
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'نام محصول الزامی است.' });
    }

    const parsedBuyPrice = toInt(buyPrice);
    const parsedSellPrice = toInt(sellPrice);
    const parsedStock = toInt(stock, 0);
    const parsedMinStock = toInt(minStock, 5);
    const parsedBaseSales = toInt(baseSales30d, 0);

    if (parsedBuyPrice === null || parsedBuyPrice < 0 || parsedSellPrice === null || parsedSellPrice < 0) {
      return res.status(400).json({ error: 'قیمت خرید و قیمت فروش باید اعداد صحیح غیرمنفی باشند.' });
    }

    if (parsedStock < 0 || parsedMinStock < 0 || parsedBaseSales < 0) {
      return res.status(400).json({ error: 'موجودی، حداقل موجودی و فروش پایه نمی‌توانند منفی باشند.' });
    }

    // اطمینان از تعلق دسته‌بندی به همین فروشگاه
    let validCategoryId = null;
    if (categoryId) {
      const cat = await prisma.category.findFirst({
        where: { id: String(categoryId), shopId },
      });
      if (!cat) {
        return res.status(404).json({ error: 'دسته‌بندی انتخاب‌شده در فروشگاه شما یافت نشد.' });
      }
      validCategoryId = cat.id;
    }

    const product = await prisma.product.create({
      data: {
        shopId,
        categoryId: validCategoryId,
        code: code && String(code).trim() ? String(code).trim() : generateCode('PRD'),
        name: String(name).trim(),
        buyPrice: parsedBuyPrice,
        sellPrice: parsedSellPrice,
        stock: parsedStock,
        minStock: parsedMinStock,
        baseSales30d: parsedBaseSales,
        attributes: serializeAttributes(attributes),
      },
      include: {
        category: { select: { id: true, name: true } },
      },
    });

    return res.status(201).json({
      product: formatProduct(product),
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'کد محصول در فروشگاه شما تکراری است.' });
    }
    next(error);
  }
});

// PUT /api/products/:id
router.put('/:id', async (req, res, next) => {
  try {
    const shopId = req.user.shopId;
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, shopId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'محصول یافت نشد.' });
    }

    const {
      categoryId,
      code,
      name,
      buyPrice,
      sellPrice,
      stock,
      minStock,
      baseSales30d,
      attributes,
    } = req.body;

    const data = {};

    if (categoryId !== undefined) {
      if (categoryId === null || categoryId === '') {
        data.categoryId = null;
      } else {
        const cat = await prisma.category.findFirst({
          where: { id: String(categoryId), shopId },
        });
        if (!cat) {
          return res.status(404).json({ error: 'دسته‌بندی انتخاب‌شده یافت نشد.' });
        }
        data.categoryId = cat.id;
      }
    }

    if (code !== undefined && String(code).trim()) data.code = String(code).trim();
    if (name !== undefined && String(name).trim()) data.name = String(name).trim();

    if (buyPrice !== undefined) {
      const val = toInt(buyPrice);
      if (val === null || val < 0) return res.status(400).json({ error: 'قیمت خرید نامعتبر است.' });
      data.buyPrice = val;
    }

    if (sellPrice !== undefined) {
      const val = toInt(sellPrice);
      if (val === null || val < 0) return res.status(400).json({ error: 'قیمت فروش نامعتبر است.' });
      data.sellPrice = val;
    }

    if (stock !== undefined) {
      const val = toInt(stock);
      if (val === null || val < 0) return res.status(400).json({ error: 'موجودی نامعتبر است.' });
      data.stock = val;
    }

    if (minStock !== undefined) {
      const val = toInt(minStock);
      if (val === null || val < 0) return res.status(400).json({ error: 'حداقل موجودی نامعتبر است.' });
      data.minStock = val;
    }

    if (baseSales30d !== undefined) {
      const val = toInt(baseSales30d);
      if (val === null || val < 0) return res.status(400).json({ error: 'فروش پایه ۳۰ روزه نامعتبر است.' });
      data.baseSales30d = val;
    }

    if (attributes !== undefined) {
      data.attributes = serializeAttributes(attributes);
    }

    const updated = await prisma.product.update({
      where: { id: existing.id },
      data,
      include: {
        category: { select: { id: true, name: true } },
      },
    });

    return res.json({
      product: formatProduct(updated),
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'کد محصول در فروشگاه شما تکراری است.' });
    }
    next(error);
  }
});

// DELETE /api/products/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, shopId: req.user.shopId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'محصول یافت نشد.' });
    }

    await prisma.product.delete({ where: { id: existing.id } });
    return res.json({ message: 'محصول با موفقیت حذف شد.' });
  } catch (error) {
    if (error.code === 'P2003') {
      return res.status(409).json({
        error: 'این محصول در سفارش‌ها یا خریدهای ثبت‌شده استفاده شده و قابل حذف نیست.',
      });
    }
    next(error);
  }
});

module.exports = router;