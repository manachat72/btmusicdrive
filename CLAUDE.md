# CLAUDE.md — BT Music Drive

> คู่มือสำหรับ Claude Code อ่านไฟล์นี้ก่อนเริ่มงานทุกครั้ง
> อัปเดตล่าสุด: 2026-07-25

## 0. วิธีทำงานและการตอบ

- อ่านเฉพาะไฟล์ที่จำเป็น — ถ้าต้องการ context เพิ่ม ให้ถามชื่อไฟล์ก่อน
- ห้ามสรุปยาว ห้ามทักทายหรือพูดนอกเรื่อง — ตอบเฉพาะสิ่งที่เกี่ยวกับ task
- แสดงเฉพาะ code diff หรือจุดที่แก้ (ห้ามพิมพ์โค้ดเต็มที่ไม่ได้แก้)
- จบงานสรุปสั้น ๆ ประโยคเดียวว่าแก้อะไรไป
- ถ้ามีการเปลี่ยนแปลงสำคัญที่ทำให้ทำงานง่ายขึ้น/เร็วขึ้น ให้บันทึกลง CLAUDE.md — ถ้าไม่สำคัญไม่ต้องลง

---

## 1. Project Overview

**btmusicdrive** — ร้านขายแฟลชไดร์ฟเพลง MP3 (e-commerce full-stack)
Frontend: vanilla HTML/JS/Tailwind · Backend: Express + TypeScript · Deploy: Vercel

```
btmusicdrive/
├── *.html                  # หน้าร้าน 24 หน้า (vanilla HTML) + blog/*.html
├── script.js               # Main frontend: auth, cart sync, product render, navbar, toast, wishlist
├── checkout.js             # Stripe init, payment toggle, promo, place order
├── components.js           # Shared: navbar, cart sidebar, auth modal, footer, chat widget, bottom nav
├── style.css               # Custom CSS variables + Tailwind supplements (BEM-lite)
├── tailwind.input.css      # Tailwind source → tailwind.min.css → app.min.css
├── *.min.js / app.min.css  # ไฟล์ที่ production ใช้จริง (generate จาก source)
├── products.json           # Static product data ~55 รายการ ณ 2026-11 (fallback + CDN cache · sync จาก DB)
├── categories.json         # Static category data 10 หมวด (รวม อุปกรณ์เสริม)
├── images/                 # AVIF/WebP images served statically
├── scripts/                # Build/utility scripts (Node.js)
├── server/src/
│   ├── index.ts            # Express entry, middleware, route registration
│   ├── routes/             # 17 route files (รวม line.ts — LINE chatbot webhook, tiktok-shop.ts, search-console.ts)
│   ├── middleware/         # auth.ts (JWT + admin password), rateLimiter.ts (500 req/15min)
│   ├── lib/                # prisma.ts, categoryName, productSlug, meta-capi, tiktok-events, socialOg
│   └── services/           # emailService.ts (Nodemailer order confirmation)
├── server/prisma/schema.prisma
├── server/.env             # DO NOT COMMIT
└── vercel.json             # Routing /api/* → backend, cache headers, region sin1
```

**Frontend pages:** `index` (home), `shop`, `product`, `category`, `cart`, `checkout`,
`orders`, `profile`, `address`, `wishlist`, `track-order`, `shipping`, `admin`
(password-gated, >2000 บรรทัด), `404`, `blog` + หน้า static: `about`, `contact`, `faq`,
`terms`, `privacy`, `refund`, `returns`, `exchange`, `warranty`

## 2. Tech Stack

- **Frontend**: Vanilla HTML5 + ES6 (no framework/bundler by design) · Tailwind CSS v3 · Phosphor Icons (`ph ph-*`) · Google Fonts Kanit/Inter · Stripe.js v3 Payment Element · Google Identity Services
- **Backend**: Node.js TS · Express v5 · Prisma v6 + Neon PostgreSQL · JWT + bcrypt + google-auth-library · Stripe v22 (PaymentIntent) · Nodemailer (Gmail SMTP) · Multer · Helmet + rate-limit · Meta CAPI + TikTok Events + GA4
- **Deploy**: Vercel serverless, region sin1 · Shipping: Flash Express (manual tracking via admin)

**Brand colors (Tailwind config — ห้ามเปลี่ยน):**
```js
primary: '#8B7355'   // Bronze — icon, badge, accent
secondary: '#0F172A' // Dark slate — navbar/footer bg
```
ปุ่ม CTA หลัก (เช่น "สั่งซื้อเลย") ใช้ gradient ทองสว่าง `from-amber-400 via-yellow-400 to-amber-500` — **ไม่ใช้ primary**

## 3. Build Workflow (สำคัญที่สุด — production ใช้ไฟล์ .min เท่านั้น)

แก้ไฟล์ frontend ใด ๆ (`*.html`, `style.css`, `tailwind.input.css`, `script.js`,
`components.js`, `checkout.js`, `products.json`, `categories.json`, `blog/*.html`,
หรือ `scripts/` ที่เกี่ยวกับหน้าเว็บ) ต้องปิดงานด้วยลำดับนี้เสมอ:

1. ถ้าแก้ JS (script.js / components.js / checkout.js) → minify ก่อน (ไม่มี build script สำหรับ JS):
   ```bash
   npx terser <file>.js -c -m -o <file>.min.js
   ```
2. รัน `npm run build` — ทำครบ: build:css, combine:css (→ app.min.css), inline:products,
   inline:categories, inline:product-jsonld, build:sitemap, hash:assets (bump `?v=` cache-busting)
3. commit + push (ดู §9 เรื่อง git) — หรือใช้ skill `/check-commit-push` ปิดงานให้ครบวงจร

ห้ามสลับหน้า production ไปโหลดไฟล์ source ตรง ๆ แทน `.min.js` โดยไม่แจ้ง user ก่อน

**Build scripts อื่นใน `scripts/`**: `optimize-images.js` (แปลง/บีบอัดรูป),
`sync-products-json.js` (DB → products.json), `push-images-to-db.js`

## 4. Conventions

```js
// API base (frontend)
const API_BASE = (location.hostname === '127.0.0.1' || location.hostname === 'localhost')
  ? 'http://localhost:5000/api' : '/api';
```

- **Auth**: JWT ใน localStorage key `token`, user JSON ใน key `user` → header `Authorization: Bearer <token>` · admin ใช้ header `x-admin-password`
- **localStorage keys ห้ามเปลี่ยนชื่อ**: `token`, `user`, cart keys ใน script.js, `btChatPos` (ตำแหน่ง chat widget), `btmusicdrive_cookie_consent`
- **Error response**: `{ "error": "..." }` เสมอ · list: `{ data, total, page, limit }` · single: `{ message, ... }`
- **Status codes**: 200/201 ok · 400 validation · 401 no auth · 403 not admin · 404 · 409 duplicate · 500
- **Naming**: frontend camelCase + kebab-case HTML IDs · backend camelCase, Prisma models PascalCase · constants UPPER_SNAKE_CASE · CSS ใช้ Tailwind utilities, custom class ใน style.css เป็น BEM-lite
- **DB**: ทุก model ใช้ `uuid()` เป็น ID
- **SKU** (2026-09-19): `BT-<หมวด>-<ความจุ>-<เลขชุด NAS>` เช่น `BT-LT-08-045` — สร้างจาก `scripts/lib/sku.js`
  (`buildSku`) ที่เดียว ห้ามประกอบเอง · หมวด: PC เพื่อชีวิต · ST สตริง · TA ใต้ · IN สากล · LK ลูกกรุง ·
  LT ลูกทุ่ง · DZ แดนซ์ · DM ธรรมะ · RD วิทยุ · AC อุปกรณ์เสริม (ความจุ = `00` เสมอ) · ความจุ 2 หลัก
  (`04`=4GB, `16`=16GB, `M5`=512MB) · **เลขชุด = เลขโฟลเดอร์ NAS** (`Z:\music` = `Z:\photos\Product`
  = ไฟล์ปกที่ปริ้น `Z:\photos\epson-print\ภาพ_named` เลขชุดเดียวกัน) **ไม่ใช่ code ใน catalog.json/R2**
  ซึ่งเป็นเลขชุดเก่าคนละชุด · studio ลงสินค้าใหม่ได้ SKU นี้อัตโนมัติ (code ที่ studio ใช้ = เลขหน้าโฟลเดอร์ NAS อยู่แล้ว)
  · แก้ย้อนหลัง/ตรวจการจับคู่: `node scripts/backfill-skus.js` (dry-run · จับคู่สินค้า↔โฟลเดอร์ด้วย dHash ของรูป
  · `--set <sku|slug>=<เลข>` สั่งเลขเอง · `--fix-capacity` อัป specs ตาม NAS · `--apply` เขียน DB)

## 5. API Endpoints

```
Auth      POST /api/auth/register|login|google · GET /api/auth/me [JWT]
Products  GET /api/products (?page&limit&category&search) · GET /:id · GET /slug/:slug
          POST/PATCH/DELETE [ADMIN]
Categories GET (list, /:id) · POST/PATCH/DELETE [ADMIN]
Cart      [JWT] GET / · POST /sync {items} · POST /items · PUT|DELETE /items/:productId · DELETE /
Orders    GET / [ADMIN ?page&limit&phone&status] · GET /my [JWT] · GET /stats [ADMIN]
          GET /:id [JWT/ADMIN] · PATCH /:id/status [ADMIN] · PATCH /:id/tracking [ADMIN]
Payment   [JWT] POST /create-payment-intent · /confirm-order · /cod-order
          POST /webhook ← Stripe (raw body — ดู §7)
Promo     POST /validate [JWT] · GET /:code public · GET/POST/PATCH/DELETE [ADMIN]
Other     GET /api/menus · /api/health · /api/health/email · /api/config/stripe (public)
          POST /api/images/upload [x-admin-password] · POST /api/contact (public)
          POST /api/analytics/event [JWT optional] · /api/line/* (LINE chatbot webhook)
```

API route ใหม่ต้องลงทะเบียนใน `server/src/index.ts` เสมอ

## 6. Prisma Models (สรุป)

```
User       — id, email, passwordHash, googleId, name, phone, birthday, gender, role(ADMIN|CUSTOMER)
Product    — id, name, description, price, originalPrice, stock, imageUrl, images[],
             brand, sku, slug(unique), tags[], tracklist[], specs(JSON), isActive, categoryId
Category   — id, name(unique), slug(unique), products[]
Cart       — id, userId(unique), items[] · CartItem — cartId+productId unique, quantity
Order      — id, userId, totalAmount, status(PENDING|PROCESSING|PAID|SHIPPED|DELIVERED|CANCELLED),
             paymentIntentId(unique), stripeSessionId(unique), trackingNumber, carrier,
             shippingAddress(JSON), promoCode, discountAmount [indexes: userId, status]
OrderItem  — orderId, productId, quantity, priceAtTime
MenuItem   — label, url, icon, sortOrder, isActive, parentId
PromoCode  — code(unique), type(PERCENT|FIXED), value, minOrder, maxUses, usedCount, expiresAt, isActive
```

Migrations ตามลำดับ: `init` → `add_user_profile_fields` → `add_order_indexes` → `add_product_is_active` → `add_slug_fields`

**แก้ schema.prisma ต้อง run `prisma migrate` ด้วยเสมอ** และบอก user ให้ run `npx prisma migrate dev` เอง

## 7. Payment Flow (Stripe)

```
1. POST /create-payment-intent → { clientSecret, invoiceNo }
2. stripe.elements({clientSecret}) → PaymentElement → confirmPayment({redirect:'if_required'})
3. POST /confirm-order → verify succeeded → create Order, clear cart, send email
4. COD: POST /cod-order → Order status=PROCESSING (ไม่ผ่าน Stripe)
5. Webhook /api/payment/webhook → set PAID on payment_intent.succeeded
   ⚠ ต้อง register ก่อน express.json() และใช้ express.raw({type:'application/json'})
```

## 8. Environment Variables

```bash
# Required (server ไม่ start ถ้าขาด)
DATABASE_URL="postgresql://..."   # Neon
JWT_SECRET="..."                  # min 32 chars
ADMIN_PASSWORD="..."              # ไม่มี fallback
# Stripe (live keys — ห้ามเปลี่ยน)
STRIPE_SECRET_KEY="sk_live_..." / STRIPE_WEBHOOK_SECRET="whsec_..."
# Google
GOOGLE_CLIENT_ID="46644504211-02mjffk321u1h5hbh1r5e5j5in30od93.apps.googleusercontent.com"
GA4_PROPERTY_ID="533617757"       # GOOGLE_CLIENT_SECRET ไม่จำเป็น (ID-token flow)
# Email: SMTP_HOST=smtp.gmail.com SMTP_PORT=587 SMTP_USER/SMTP_PASS (Gmail App Password)
# URLs: FRONTEND_URL, CLIENT_URL, ALLOWED_ORIGINS="https://btmusicdrive.com,https://btmusicdrive.vercel.app"
# Other: NODE_ENV, PORT=5000 (local เท่านั้น)
```

- env จริงอยู่ `server/.env` (local ใช้ `server/.env.local` สำหรับ DATABASE_URL)
- **ต้องตั้งใน Vercel Dashboard ด้วย** ไม่ใช่แค่ไฟล์ .env
- Meta CAPI / TikTok: โค้ดพร้อมแล้ว แต่ต้องตั้ง Pixel ID / Access Token ใน env

## 9. กฎ DO / DON'T

### Git
- **Push ได้เลยไม่ต้องถาม** — user อนุญาต auto commit + push ขึ้น main แล้ว (allowlist `Bash(git push:*)` ใน `.claude/settings.local.json`) แต่ต้อง**รายงานทุกครั้ง**ว่า commit/push อะไร
- ห้าม force push · ห้าม commit `.env` หรือไฟล์ credential จริง
- ใช้ skill `/check-commit-push` เมื่อ user ถาม "commit แล้วยัง / มีอะไรค้างไหม / ปิดงาน"

### ❌ ห้ามโดยเด็ดขาด
- ห้าม overwrite/ลบ `products.json`, `categories.json` — fallback data สำคัญ
- ห้ามเปลี่ยน Tailwind brand colors (§2) และ Stripe live keys
- ห้ามเพิ่ม frontend framework (React, Vue ฯลฯ) — vanilla JS โดยเจตนา
- ห้ามสร้าง duplicate route files ใน path ผิด (เช่น `server/server/src/...`)
- ห้ามใส่ hardcoded secret/password/key ใน source หรือในไฟล์ `.claude/settings*.json` (ไฟล์พวกนี้อยู่ใน git) — ใช้ env vars เสมอ · **repo นี้ public บน GitHub** ทุกอย่างที่ commit ใครก็อ่านได้

### 🔐 Cloudflare Tunnel (`cloudflared`)
- ผูกโดเมนให้ tunnel ด้วย **ซับโดเมนใหม่เท่านั้น** (เช่น `studio.btmusicdrive.com`) — ห้ามแตะ `btmusicdrive.com` / `www` (Vercel) / `img` (รูป R2) · ห้ามใช้ `--overwrite-dns` / `-f` · ห้ามแตะโซน `fangdhamma.com`
- `~/.cloudflared/cert.pem` + `<TUNNEL-UUID>.json` = กุญแจคุมโดเมน — ห้ามก๊อปเข้า repo / commit / แปะในแชต (`.gitignore` กันไว้แล้ว)
- เปิดเซิร์ฟเวอร์ในเครื่องผ่าน tunnel ได้เฉพาะตัวที่ตรวจสิทธิ์เอง เช่น `scripts/ollama-gateway.js` (Bearer `OLLAMA_GATEWAY_KEY`, ฟัง `127.0.0.1`) ห้ามถอดการตรวจ key · **ห้ามเปิด Product Studio (:4777) แบบโล่ง** — Studio ไม่ตรวจสิทธิ์คนที่เข้ามา ต้องครอบ Cloudflare Access ก่อน
- กฎชุดนี้อยู่ใน `AGENTS.md` §0 ด้วย (ให้ agent ค่ายอื่นอ่าน) — แก้ที่หนึ่งต้องแก้อีกที่

### ✅ ต้องทำเสมอ
- อ่านไฟล์ก่อนแก้ทุกครั้ง (Read tool ไม่ใช่ cat)
- ใช้ Tailwind classes ที่มีอยู่ อย่าเขียน inline style ถ้าไม่จำเป็น · icon ใช้ Phosphor เท่านั้น
- ปิดงาน frontend ตาม Build Workflow §3
- ทุก API route ที่รับ input ต้อง validate type + sanitize · Prisma parameterized เท่านั้น ห้าม string interpolation ใน SQL
- body limit `1mb` และ rate limit 500 req/15min — อย่าเพิ่ม

### 🔍 SEO + Performance (แจ้ง user ก่อนถ้าเสี่ยง)
- ห้ามเพิ่ม third-party script/font/widget/tracker/animation library ที่ทำให้ช้าลง โดยไม่แจ้งก่อน
- ห้ามลบ/ทำเสีย structured data, meta tags, canonical, OG, favicon, sitemap, robots โดยไม่แจ้งก่อน
- ห้ามทำให้ LCP/CLS แย่ลง (ภาพใหญ่เกิน, layout shift, render-blocking script) โดยไม่แจ้งก่อน
- ภาพนอก above-the-fold ใช้ `loading="lazy"` · รักษา heading structure, internal links, alt text

### ⚠️ ระวังเป็นพิเศษ
- `components.js` โหลดทุกหน้า — แก้แล้วกระทบทั้งเว็บ
- `admin.html` ไฟล์เดียว >2000 บรรทัด — ใช้ Edit แบบ targeted เท่านั้น
- `checkout.js` ซับซ้อน — ระวังทำลาย address dropdown (TH_ADDRESS_DATA)
- localStorage key names ห้ามเปลี่ยน (ดู §4)

## 10. Local Dev + Deployment

```bash
# Backend:  cd server && npm install && npx prisma generate && npx prisma migrate dev && npm run dev  (:5000)
# Frontend: เปิด index.html ตรง ๆ หรือ Live Server — ปิดงานด้วย npm run build (§3)
```

- Vercel: static files ที่ root + serverless จาก `server/src/index.ts` · routing ใน `vercel.json`
- Cache: `.min.*` + `images/` immutable 1 ปี · `.html` no-cache · `products/categories.json` 1h + SWR 1d
- Stripe webhook URL: `https://btmusicdrive.vercel.app/api/payment/webhook`

## 11. Notes เฉพาะเรื่อง

- **Blog** (2026-07-14): `blog.html` + `blog/*.html` — clean URL `/blog/:slug` ผ่าน vercel.json; เพิ่มบทความ = วางไฟล์แล้ว `npm run build` (sitemap/tailwind/hash รวม blog อัตโนมัติ)
- **Social OG ฝั่ง server**: social bot UA ที่เข้า `/product/:slug` ถูก route ไป `server/src/lib/socialOg.ts` render OG จาก DB (FB/LINE ไม่รัน JS) — Googlebot ได้ static ปกติ
- **OG image กลาง**: `images/og-cover.jpg` (1200×630) — FB ไม่รองรับ webp/avif **ห้ามเปลี่ยนกลับ**
- **Chat widget** (2026-07-25): `#bt-chat-widget` ใน components.js ลากย้ายได้ (pointer events, threshold 8px แยกแตะ/ลาก) — ตำแหน่งเก็บ localStorage `btChatPos` `{r,b}` px จากขวา/ล่าง · ห้ามลบ `touch-action:none` บนปุ่ม ไม่งั้นลากบนมือถือไม่ได้
- **Mobile header** (2026-10-02): แถบบน = [โลโก้][ช่องค้นหา `#mobile-search-form`][ตะกร้า `#mtop-cart-btn`][แชท] · แถบล่าง = เมนู/ร้านค้า/บัญชี (ปุ่มเมนู `#bnav-menu-btn`) · ตำแหน่งคุมใน `style.css` (`@media max-width:767px`) · **หน้าสินค้า** (มี `#mobile-product-bar` ซึ่งซ่อนแถบล่าง) ใช้ `body:has(#mobile-product-bar)` คืนปุ่ม ☰ ไว้บน + ซ่อนตะกร้า/แชทบน — แก้ layout ต้องดูทั้ง 2 กรณี
- **Product Studio** (2026-08-18): `npm run mkt:studio` → http://localhost:4777 — ลงสินค้าใหม่ / แก้ไขสินค้าเดิม / QR ครบในที่เดียว
  - ไฟล์: `scripts/listing-studio.js` (server) + `scripts/lib/studio-page.js` (HTML/CSS) + `scripts/lib/studio-client.js` (client JS แยกไฟล์ — **ห้ามยัด client JS กลับเข้า template literal** จะต้อง escape `${}` ทุกจุด)
  - SEO engine `scripts/lib/seo.js` — สร้างชื่อ/รายละเอียด/meta/tags/slug + ดึงชื่อศิลปินจาก tracklist ทำ long-tail keyword + validate ความยาว/ซ้ำ · **155 ตัวแรกของ description = meta description จริง** (inline-product-jsonld ตัดตรงนั้น)
  - slug ไทย→โรมัน `scripts/lib/product-slug.js` — อ่านตารางจาก `server/src/lib/productSlug.ts` ตอน runtime **ห้ามก๊อปตารางมาไว้ 2 ที่**
  - **จัดการรูปในหน้าแก้ไข** (2026-09-03): ลากสลับลำดับ · × ลบ · ⭐ ตั้งรูปปก · ลากไฟล์มาวางเพื่ออัป แล้วกด "บันทึกรูป" ครั้งเดียว — `/api/add-images` รับ `keep[]` = index ต้นฉบับที่เก็บไว้ตามลำดับใหม่ (client อ่าน index จากเลขท้ายชื่อไฟล์ `<slug>-3.webp` ไม่ใช่ตำแหน่งในลิสต์ เพราะลำดับใน DB สลับได้โดยชื่อไฟล์ไม่เปลี่ยน)
    - **ลบรูปแล้วต้อง prune ทุกที่** ไม่งั้นรอบหน้า `fetchOriginals` ดึงของค้างกลับมา: R2 `originals/` + `products/<code>/` (`r2.deleteKeys`), รูปกลางในเครื่อง, และ `หลัก_NN` ส่วนเกินบน NAS
  - **เรียงรูป = natural sort ชื่อเต็ม** `webImg.byNaturalName` (Intl.Collator `'en'`, numeric) ตรงกับที่เห็นใน Explorer — **ห้ามกลับไปเรียงด้วยเลขท้ายชื่อไฟล์อย่างเดียว** โฟลเดอร์ที่ชื่อไฟล์ปนกัน (`หลัก_02.jpg` + `watermarked_img_1849171711.jpg`) จะได้ลำดับมั่วจนรูปปกผิดใบ · ใช้ตัวเดียวกันทั้ง `web-images` / `product-images` / `build-marketplace-images` / `backfill-originals`
  - **รูป 3 ชั้น** (`scripts/lib/product-images.js`): ต้นฉบับ → R2 `originals/<NN>-<slug>/` (ไฟล์ดิบ) + NAS ถ้าไดรฟ์ต่อ · รูปกลาง 1200×1200 → R2 `products/<NN>/` = **ลิงก์ที่ xlsx ทุกแพลตฟอร์มใช้ ห้ามเปลี่ยนขนาด/ชื่อไฟล์** · รูปเว็บ ≤800 webp+avif → `images/products/<slug>/`
  - **คลังรูปกลางชุดใหม่ `mid/<slug>/` บน R2** (2026-09-20): `products/<code>/` ชุดเก่าตรงกับรูปบนเว็บแค่ 14/54 (code ซ้ำ/เพี้ยนหลังเปลี่ยนเลขโฟลเดอร์ NAS) — ชุดใหม่ตั้งชื่อด้วย slug เลยชนกันไม่ได้ และไม่ทับของเดิม · สร้างด้วย `node scripts/rebuild-mid-images.js [--apply] [--slug <slug>]` (ลำดับรูป = ลำดับใน DB = ที่เห็นบนเว็บ · แต่ละใบหาต้นฉบับความละเอียดสูงในโฟลเดอร์ NAS ด้วย dHash ก่อน ไม่เจอค่อยใช้ไฟล์เว็บ) → ลิงก์เก็บใน `reports/mid-images.json` · เติมลงเทมเพลตแพลตฟอร์มด้วย `node scripts/fill-xlsx-images.js "<ไฟล์.xlsx>" --apply` (จับคู่ด้วย SKU, เขียนไฟล์ใหม่ลงท้าย `-images-fixed.xlsx`) · **Shopee รับแค่ jpg/png ≥500×500 ≤2MB ห้ามใส่ลิงก์ webp ของหน้าเว็บตรง ๆ**
  - ทำงานได้แม้ NAS ไม่ได้ต่อ (อัปโหลดรูปผ่านหน้าเว็บ → ต้นฉบับขึ้น R2 อย่างเดียว)
  - ⚠ **เลขโฟลเดอร์ NAS ≠ code marketplace แล้ว** (2026-09-12): โฟลเดอร์ใน `Z:\photos\Product` ถูกเปลี่ยนเลขใหม่หมด (เช่น 3 ช่า `21-`→`45-`) แต่ `catalog.json` + R2 `products/<code>/` (ลิงก์ xlsx) ยังเป็นเลขเดิม — **ห้ามเอาเลขโฟลเดอร์ใหม่ไปใช้เป็น code** จะทับรูป marketplace ของสินค้าตัวอื่น · อัปเดตเฉพาะรูปเว็บได้ (`buildWebImages` → `planProductWebImages` + `r2.putMany` → DB) · จับคู่สินค้า↔โฟลเดอร์ใช้ dHash ของรูปที่ไม่ซ้ำโฟลเดอร์อื่น + ชื่อโฟลเดอร์ (เดาจากเลข/SKU ไม่ได้)
    - ปุ่ม "🖼 ใช้ 9 รูปแรกขึ้นเว็บ" (`/api/replace-images-from-nas`, 2026-09-13): **ไม่เลือก code = ทำเฉพาะรูปเว็บ** ไม่แตะ marketplace · ถ้าเลือก code ที่ catalog ไม่มี slug จะเทียบชื่อโฟลเดอร์ (ตัดเลขนำหน้า) กับ `dirName` ผ่าน `assertCodeMatchesFolder` — ไม่ตรงจะบล็อกและบอก code ที่ถูก (เช่น คำภีร์ = โฟลเดอร์ 12 แต่ code 14)
  - `npm run mkt:originals -- --apply` = backfill ต้นฉบับเก่าจาก NAS ขึ้น R2 (รันตอน NAS ต่ออยู่)
  - studio **commit + push ให้อัตโนมัติ** — ลำดับสำคัญ: rename/สร้างรูป → build → push → ค่อยเขียน DB (DB ชี้มาก่อนไฟล์ขึ้น = รูป 404)
  - **QR รายชื่อเพลงอัตโนมัติ** (2026-08-31): ลงสินค้าใหม่ที่มี tracklist → studio สร้างหน้ารายชื่อเพลงบน R2 `docs/tracklist-<code>.html` + QR `qr/qr-tracklist-<code> <ชื่อสินค้า>.png` + ลงคลัง QR ให้เอง ไม่ต้องรันมือ · โค้ดกลาง `scripts/lib/tracklist-qr.js` ใช้ร่วมกับ `npm run mkt:qr-all` (ทำย้อนหลังครบทุกตัว / `--code NN` ทีละตัว) — URL ผูกกับ code เท่านั้น รันซ้ำได้ QR ที่พิมพ์ไปแล้วไม่เสีย
  - **รายชื่อเพลงจาก NAS** (2026-10-10): หน้าแก้ไขมีปุ่ม "🎵 ดึงรายชื่อเพลงจาก NAS" → `/api/nas-tracklist?sku=` อ่านไฟล์เพลงใน `Z:\music\<เลขชุดท้าย SKU>.*` (`scripts/lib/nas-music.js`) มาเตรียมทับ tracklist + จำนวนเพลง — ยังไม่เขียนจนกด "บันทึก" · เตือนถ้าความจุในชื่อโฟลเดอร์ ≠ ช่องความจุ
  - ⚠ `marketplace-images/` `templates/` `qr/` อยู่ใน .gitignore — ห้ามใส่ใน `git add` ของ studio จะล้ม

- **บอท LINE ใช้โมเดลในเครื่องร้าน** (2026-09-12): Vercel → `https://ai.btmusicdrive.com` (Cloudflare Tunnel `bt-ai`, config `~/.cloudflared/config.yml`) → `scripts/ollama-gateway.js` :11435 → Ollama :11434
  - สมอง `server/src/lib/supportAI.ts` — ลอง Ollama ก่อน (native `/api/chat`, num_ctx 16k, `think:'low'` เฉพาะ gpt-oss) · คอมปิด/ล่ม → fallback OpenAI (`OPENAI_KEY`) · เปลี่ยนโมเดล = แก้ env `OLLAMA_MODEL` ใน Vercel แล้ว redeploy
  - env Vercel: `OLLAMA_URL`, `OLLAMA_API_KEY` (= `OLLAMA_GATEWAY_KEY` ใน `server/.env.local`), `OLLAMA_MODEL`
  - รันซ่อนตอน login: Task Scheduler `BT AI Gateway` → `conhost --headless "\\DXP2800-98FA\song\btmusicdrive\start-ai-gateway.bat"` (UNC ไม่ใช่ `Z:` เพราะตอน login ไดรฟ์ Z ยังอาจไม่ต่อ · หน่วง 45 วิ + ลองใหม่ 5 ครั้ง · bat ใช้ `pushd` เพราะ `cd /d` เข้า UNC ไม่ได้) · log `%LOCALAPPDATA%\bt-ai\gateway.log` / `tunnel.log` · เช็ค `https://ai.btmusicdrive.com/health`
  - Cloudflare API endpoint create/token ค้างเป็นช่วงๆ แต่สร้างสำเร็จฝั่ง server — ถ้าต้องสร้าง tunnel ใหม่ ให้ใช้ secret ที่ถือเองแล้วเช็คด้วย `tunnel list`

- **คุมแคมเปญ TikTok** (2026-11-25): แท็บ "TikTok คุมแคมเปญ" ใน Studio (:4777) → iframe `/ads-live/` จาก `scripts/lib/tiktok-ads-live.js` (+ `.html`) — เปิด/ปิดแคมเปญ ปรับงบ **เขียนลง TikTok จริง** · รับเฉพาะ Host `127.0.0.1`/`localhost` + header `X-Dashboard: 1` + audit log · token จาก `server/.env.local` · **ห้ามเปิด Studio ผ่าน tunnel** · ไม่มีเซิร์ฟเวอร์ :4780 แยกแล้ว

- **สรุปการเงิน** (2026-11-25): แท็บ "สรุปการเงิน" ใน Studio → `/api/finance?period=` (`scripts/lib/finance-summary.js` + `studio-finance-client.js`) — ออเดอร์เว็บอ่าน DB ตรงด้วย Prisma ของ `server/` (API `/orders` ติด `orderSearchLimiter` 5 ครั้ง/15 นาที ใช้ไม่ได้) + ค่าโฆษณา/ยอด TikTok Shop จาก `tiktok-ads-live.overview()` · cache 5 นาที · อ่านอย่างเดียว
  - โหมด "จากไฟล์ export" (ค่าเริ่มต้น, `scripts/lib/finance-files.js`): วางไฟล์ใน `tiktok-daily-sales-export/` (Seller Center รายได้ `income_*.xlsx` — ชีต "รายงาน" = ยอดสรุปทั้งช่วง แยกวันไม่ได้) + `tiktok-daily-ads-spend/` (GMV Max รายวันต่อแคมเปญ) · ทั้ง 2 โฟลเดอร์ gitignore · เงินเข้าจริง = `ยอดการชำระเงินทั้งหมด` ซึ่งหักค่าโฆษณาส่วน "ชำระด้วย GMV" ไปแล้ว → หักเพิ่มแค่ค่าโฆษณาส่วนที่เกิน
  - **ค่าโฆษณารายวันไม่ต้อง export มือแล้ว**: `node scripts/tiktok-ads-daily-pull.js [--days 60]` ดึง GMV Max รายวันต่อแคมเปญจาก API → `tiktok-daily-ads-spend/api-gmvmax-daily.xlsx` (เขียนทับ · ใช้ xlsx ไม่ใช่ csv เพราะ XLSX อ่าน csv ภาษาไทยเพี้ยน) — ให้ AI/ตัวตั้งเวลารันคำสั่งนี้ทุกเช้า · ยอดขาย `income_*.xlsx` ยังต้อง export จาก Seller Center

- **รายงานโฆษณา TikTok** ย้ายไปโฟลเดอร์แยก `C:\Users\may\Workspace\00-Daily-Work\tiktok-ads\` (repo นี้อยู่ `Z:\btmusicdrive` แล้ว `../tiktok-ads` จึงหาไม่เจอ — Studio ต้องตั้ง env `TIKTOK_ADS_DIR` ชี้ไปที่นั่น · ไม่อยู่ใน git — รายงานมีค่าโฆษณา/ยอดขาย) ดู `tiktok-ads/CLAUDE.md` · repo นี้เหลือแค่หน้า callback `server/src/routes/tiktok.ts` · ผู้ใช้สั่ง "วิเคราะห์โฆษณา TikTok" = `cd ../tiktok-ads && npm run report` แล้วอ่าน `reports/SUMMARY.md`
  - แท็บ TikTok ใน Studio (`scripts/lib/tiktok-ads-live.js`): แคมเปญ **GMV Max** (เกือบทั้งหมดของร้านตั้งแต่ 2025) ไม่ออกมาใน `/campaign/get/` / `/report/integrated/get/` — ต้องใช้ `/gmv_max/campaign/get/` (filter `gmv_max_promotion_types` บังคับ) + `/gmv_max/report/get/` (ต้องมี `store_ids` จาก `/gmv_max/store/list/`, รายวันได้ครั้งละ ≤30 วัน) + งบจาก `/campaign/gmv_max/info/` · แถว GMV Max ในแดชบอร์ดดูได้อย่างเดียว (API เปิด/ปิด/แก้งบยังไม่ได้ทดสอบ)

- **SEO artist research** (2026-08-20): agent `seo-artist-research` (`.claude/agents/`) วิจัยคีย์เวิร์ดรายศิลปินแล้วเก็บลง `scripts/data/artists.json`
  - **agent คืนแค่วัตถุดิบ** (`type/genre/aliases/keywords/hook/notes`) — **ห้ามให้มันเขียนชื่อสินค้า/description/meta/slug เอง** เพราะ `buildSeo()` คุมความยาว meta 155 ตัว + slug + validate อยู่
  - `unknown:true` = ไม่รู้จัก → `getArtist()` คืน null → ตกกลับ rule-based เดิม (แต่ยังนับว่า "วิจัยแล้ว" จะได้ไม่ยิงซ้ำ)
  - cache key = ชื่อที่พิมพ์ผ่าน `normalizeKey()` (ตัดช่องว่าง + lowercase) ใน `scripts/lib/artists.js`
  - ผลกระทบต่อ `buildSeo()`: เติม tags long-tail (ต่อท้าย BASE_KW เพดานขยับ 12→14), ช่วยเดาแนวเพลงเมื่อ regex เดาไม่ออก, ใส่ hook ศิลปินใน description **หลัง** 155 ตัวแรก, คืน `artistsMissing[]` ให้ studio เตือน
  - คำสั่ง: `npm run seo:artists` (ดูชื่อที่ยังไม่วิจัย) · `seo:artists:prompt` (ได้ข้อความไปสั่ง agent) · `seo:artists:save <file.json>` · `seo:artists:stats` · `seo:artists:test` (smoke test ว่าไม่พังของเดิม)

## 12. Agent skills

- **Issue tracker**: GitHub Issues ของ `manachat72/btmusicdrive` ผ่าน `gh` CLI — ดู `docs/agents/issue-tracker.md`
- **Triage labels**: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` — ดู `docs/agents/triage-labels.md`
- **Domain docs**: single-context — `CONTEXT.md` + `docs/adr/` ที่ root (ยังไม่มี ให้ proceed silently) — ดู `docs/agents/domain.md`
- **check-commit-push**: `.claude/skills/check-commit-push/` — ปิดงาน git ครบวงจร (เช็ค build ค้าง → commit → push → รายงาน)
- **ระบบทำวิดีโออัตโนมัติ** (2026-11-11): **หัวหน้า = skill `/video-director`** รันในแชตหลัก รับแค่สินค้า (SKU/ชื่อ) → สร้าง `videos/flow/<SKU>/` → มอบงานลูกทีมทีละคนด้วย Agent tool → คลิป 9:16 จาก Google Flow (Veo) + แคปชัน
  - หัวหน้าต้องอยู่แชตหลัก เพราะ agent เรียก agent ต่อไม่ได้ · agent `video-director` (ทำเองทุกขั้น) เหลือไว้เป็นทางสำรอง
  - ทีม: `scripts/video/product-facts.js` (ข้อมูล) → agent `video-market-researcher` (ข้อมูลตลาด cache ต่อหมวด 14 วันที่ `videos/flow/_market/`) → agent `video-scriptwriter` (บท+พรอม) → agent `video-producer` (เจนใน Flow ผ่าน Chrome + ดาวน์โหลด video.mp4)
    (`docs/google-flow-video-flow.md`) → agent `video-qa` (`scripts/video/qa-check.py` + ดูเฟรม) → agent `video-caption-writer`
  - งานผลิตอยู่ `videos/flow/<SKU>/` (gitignore) · กด "อนุมัติ" เครดิตเองได้ทีละคลิป ≤10 เครดิต ห้าม "อนุมัติเสมอ"
  - หน้า Flow ใช้ได้แค่ `javascript_tool` (screenshot/find timeout) · QA ถอดเสียงด้วย `py -3.12` (faster-whisper)

---

## 14. TikTok Shop Seller Center & Camofox Automation (CRITICAL)

> [!IMPORTANT]
> **สถานะการยืนยันตัวตน (เข้าได้แล้ว):** เข้าสู่ระบบร้าน **btmusicdrive** บน TikTok Shop Seller Center (`https://seller-th.tiktok.com`) สำเร็จสมบูรณ์แล้ว เซสชันและคุกกี้ทั้งหมดถูกบันทึกไว้ใน Camofox Profile ไม่ต้องล็อกอินใหม่

### ข้อมูลยืนยันตัวตน, คุกกี้ และ ID ทั้งหมด
- **สถานะ:** เข้าสู่ระบบสำเร็จแล้ว (ยืนยันแล้ว)
- **Camofox Server:** `http://192.168.1.4:9377`
- **noVNC Web Interface:** `http://192.168.1.4:6080/vnc.html`
- **User ID:** `hermes_b7495be342`
- **Profile ID:** `2e0c7798e8433119a5574c39bf3e820b`
- **Storage State / Cookie Path:** `/root/.camofox/profiles/2e0c7798e8433119a5574c39bf3e820b/storage-state.json` (มีคุกกี้ของ TikTok Shop Seller Center ครบถ้วน)
- **กฎการเรียกเปิดแท็บใหม่ (`POST /tabs`):** ต้องแนบทั้ง `userId` และ `sessionKey` ใน JSON body ทุกครั้ง เช่น:
  ```json
  {
    "userId": "hermes_b7495be342",
    "sessionKey": "task_default",
    "url": "https://seller-th.tiktok.com/..."
  }
  ```

### งานการเงิน ธุรกรรม และการส่งออกข้อมูล (Export)
- **งานที่ต้องทำ:** เข้าหน้า การเงิน/ธุรกรรม (`Finance`), รายงานยอดขาย (`/compass/data-overview`), คำสั่งซื้อ (`Orders`)
- **โฟลเดอร์ปลายทาง NAS:** `/work/btmusicdrive/` (หรือ `tiktok-daily-sales-export/`)
- **กฎความปลอดภัย:** Read & Export เท่านั้น ห้ามแก้ไขการตั้งค่า แคมเปญ หรือคำสั่งซื้อ, ห้ามเขียนทับไฟล์เดิมเด็ดขาด (เติม `_YYYYMMDD_HHMMSS` เมื่อซ้ำ)
