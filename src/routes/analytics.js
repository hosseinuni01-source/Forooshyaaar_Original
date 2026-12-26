const express = require('express');
const prisma = require('../prisma');
const { authenticate } = require('../middleware/auth');
const { isOrderCancelled, formatProduct } = require('../utils/helpers');

const router = express.Router();

router.use(authenticate);

// GET /api/analytics
router.get('/', async (req, res, next) => {
  try {
    const shopId = req.user.shopId;
    const shop = req.user.shop;
    const { from, to } = req.query;

    const dateFilter = {};
    if (from) {
      const fromDate = new Date(String(from));
      if (!Number.isNaN(fromDate.getTime())) dateFilter.gte = fromDate;
    }
    if (to) {
      const toDate = new Date(String(to));
      if (!Number.isNaN(toDate.getTime())) dateFilter.lte = toDate;
    }

    const hasDateFilter = Object.keys(dateFilter).length > 0;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [orders, expenses, products, totalCustomers, recentOrders30d] = await Promise.all([
      prisma.order.findMany({
        where: {
          shopId,
          ...(hasDateFilter ? { date: dateFilter } : {}),
        },
        include: {
          product: { select: { id: true, code: true, name: true } },
        },
      }),
      prisma.expense.findMany({
        where: {
          shopId,
          ...(hasDateFilter ? { date: dateFilter } : {}),
        },
      }),
      prisma.product.findMany({
        where: { shopId },
        include: {
          category: { select: { id: true, name: true } },
        },
      }),
      prisma.customer.count({ where: { shopId } }),
      prisma.order.findMany({
        where: {
          shopId,
          date: { gte: thirtyDaysAgo },
        },
      }),
    ]);

    // تفکیک سفارش‌های فعال و لغوشده
    const activeOrders = orders.filter((o) => !isOrderCancelled(o.shippingStatus, o.paymentStatus));
    const cancelledOrdersCount = orders.length - activeOrders.length;

    let totalRevenue = 0;
    let totalCOGS = 0;
    let totalUnitsSold = 0;
    const channelStats = {};
    const productSalesMap = {};

    for (const order of activeOrders) {
      const revenue = order.qty * order.unitPrice;
      const cost = order.qty * order.unitCost;

      totalRevenue += revenue;
      totalCOGS += cost;
      totalUnitsSold += order.qty;

      // آمار فروش بر اساس کانال
      if (!channelStats[order.channel]) {
        channelStats[order.channel] = { channel: order.channel, ordersCount: 0, revenue: 0 };
      }
      channelStats[order.channel].ordersCount += 1;
      channelStats[order.channel].revenue += revenue;

      // آمار فروش هر محصول
      if (!productSalesMap[order.productId]) {
        productSalesMap[order.productId] = {
          productId: order.productId,
          code: order.product.code,
          name: order.product.name,
          qtySold: 0,
          revenue: 0,
          profit: 0,
        };
      }
      productSalesMap[order.productId].qtySold += order.qty;
      productSalesMap[order.productId].revenue += revenue;
      productSalesMap[order.productId].profit += revenue - cost;
    }

    // هزینه‌های جانبی
    let totalExpenses = 0;
    const expensesByCategory = {};
    for (const exp of expenses) {
      totalExpenses += exp.amount;
      expensesByCategory[exp.category] = (expensesByCategory[exp.category] || 0) + exp.amount;
    }

    const grossProfit = totalRevenue - totalCOGS;
    const netProfit = totalRevenue - totalCOGS - totalExpenses;
    const profitMarginPercent =
      totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;

    // محاسبه فروش ۳۰ روزه هر محصول برای پیشنهاد خرید مجدد
    const activeSales30dByProduct = {};
    for (const order of recentOrders30d) {
      if (isOrderCancelled(order.shippingStatus, order.paymentStatus)) continue;
      activeSales30dByProduct[order.productId] =
        (activeSales30dByProduct[order.productId] || 0) + order.qty;
    }

    const leadDays = shop.defaultLeadDays || 30;
    let totalInventoryValue = 0;
    const reorderSuggestions = [];

    for (const rawProduct of products) {
      const product = formatProduct(rawProduct);
      totalInventoryValue += product.stock * product.buyPrice;

      const activeSales30d = activeSales30dByProduct[product.id] || 0;
      const estimatedSales30d = product.baseSales30d + activeSales30d;
      const dailySalesRate = estimatedSales30d / 30;
      const daysOfStockLeft =
        dailySalesRate > 0 ? Math.floor(product.stock / dailySalesRate) : null;

      const isLowStock = product.stock <= product.minStock;
      const willRunOutBeforeLeadTime =
        daysOfStockLeft !== null && daysOfStockLeft < leadDays;

      if (isLowStock || willRunOutBeforeLeadTime) {
        const targetStock = Math.ceil(dailySalesRate * leadDays) + product.minStock;
        const suggestedOrderQty = Math.max(targetStock - product.stock, product.minStock - product.stock, 1);

        reorderSuggestions.push({
          productId: product.id,
          code: product.code,
          name: product.name,
          category: product.category ? product.category.name : null,
          currentStock: product.stock,
          minStock: product.minStock,
          baseSales30d: product.baseSales30d,
          activeSales30d,
          totalSales30d: estimatedSales30d,
          dailySalesRate: Number(dailySalesRate.toFixed(2)),
          daysOfStockLeft,
          suggestedOrderQty,
          estimatedRestockCost: suggestedOrderQty * product.buyPrice,
          reason: isLowStock
            ? 'موجودی کمتر یا مساوی حداقل مجاز است'
            : `موجودی کمتر از زمان تأمین (${leadDays} روز) دوام می‌آورد`,
        });
      }
    }

    // مرتب‌سازی پیشنهادهای خرید مجدد بر اساس فوریت (کمترین روز باقی‌مانده و بیشترین فروش)
    reorderSuggestions.sort((a, b) => {
      const daysA = a.daysOfStockLeft === null ? 9999 : a.daysOfStockLeft;
      const daysB = b.daysOfStockLeft === null ? 9999 : b.daysOfStockLeft;
      if (daysA !== daysB) return daysA - daysB;
      return b.totalSales30d - a.totalSales30d;
    });

    const topProducts = Object.values(productSalesMap)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return res.json({
      financial: {
        totalRevenue,
        totalCOGS,
        grossProfit,
        totalExpenses,
        netProfit,
        profitMarginPercent,
      },
      summary: {
        totalOrders: orders.length,
        activeOrdersCount: activeOrders.length,
        cancelledOrdersCount,
        totalUnitsSold,
        totalProducts: products.length,
        totalCustomers,
        totalInventoryValue,
      },
      salesByChannel: Object.values(channelStats),
      expensesByCategory: Object.entries(expensesByCategory).map(([category, amount]) => ({
        category,
        amount,
      })),
      topProducts,
      reorderSuggestions,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;