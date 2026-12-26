const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('شروع تزریق داده‌های اولیه مدیرفروش...');

  // 1. سوپر ادمین
  const adminPasswordHash = await bcrypt.hash('admin123456', 10);
  const admin = await prisma.shop.upsert({
    where: { email: 'admin@modirforoosh.ir' },
    update: {},
    create: {
      name: 'پنل مدیریت مدیرفروش',
      ownerName: 'مدیر کل سیستم',
      email: 'admin@modirforoosh.ir',
      passwordHash: adminPasswordHash,
      role: 'SUPER_ADMIN',
      plan: 'PRO',
      planExpiresAt: null,
    },
  });
  console.log('سوپر ادمین آماده شد:', admin.email);

  // 2. فروشگاه نمونه PRO
  const proPasswordHash = await bcrypt.hash('demo123456', 10);
  const proExpiresAt = new Date();
  proExpiresAt.setDate(proExpiresAt.getDate() + 30);

  const proShop = await prisma.shop.upsert({
    where: { email: 'demo@shop.ir' },
    update: {},
    create: {
      name: 'فروشگاه اکسسوری و دکور آوا',
      ownerName: 'سارا محمدی',
      email: 'demo@shop.ir',
      passwordHash: proPasswordHash,
      role: 'USER',
      plan: 'PRO',
      planExpiresAt: proExpiresAt,
      instagram: '@ava.decor.shop',
      whatsapp: '09121112233',
      website: 'https://avadecor.ir',
      defaultLeadDays: 30,
      defaultPackagingCost: 22000,
    },
  });

  const existingProProducts = await prisma.product.count({ where: { shopId: proShop.id } });
  if (existingProProducts === 0) {
    // دسته‌بندی‌ها
    const catDecor = await prisma.category.create({
      data: { shopId: proShop.id, name: 'دکوراسیون و شمع' },
    });
    const catTech = await prisma.category.create({
      data: { shopId: proShop.id, name: 'لوازم جانبی دیجیتال' },
    });
    const catCare = await prisma.category.create({
      data: { shopId: proShop.id, name: 'مراقبت شخصی و هدیه' },
    });

    // ۵ محصول با ویژگی‌های پویا (مناسب فروشگاه‌های غیرپوشاک)
    const products = await Promise.all([
      prisma.product.create({
        data: {
          shopId: proShop.id,
          categoryId: catDecor.id,
          code: 'DEC-101',
          name: 'شمع دست‌ساز سویا با رایحه وانیل',
          buyPrice: 95000,
          sellPrice: 210000,
          stock: 8,
          minStock: 10,
          baseSales30d: 18,
          attributes: JSON.stringify([
            { key: 'رایحه', value: 'وانیل و چوب صندل' },
            { key: 'وزن', value: '250 گرم' },
            { key: 'ظرف', value: 'شیشه مات مشکی' },
          ]),
        },
      }),
      prisma.product.create({
        data: {
          shopId: proShop.id,
          categoryId: catDecor.id,
          code: 'DEC-102',
          name: 'سینی دکوراتیو سنگ مصنوعی بیضی',
          buyPrice: 120000,
          sellPrice: 280000,
          stock: 15,
          minStock: 6,
          baseSales30d: 12,
          attributes: JSON.stringify([
            { key: 'رنگ', value: 'سفید رگه‌طلایی' },
            { key: 'ابعاد', value: '18x10 سانتی‌متر' },
            { key: 'ضدآب', value: 'بله' },
          ]),
        },
      }),
      prisma.product.create({
        data: {
          shopId: proShop.id,
          categoryId: catTech.id,
          code: 'TCH-201',
          name: 'استند مگ‌سیف رومیزی آلومینیومی',
          buyPrice: 340000,
          sellPrice: 650000,
          stock: 4,
          minStock: 5,
          baseSales30d: 14,
          attributes: JSON.stringify([
            { key: 'جنس', value: 'آلومینیوم CNC' },
            { key: 'رنگ', value: 'خاکستری فضایی' },
            { key: 'گارانتی', value: '۶ ماهه' },
          ]),
        },
      }),
      prisma.product.create({
        data: {
          shopId: proShop.id,
          categoryId: catTech.id,
          code: 'TCH-202',
          name: 'کابل شارژ سریع کنفی Type-C',
          buyPrice: 110000,
          sellPrice: 245000,
          stock: 30,
          minStock: 10,
          baseSales30d: 20,
          attributes: JSON.stringify([
            { key: 'طول', value: '1.5 متر' },
            { key: 'توان', value: '60 وات' },
            { key: 'رنگ', value: 'مشکی' },
          ]),
        },
      }),
      prisma.product.create({
        data: {
          shopId: proShop.id,
          categoryId: catCare.id,
          code: 'CAR-301',
          name: 'پک هدیه اسپا و بمب حمام لاوندر',
          buyPrice: 185000,
          sellPrice: 390000,
          stock: 12,
          minStock: 5,
          baseSales30d: 9,
          attributes: JSON.stringify([
            { key: 'تعداد اقلام', value: '4 عدد' },
            { key: 'رایحه', value: 'اسطوخودوس' },
            { key: 'بسته‌بندی', value: 'باکس کادویی کرافت' },
          ]),
        },
      }),
    ]);

    // ۳ مشتری
    const customers = await Promise.all([
      prisma.customer.create({
        data: {
          shopId: proShop.id,
          name: 'نگار کریمی',
          phone: '09123456789',
          city: 'تهران',
          address: 'سعادت‌آباد، خیابان سرو غربی، پلاک ۲۴',
          instagram: '@negar.k',
        },
      }),
      prisma.customer.create({
        data: {
          shopId: proShop.id,
          name: 'امیرحسین رضایی',
          phone: '09359876543',
          city: 'اصفهان',
          address: 'خیابان نظر میانی، کوچه ۱۲، واحد ۳',
          instagram: '@amir.rezaei',
        },
      }),
      prisma.customer.create({
        data: {
          shopId: proShop.id,
          name: 'مهسا تهرانی',
          phone: '09192223344',
          city: 'شیراز',
          address: 'بلوار ستارخان، مجتمع آفتاب، واحد ۸',
          instagram: '@mahsa.th',
        },
      }),
    ]);

    const daysAgo = (days) => {
      const d = new Date();
      d.setDate(d.getDate() - days);
      return d;
    };

    // سفارش‌های نمونه
    await prisma.order.createMany({
      data: [
        {
          shopId: proShop.id,
          orderCode: 'ORD-1001',
          customerId: customers[0].id,
          productId: products[0].id,
          qty: 3,
          unitPrice: products[0].sellPrice,
          unitCost: products[0].buyPrice,
          channel: 'اینستاگرام',
          paymentStatus: 'PAID',
          shippingStatus: 'DELIVERED',
          date: daysAgo(10),
          note: 'ارسال با پیک تهران',
        },
        {
          shopId: proShop.id,
          orderCode: 'ORD-1002',
          customerId: customers[1].id,
          productId: products[2].id,
          qty: 2,
          unitPrice: products[2].sellPrice,
          unitCost: products[2].buyPrice,
          channel: 'وب‌سایت',
          paymentStatus: 'PAID',
          shippingStatus: 'SHIPPED',
          date: daysAgo(5),
          note: 'پست پیشتاز',
        },
        {
          shopId: proShop.id,
          orderCode: 'ORD-1003',
          customerId: customers[2].id,
          productId: products[4].id,
          qty: 2,
          unitPrice: products[4].sellPrice,
          unitCost: products[4].buyPrice,
          channel: 'واتساپ',
          paymentStatus: 'PAID',
          shippingStatus: 'PACKING',
          date: daysAgo(2),
          note: 'کارت تبریک اضافه شود',
        },
        {
          shopId: proShop.id,
          orderCode: 'ORD-1004',
          customerId: customers[0].id,
          productId: products[1].id,
          qty: 1,
          unitPrice: products[1].sellPrice,
          unitCost: products[1].buyPrice,
          channel: 'اینستاگرام',
          paymentStatus: 'REFUNDED',
          shippingStatus: 'CANCELLED',
          date: daysAgo(7),
          note: 'لغو توسط مشتری پیش از ارسال',
        },
      ],
    });

    // ۲ خرید از تأمین‌کننده
    await prisma.purchase.createMany({
      data: [
        {
          shopId: proShop.id,
          purchaseCode: 'PUR-5001',
          supplier: 'کارگاه شمع‌سازی بهار',
          productId: products[0].id,
          qty: 20,
          unitCost: 95000,
          date: daysAgo(15),
          status: 'RECEIVED',
        },
        {
          shopId: proShop.id,
          purchaseCode: 'PUR-5002',
          supplier: 'پخش دیجیتال پارس',
          productId: products[2].id,
          qty: 10,
          unitCost: 340000,
          date: daysAgo(12),
          status: 'RECEIVED',
        },
      ],
    });

    // ۲ هزینه جانبی
    await prisma.expense.createMany({
      data: [
        {
          shopId: proShop.id,
          title: 'خرید کارتن پستی و نایلون حباب‌دار',
          category: 'بسته‌بندی',
          amount: 450000,
          date: daysAgo(8),
          note: 'بسته ۵۰ عددی',
        },
        {
          shopId: proShop.id,
          title: 'تبلیغ استوری اینفلوئنسر دکوراسیون',
          category: 'تبلیغات',
          amount: 850000,
          date: daysAgo(4),
          note: 'کمپین فروش آخر ماه',
        },
      ],
    });

    console.log('داده‌های فروشگاه PRO با موفقیت ثبت شد:', proShop.email);
  }

  // 3. فروشگاه نمونه FREE با ۵ محصول ثبت‌شده (برای تست فوری قفل پلن رایگان)
  const freePasswordHash = await bcrypt.hash('free123456', 10);
  const freeShop = await prisma.shop.upsert({
    where: { email: 'free@shop.ir' },
    update: {},
    create: {
      name: 'فروشگاه قهوه و اکسسوری دم‌آوری',
      ownerName: 'علی نادری',
      email: 'free@shop.ir',
      passwordHash: freePasswordHash,
      role: 'USER',
      plan: 'FREE',
      planExpiresAt: null,
      instagram: '@free.coffee.shop',
      whatsapp: '09129998877',
      defaultLeadDays: 20,
      defaultPackagingCost: 18000,
    },
  });

  const existingFreeProducts = await prisma.product.count({ where: { shopId: freeShop.id } });
  if (existingFreeProducts === 0) {
    const catCoffee = await prisma.category.create({
      data: { shopId: freeShop.id, name: 'دانه قهوه و دم‌آوری' },
    });

    await prisma.product.createMany({
      data: [
        {
          shopId: freeShop.id,
          categoryId: catCoffee.id,
          code: 'COF-01',
          name: 'دانه قهوه عربیکا اتیوپی ۲۵۰ گرمی',
          buyPrice: 220000,
          sellPrice: 360000,
          stock: 14,
          minStock: 5,
          baseSales30d: 10,
          attributes: JSON.stringify([
            { key: 'رست', value: 'مدیوم' },
            { key: 'وزن', value: '250 گرم' },
          ]),
        },
        {
          shopId: freeShop.id,
          categoryId: catCoffee.id,
          code: 'COF-02',
          name: 'موکاپات آلومینیومی ۳ کاپ',
          buyPrice: 310000,
          sellPrice: 540000,
          stock: 6,
          minStock: 3,
          baseSales30d: 5,
          attributes: JSON.stringify([
            { key: 'ظرفیت', value: '3 کاپ' },
            { key: 'رنگ', value: 'نقره‌ای' },
          ]),
        },
        {
          shopId: freeShop.id,
          categoryId: catCoffee.id,
          code: 'COF-03',
          name: 'فیلتر کاغذی V60 سایز ۰۲ (۱۰۰ عددی)',
          buyPrice: 130000,
          sellPrice: 230000,
          stock: 25,
          minStock: 8,
          baseSales30d: 16,
          attributes: JSON.stringify([
            { key: 'سایز', value: '02' },
            { key: 'تعداد', value: '100 برگ' },
          ]),
        },
        {
          shopId: freeShop.id,
          categoryId: catCoffee.id,
          code: 'COF-04',
          name: 'فرنچ پرس شیشه‌ای ۶۰۰ میلی‌لیتر',
          buyPrice: 260000,
          sellPrice: 450000,
          stock: 9,
          minStock: 4,
          baseSales30d: 7,
          attributes: JSON.stringify([
            { key: 'حجم', value: '600ml' },
            { key: 'جنس بدنه', value: 'پیرکس' },
          ]),
        },
        {
          shopId: freeShop.id,
          categoryId: catCoffee.id,
          code: 'COF-05',
          name: 'ترازوی دیجیتال تایمردار باریستا',
          buyPrice: 480000,
          sellPrice: 820000,
          stock: 3,
          minStock: 4,
          baseSales30d: 6,
          attributes: JSON.stringify([
            { key: 'دقت', value: '0.1 گرم' },
            { key: 'شارژ', value: 'USB-C' },
          ]),
        },
      ],
    });

    // یک درخواست پرداخت در انتظار تأیید جهت تست پنل سوپرادمین
    await prisma.subscriptionPayment.create({
      data: {
        shopId: freeShop.id,
        amount: 290000,
        planName: 'PRO_MONTHLY',
        trackingCode: '6037-884129',
        status: 'PENDING',
        note: 'واریز کارت‌به‌کارت از کارت بانک ملی (۴ رقم آخر 4521)',
      },
    });

    console.log('داده‌های فروشگاه FREE با ۵ محصول آماده شد:', freeShop.email);
  }

  console.log('تزریق داده‌های اولیه با موفقیت به پایان رسید.');
}

main()
  .catch((error) => {
    console.error('خطا در اجرای seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });