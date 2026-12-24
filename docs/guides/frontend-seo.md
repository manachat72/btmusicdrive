# คู่มือ Frontend, UI & SEO Guardrails

> ย้อนกลับไปสารบัญหลัก: [`PROJECT_MAP.md`](../../PROJECT_MAP.md)

## 1. Tech Stack & Brand Colors
- **Frontend**: Vanilla HTML5 + ES6 (no framework/bundler by design) · Tailwind CSS v3 (compile ผ่าน CLI `tailwindcss` → `app.min.css`) · Phosphor Icons (`ph ph-*`) · Google Fonts (`Kanit` หลัก, `Inter` รอง) · Stripe.js v3 Payment Element · Google Identity Services
- **Brand Colors (Tailwind config — ห้ามเปลี่ยน)**:
  ```js
  primary: '#8B7355'   // Bronze — icon, badge, accent
  secondary: '#0F172A' // Dark slate — navbar/footer bg
  ```
  - ปุ่ม CTA หลัก (เช่น "สั่งซื้อเลย") ใช้ gradient ทองสว่าง `from-amber-400 via-yellow-400 to-amber-500` — **ไม่ใช้ `primary`**

## 2. โครงสร้างไฟล์ Frontend
- **HTML 24 หน้า + Blog**:
  - หน้าร้าน/ระบบ: `index`, `shop`, `product`, `category`, `cart`, `checkout`, `orders`, `profile`, `address`, `wishlist`, `track-order`, `shipping`, `admin` (password-gated, >2000 บรรทัด), `404`, `blog` (`blog.html` + `blog/*.html`)
  - หน้าข้อมูล static: `about`, `contact`, `faq`, `terms`, `privacy`, `refund`, `returns`, `exchange`, `warranty`
- **JS / CSS / Data**:
  - `script.js` — auth, cart sync, product render, navbar, toast, wishlist
  - `checkout.js` — Stripe init, payment toggle, promo, place order, address dropdown (`TH_ADDRESS_DATA`)
  - `components.js` — shared navbar, cart sidebar, auth modal, footer, chat widget, bottom nav (**โหลดทุกหน้า แก้แล้วกระทบทั้งเว็บ**)
  - `style.css` — Custom CSS variables + Tailwind supplements (BEM-lite)
  - `tailwind.input.css` — Tailwind source → `tailwind.min.css` → รวมกับ `style.css` เป็น `app.min.css`
  - `products.json` (~53 รายการ) / `categories.json` (10 หมวด รวม อุปกรณ์เสริม) — fallback data + CDN cache (ห้ามลบหรือเขียนทับมั่ว)

## 3. Build Workflow (บังคับทุกครั้งที่แก้ Frontend)
1. ถ้าแก้ `script.js` / `components.js` / `checkout.js` → minify ก่อน (ไม่มีสคริปต์ย่อ JS อัตโนมัติใน `npm run build`):
   ```bash
   npx terser <file>.js -c -m -o <file>.min.js
   ```
2. รัน `npm run build` — ทำงานครบตามลำดับ:
   - `build:css` → `combine:css` (`app.min.css`) → `inline:products` → `inline:categories` → `inline:product-jsonld` → `build:sitemap` → `hash:assets` (อัปเดต `?v=`)
3. สคริปต์เสริมใน `scripts/`: `optimize-images.js`, `optimize-product-images.js`, `sync-products-json.js` (DB → `products.json`), `push-images-to-db.js`

## 4. Frontend Conventions
```js
const API_BASE = (location.hostname === '127.0.0.1' || location.hostname === 'localhost')
  ? 'http://localhost:5000/api' : '/api';
```
- **localStorage keys (ห้ามเปลี่ยนชื่อเด็ดขาด)**: `token` (JWT), `user` (JSON), cart keys ใน `script.js`, `btChatPos` (ตำแหน่ง chat widget), `btmusicdrive_cookie_consent`
- **Naming & Styling**: JS ใช้ `camelCase`, HTML IDs ใช้ `kebab-case`, Constants ใช้ `UPPER_SNAKE_CASE` · ใช้ Tailwind utilities เป็นหลัก เลี่ยง inline style · ไอคอนใช้ Phosphor (`ph ph-*`) เท่านั้น
- **การแก้ไฟล์ใหญ่**: `admin.html` (>2000 บรรทัด) ต้องแก้แบบ targeted edit เท่านั้น · `checkout.js` ระวังทำ `TH_ADDRESS_DATA` พัง

## 5. รายละเอียดฟีเจอร์หน้าบ้านเฉพาะจุด
- **Blog**: `blog.html` + `blog/*.html` — clean URL `/blog/:slug` ผ่าน `vercel.json` · เพิ่มบทความใหม่แค่วางไฟล์ใน `blog/` แล้วรัน `npm run build` (sitemap/tailwind/hash รวมให้อัตโนมัติ)
- **หน้าสำหรับบอต (server-rendered)**: UA ของ social/search bot รวมถึง Googlebot ที่เข้า `/product/:slug` และ `/category/:slug` ได้หน้าจาก `server/src/lib/socialOg.ts` / `categoryOg.ts` (DB) ส่วนลูกค้าได้ไฟล์ static — แก้เนื้อหาต้องให้สองฝั่งตรงกัน · รายชื่อบอตอยู่ 2 ที่ (`socialOg.ts` + `vercel.json`) ต้องเหมือนกัน · **ห้ามใส่ `AdsBot-Google`, `Storebot-Google`, `Chrome-Lighthouse`** เพราะต้องเห็นหน้าที่ลูกค้าใช้จริง
- **H1/คำแนะนำหมวด**: `h1` + `guide[]` ใน `categories.json` ใช้ร่วมกันทั้ง `category.html` (`renderCatGuide`) และ `categoryOg.ts` · `guide` ถูก inline เฉพาะ `category.html`
- **OG Image กลาง**: `images/og-cover.jpg` (1200×630) — Facebook ไม่รองรับ webp/avif **ห้ามเปลี่ยนนามสกุลกลับ**
- **Chat Widget**: `#bt-chat-widget` ใน `components.js` ลากย้ายตำแหน่งได้ (pointer events, threshold 8px แยกแตะ/ลาก) เก็บตำแหน่งใน `localStorage` `btChatPos` (`{r,b}` px จากขวา/ล่าง) · **ห้ามลบ `touch-action:none` บนปุ่ม** ไม่งั้นลากบนมือถือไม่ได้
- **Mobile Header & Bottom Nav**:
  - แถบบน = `[โลโก้][ค้นหา #mobile-search-form][ตะกร้า #mtop-cart-btn][แชท]`
  - แถบล่าง = เมนู/ร้านค้า/บัญชี (ปุ่มเมนู `#bnav-menu-btn`) คุมใน `style.css` (`@media max-width:767px`)
  - **กรณีพิเศษหน้าสินค้า**: มี `#mobile-product-bar` ซึ่งซ่อนแถบล่าง จึงใช้ `body:has(#mobile-product-bar)` คืนปุ่ม `☰` ไว้แถบบน และซ่อนตะกร้า/แชทแถบบน — เวลาแก้ layout มือถือต้องเช็คทั้งหน้าทั่วไปและหน้าสินค้า

## 6. SEO + Core Web Vitals Guardrails (แจ้ง user ก่อนถ้าเสี่ยง)
- ห้ามสลับหน้า production ไปโหลดไฟล์ source แทน `.min.js` / `app.min.css` โดยไม่แจ้งก่อน
- ห้ามเพิ่ม third-party script, font, widget, tracker หรือ animation library ที่ทำให้เว็บช้าลงโดยไม่แจ้งก่อน
- ห้ามลบ/ทำเสีย structured data (JSON-LD), meta tags, canonical, OG, favicon, sitemap, robots
- ห้ามทำให้ LCP/CLS แย่ลง (ภาพใหญ่เกิน, layout shift, render-blocking script)
- รูปภาพนอก above-the-fold ต้องใส่ `loading="lazy"` เสมอ และรักษาโครงสร้าง heading (`h1`-`h3`), internal links และ `alt` text
