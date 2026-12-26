const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../prisma');
const { authenticate, signToken } = require('../middleware/auth');
const { sanitizeShop } = require('../utils/helpers');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { name, ownerName, email, password, instagram, whatsapp, website } = req.body;

    if (!name || !ownerName || !email || !password) {
      return res.status(400).json({
        error: 'نام فروشگاه، نام مالک، ایمیل و رمز عبور الزامی هستند.',
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
    }

    const existing = await prisma.shop.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      return res.status(409).json({ error: 'این ایمیل قبلاً ثبت‌نام شده است.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);

    const shop = await prisma.shop.create({
      data: {
        name: String(name).trim(),
        ownerName: String(ownerName).trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'USER',
        plan: 'FREE',
        instagram: instagram ? String(instagram).trim() : null,
        whatsapp: whatsapp ? String(whatsapp).trim() : null,
        website: website ? String(website).trim() : null,
      },
    });

    const token = signToken(shop);

    return res.status(201).json({
      message: 'فروشگاه شما با موفقیت ایجاد شد.',
      token,
      shop: sanitizeShop(shop),
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'ایمیل و رمز عبور الزامی هستند.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const shop = await prisma.shop.findUnique({
      where: { email: normalizedEmail },
    });

    if (!shop) {
      return res.status(401).json({ error: 'ایمیل یا رمز عبور اشتباه است.' });
    }

    const isPasswordValid = await bcrypt.compare(String(password), shop.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'ایمیل یا رمز عبور اشتباه است.' });
    }

    const token = signToken(shop);

    return res.json({
      token,
      shop: sanitizeShop(shop),
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  return res.json({
    shop: sanitizeShop(req.user.shop),
  });
});

module.exports = router;