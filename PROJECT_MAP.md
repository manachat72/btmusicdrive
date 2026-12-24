# PROJECT_MAP.md — BT Music Drive

> **สารบัญหลัก (Single Source of Truth)** สำหรับ AI agent ทุกค่าย (`hq_boss`, ลูกทีม, Claude, Codex, Gemini, Cursor ฯลฯ)
> **วิธีทำงาน**: อ่านไฟล์นี้ก่อนเสมอ → **เปิดอ่านคู่มือย่อยใน `docs/guides/` เฉพาะหมวดที่เกี่ยวข้องกับงาน** (ห้ามกวาดอ่านทั้งโฟลเดอร์) · ตอบกระชับ แสดงเฉพาะจุดที่แก้ จบงานสรุปสั้น ๆ 1 ประโยค · ถ้าแก้ระบบสำคัญให้อัปเดตคู่มือย่อยหมวดนั้น

## 1. ภาพรวม & Path
- **คืออะไร**: ร้านอีคอมเมิร์ซขายแฟลชไดร์ฟเพลง MP3 (`btmusicdrive.com`) — Vanilla HTML/JS/Tailwind + Express TypeScript + Prisma (Neon PostgreSQL) + Stripe + Vercel (`sin1`)
- **Path**: NAS = `/work/btmusicdrive` · Windows = `Z:\btmusicdrive` · Vault = `/work/AI-Memory-Vault/Projects/btmusicdrive.md`

## 2. สารบัญชี้เป้าไฟล์ & คู่มือเฉพาะทาง (อ่านเฉพาะหมวดที่ทำ)
| โซนงาน | บอทที่เหมาะ | โฟลเดอร์ / ไฟล์โค้ดหลัก | คู่มือที่ต้องเปิดอ่านก่อนแก้ |
|---|---|---|---|
| **หน้าร้านค้า / UI / บล็อก / SEO** | `sq_frontend` | `*.html` (24 หน้า), `blog/*.html`, `script.js`, `checkout.js`, `components.js`, `style.css`, `tailwind.input.css` | [`docs/guides/frontend-seo.md`](./docs/guides/frontend-seo.md) |
| **หลังบ้าน API / DB / Stripe** | `sq_backend` | `server/src/index.ts`, `server/src/routes/*.ts` (18 ไฟล์), `server/src/lib/`, `server/prisma/schema.prisma` | [`docs/guides/backend-db.md`](./docs/guides/backend-db.md) |
| **Product Studio / SKU / รูป / QR / วิดีโอ** | `sq_media` | `scripts/listing-studio.js`, `scripts/lib/`, `products.json`, `categories.json`, `images/`, `videos/`, `content-studio/` | [`docs/guides/studio-media.md`](./docs/guides/studio-media.md) |
| **แอด TikTok / การเงิน / Camofox** | `sq_ops` | `scripts/lib/tiktok-ads-live.js`, `scripts/lib/finance-*.js`, `tiktok-daily-ads-spend/`, `tiktok-daily-sales-export/` | [`docs/guides/tiktok-finance.md`](./docs/guides/tiktok-finance.md) |
| **Tunnel / LINE AI / Deploy / Git / Security** | ทุกทีม | `vercel.json`, `scripts/ollama-gateway.js`, `server/src/lib/supportAI.ts`, `docs/agents/*` | [`docs/guides/infra-security.md`](./docs/guides/infra-security.md) |

## 3. คำสั่ง Build บังคับหลังแก้หน้าเว็บ
ทุกครั้งที่แก้ `*.html`, `blog/*.html`, `*.css`, `script.js`, `components.js`, `checkout.js`, `products.json`, `categories.json`:
1. ถ้าแก้ไฟล์ JS ต้นฉบับ ต้อง minify ก่อน: `npx terser <file>.js -c -m -o <file>.min.js`
2. รัน `npm run build` ทุกครั้ง (สร้าง `app.min.css`, inline products/categories/jsonld, sitemap, bump `?v=` hash)

## 4. กฎเหล็กห้ามละเมิด (ทุกงาน)
- **Public Repo & Secrets**: repo นี้เป็น public บน GitHub — ห้ามอ่าน/แสดง/commit `server/.env*`, `.cloudflared/*` หรือใส่ secret ในโค้ด/คู่มือเด็ดขาด
- **Production Assets**: หน้าเว็บจริงโหลดเฉพาะ `.min.js` และ `app.min.css` — ห้ามแก้แต่ไฟล์ต้นฉบับแล้วลืม build และห้ามสลับไปโหลดไฟล์ต้นฉบับตรง ๆ
- **Brand & Data**: ห้ามเปลี่ยนสีแบรนด์ (`primary: #8B7355`, `secondary: #0F172A`, ปุ่ม CTA ทอง amber/yellow) · ห้ามลบ/ทับ `products.json`, `categories.json` · ห้ามเพิ่ม React/Vue
- **Cloudflare & Live Shop**: ห้ามแตะ DNS `btmusicdrive.com` / `www` / `img` / `fangdhamma.com` · ห้ามเปิด Studio (`:4777`) ผ่าน tunnel แบบโล่ง · ห้ามกดสั่งซื้อจริงบนหน้าเว็บจริง
- **Git**: อนุญาต auto commit + push ขึ้น `main` ได้เลย (ห้าม force push) **แต่ต้องรายงานทุกครั้ง**ว่า commit/push อะไร (หรือใช้ `/check-commit-push`)
