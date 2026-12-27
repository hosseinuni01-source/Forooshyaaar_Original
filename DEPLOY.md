# دیپلوی مدیرفروش روی VPS

این پروژه Node.js + Express + Prisma + SQLite است؛ هاست اشتراکی معمولی (cPanel) مناسبش نیست.
یک VPS کوچک لینوکسی (۱ تا ۲ گیگ رم) کافی است.

## مراحل روی سرور (Ubuntu)

```bash
# Node.js 22 نصب باشد، بعد:
unzip modirforoosh-deploy.zip -d modirforoosh
cd modirforoosh
cp .env.example .env
# داخل .env حتماً JWT_SECRET را با یک مقدار تصادفی طولانی عوض کنید
# DATABASE_URL="file:./dev.db"  و PORT=4000
npm ci --omit=dev
npx prisma db push
npm start
```

تست: `curl http://localhost:4000/api/health`

برای اجرای دائمی از PM2 یا systemd استفاده کنید و Nginx را جلوی پورت 4000 بگذارید.
در Cloudflare یک رکورد A برای دامنه به IP سرور بسازید (Proxied).

نکته امنیتی: قبل از انتشار عمومی، رمزهای پیش‌فرض seed و JWT_SECRET نمونه را عوض کنید.