# PROJECT_MAP — btmusicdrive
> สารบัญนำทางสำหรับ `hq_boss` และลูกทีม (อ่านไฟล์นี้แทนการกวาดทั้งโฟลเดอร์)

## 1. ภาพรวม & เครื่องที่รัน
- **คืออะไร**: ร้านอีคอมเมิร์ซขายแฟลชไดร์ฟเพลง MP3 (`btmusicdrive.com`) — หน้าบ้าน Vanilla HTML/JS/Tailwind + หลังบ้าน Express TypeScript + Prisma (Neon PostgreSQL) + Stripe + Vercel
- **Path**: NAS = `/work/btmusicdrive` · Windows = `Z:\btmusicdrive` · Vault = `/work/AI-Memory-Vault/Projects/btmusicdrive.md`

## 2. สารบัญชี้เป้าไฟล์
| โซนงาน | บอทที่เหมาะ | โฟลเดอร์ / ไฟล์หลัก |
|---|---|---|
| หน้าร้านค้า / ตะกร้า / บล็อก SEO | `sq_frontend` | `*.html` (`index.html`, `shop.html`, `product.html`, `checkout.html`, `admin.html`), `blog/*.html`, `script.js`, `checkout.js`, `components.js`, `style.css`, `tailwind.input.css` |
| ข้อมูลสินค้า & สคริปต์ Build | `sq_backend` / `sq_frontend` | `products.json`, `categories.json`, `scripts/` (`sync-products-json.js`, `optimize-images.js`) |
| หลังบ้าน API / Stripe / LINE / DB | `sq_backend` | `server/src/index.ts`, `server/src/routes/*.ts`, `server/src/lib/`, `server/prisma/schema.prisma`, `vercel.json` |
| รายงานแอด & ยอดขาย TikTok รายวัน | `sq_ops` | `tiktok-daily-ads-spend/`, `tiktok-daily-sales-export/`, `reports/` |
| สตูดิโอรูปปก / สื่อสินค้า | `sq_media` | `content-studio/`, `cover-output/`, `images/`, `videos/` |

## 3. คำสั่ง Build บังคับหลังแก้หน้าเว็บ (`CLAUDE.md` §3)
1. ถ้าแก้ `script.js` / `components.js` / `checkout.js` ต้อง minify ก่อน: `npx terser <file>.js -c -m -o <file>.min.js`
2. รัน `npm run build` ทุกครั้ง (สร้าง `app.min.css`, inline products/jsonld, sitemap, bump asset hash)

## 4. กฎเหล็กห้ามละเมิด
- Production โหลดเฉพาะไฟล์ `.min.js` และ `app.min.css` ห้ามแก้แต่ไฟล์ต้นฉบับแล้วลืม build
- ห้ามเปลี่ยนสีแบรนด์ (`primary: #8B7355`, `secondary: #0F172A` และปุ่ม CTA ทอง amber/yellow)
- ห้ามอ่าน/แสดง/commit ไฟล์ `server/.env` และห้ามกดสั่งซื้อจริงบนหน้าเว็บจริง
