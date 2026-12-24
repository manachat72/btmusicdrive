# คู่มือ Backend API, Database & Payment

> ย้อนกลับไปสารบัญหลัก: [`PROJECT_MAP.md`](../../PROJECT_MAP.md)

## 1. Tech Stack & โครงสร้าง `server/`
- **Stack**: Node.js + TypeScript · Express v5 · Prisma v6 + Neon PostgreSQL · JWT + bcrypt + `google-auth-library` · Stripe v22 (PaymentIntent) · Nodemailer (Gmail SMTP) · Multer · Helmet + `express-rate-limit` (500 req/15min, body limit `1mb` — ห้ามเพิ่ม) · Meta CAPI + TikTok Events + GA4
- **โครงสร้างไฟล์**:
  - `server/src/index.ts` — Express entry, CORS, Helmet, rate limiter, raw-body webhooks, route registration, clean URL local fallback
  - `server/src/routes/` (18 ไฟล์) — `auth`, `cart`, `order`, `payment`, `promo`, `product`, `category`, `user`, `menu`, `images`, `contact`, `analytics`, `search-console`, `feed`, `line`, `tiktok`, `tiktok-shop`, `songs`
  - `server/src/middleware/` — `auth.ts` (JWT + `x-admin-password`), `rateLimiter.ts`
  - `server/src/lib/` — `prisma`, `categoryName`, `categoryOg`, `socialOg`, `productSlug`, `productContext`, `shopSettings`, `songPacks`, `supportAI`, `supportKnowledge`, `meta-capi`, `tiktok-events`
  - `server/src/services/emailService.ts` — Nodemailer ส่งอีเมลยืนยันคำสั่งซื้อ
- ห้ามสร้างไฟล์ route ซ้ำใน path ผิด (เช่น `server/server/src/...`) และทุก route ใหม่ต้องลงทะเบียนใน `server/src/index.ts`

## 2. API Endpoints & Conventions
```
Auth          POST /api/auth/register|login|google · GET /api/auth/me [JWT]
Products      GET /api/products (?page&limit&category&search) · GET /:id · GET /slug/:slug
              POST/PATCH/DELETE [ADMIN]
Categories    GET /api/categories (list, /:id) · POST/PATCH/DELETE [ADMIN]
Cart          [JWT] GET / · POST /sync {items} · POST /items · PUT|DELETE /items/:productId · DELETE /
Orders        GET / [ADMIN ?page&limit&phone&status] · GET /my [JWT] · GET /stats [ADMIN]
              GET /:id [JWT/ADMIN] · PATCH /:id/status [ADMIN] · PATCH /:id/tracking [ADMIN]
Payment       [JWT] POST /create-payment-intent · /confirm-order · /cod-order
              POST /webhook ← Stripe (raw body)
Promo         POST /validate [JWT] · GET /:code public · GET/POST/PATCH/DELETE [ADMIN]
Users         /api/users/* (profile update, admin user list)
Integrations  /api/line/* (raw body ที่ /api/line/webhook) · /api/tiktok/* · /api/tiktok-shop/*
              /api/search-console/* · /api/feed/* · /api/songs/*
Other         GET /api/menus · GET /api/health · POST /api/health/email [x-admin-password]
              GET /api/config/stripe (public) · POST /api/images/upload [x-admin-password]
              POST /api/contact (public) · POST /api/analytics/event [JWT optional]
```

- **Auth Header**: ลูกค้าใช้ `Authorization: Bearer <token>` · แอดมินใช้ `x-admin-password: <ADMIN_PASSWORD>`
- **Response Format**: Error `{ "error": "..." }` เสมอ · List `{ data, total, page, limit }` · Single `{ message, ... }`
- **Status Codes**: `200/201` ok · `400` validation · `401` no auth · `403` not admin · `404` not found · `409` duplicate · `500` error
- **Security**: ทุก route ที่รับ input ต้อง validate type + sanitize · ใช้ Prisma parameterized เท่านั้น ห้ามต่อ string SQL เอง
- **Raw Body Webhooks**: `/api/payment/webhook` (Stripe) และ `/api/line/webhook` (LINE HMAC `x-line-signature`) ต้องลงทะเบียน `express.raw({ type: 'application/json' })` **ก่อน** `express.json()` เสมอ

## 3. Prisma Models & Migrations
ทุก model ใช้ `uuid()` เป็น `@id` (ยกเว้น `ShopSetting` ใช้ `key`):
```
User        — id, email, passwordHash, googleId, facebookId, name, phone, birthday, gender, role(ADMIN|CUSTOMER)
Product     — id, name, description, price, originalPrice, stock, imageUrl, images[],
              brand, sku, slug(unique), tags[], tracklist[], specs(JSON), isActive, categoryId
Category    — id, name(unique), slug(unique), products[]
Cart        — id, userId(unique), items[] · CartItem — cartId+productId unique, quantity
Order       — id, userId, totalAmount, status(PENDING|PROCESSING|PAID|SHIPPED|DELIVERED|CANCELLED),
              paymentIntentId(unique), stripeSessionId(unique), trackingNumber, carrier,
              shippingAddress, shippingPhone, extraSongs, promoCode, discountAmount [indexes: userId, status]
OrderItem   — orderId, productId, quantity, priceAtTime
MenuItem    — label, url, icon, sortOrder, isActive, parentId
PromoCode   — code(unique), type(PERCENT|FIXED), value, description, minOrder, maxUses, usedCount, expiresAt, isActive
ShopSetting — key(@id), value(JSON string), updatedAt (ดู server/src/lib/shopSettings.ts)
```
- **ลำดับ Migrations**: `init` → `add_user_profile_fields` → `add_order_indexes` → `add_product_is_active` → `add_slug_fields` → `add_shop_settings` → `add_order_shipping_phone` → `add_order_extra_songs`
- **กฎเหล็ก Schema**: แก้ `server/prisma/schema.prisma` ต้องสร้าง migration ด้วยเสมอ และแจ้งให้ user รัน `npx prisma migrate dev`

## 4. Payment Flow (Stripe & COD)
1. `POST /api/payment/create-payment-intent` → คืน `{ clientSecret, invoiceNo }`
2. หน้าเว็บ mount `PaymentElement` → `stripe.confirmPayment({ redirect: 'if_required' })`
3. `POST /api/payment/confirm-order` → ตรวจ `succeeded` → สร้าง `Order`, ล้างตะกร้า, ส่งอีเมล
4. **COD**: `POST /api/payment/cod-order` → สร้าง `Order` สถานะ `PROCESSING` (ไม่ผ่าน Stripe)
5. **Webhook**: `POST /api/payment/webhook` → อัปเดตสถานะเป็น `PAID` เมื่อ `payment_intent.succeeded` (URL จริง: `https://btmusicdrive.vercel.app/api/payment/webhook`)

## 5. Environment Variables & Local Dev
```bash
# Required (server ไม่ start ถ้าขาด)
DATABASE_URL="postgresql://..."   # Neon PostgreSQL
JWT_SECRET="..."                  # min 32 chars
ADMIN_PASSWORD="..."              # ไม่มี fallback
# Stripe (live keys — ห้ามเปลี่ยน)
STRIPE_SECRET_KEY="sk_live_..." / STRIPE_WEBHOOK_SECRET="whsec_..." / STRIPE_PUBLIC_KEY="pk_live_..."
# Google & Analytics
GOOGLE_CLIENT_ID="46644504211-02mjffk321u1h5hbh1r5e5j5in30od93.apps.googleusercontent.com"
GA4_PROPERTY_ID="533617757"       # GOOGLE_CLIENT_SECRET ไม่ต้องใช้ (ID-token flow)
# Email: SMTP_HOST=smtp.gmail.com SMTP_PORT=587 SMTP_USER / SMTP_PASS (Gmail App Password)
# URLs: FRONTEND_URL, CLIENT_URL, ALLOWED_ORIGINS="https://btmusicdrive.com,https://btmusicdrive.vercel.app"
# Other: NODE_ENV, PORT=5000 (local เท่านั้น), Meta CAPI / TikTok Pixel & Access Token
```
- ค่าจริงอยู่ `server/.env.local` (เครื่อง local) และบน **Vercel Dashboard** (`server/.env` ใน repo ว่างไว้โดยตั้งใจ ห้ามใส่ค่าจริง)
- **รัน Local Backend**: `cd server && npm install && npx prisma generate && npx prisma migrate dev && npm run dev` (`:5000`)
