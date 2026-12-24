# คู่มือ Product Studio, SKU, รูปสินค้า, QR & วิดีโอ

> ย้อนกลับไปสารบัญหลัก: [`PROJECT_MAP.md`](../../PROJECT_MAP.md)

## 1. ระบบรหัสสินค้า (SKU)
- รูปแบบ: `BT-<หมวด>-<ความจุ>-<เลขชุด NAS>` เช่น `BT-LT-08-045` — สร้างผ่าน `scripts/lib/sku.js` (`buildSku`) ที่เดียว **ห้ามประกอบ string เอง**
- **รหัสหมวด**: `PC` เพื่อชีวิต · `ST` สตริง · `TA` ใต้ · `IN` สากล · `LK` ลูกกรุง · `LT` ลูกทุ่ง · `DZ` แดนซ์ · `DM` ธรรมะ · `RD` วิทยุ · `AC` อุปกรณ์เสริม (ความจุ = `00` เสมอ)
- **ความจุ 2 หลัก**: `04`=4GB, `08`=8GB, `16`=16GB, `32`=32GB, `M5`=512MB
- **เลขชุดท้าย SKU = เลขโฟลเดอร์บน NAS** (`Z:\music` = `Z:\photos\Product` = `Z:\photos\epson-print\ภาพ_named` ใช้เลขชุดเดียวกัน) **ไม่ใช่ `code` ใน `catalog.json`/R2** ซึ่งเป็นเลขเก่าคนละชุด
- สคริปต์ตรวจ/แก้ย้อนหลัง: `node scripts/backfill-skus.js` (dry-run จับคู่ด้วย dHash ของรูป · `--set <sku|slug>=<เลข>` · `--fix-capacity` · `--apply`)

## 2. Product Studio (`http://localhost:4777`)
รันด้วย `npm run mkt:studio` — ใช้ลงสินค้าใหม่ แก้ไขสินค้าเดิม จัดการรูป และสร้าง QR ในที่เดียว (**ห้ามเปิดผ่าน Cloudflare Tunnel แบบโล่งโดยไม่มี Cloudflare Access**)

- **โครงสร้างไฟล์**:
  - `scripts/listing-studio.js` (server) + `scripts/lib/studio-page.js` (HTML/CSS) + `scripts/lib/studio-client.js` (client JS แยกไฟล์ — **ห้ามยัดกลับเข้า template literal** เพราะจะติดปัญหา escape `${}`)
  - `scripts/lib/seo.js` — สร้างชื่อ/รายละเอียด/meta/tags/slug + ดึงศิลปินจาก tracklist · **155 ตัวแรกของ description = meta description จริง** (`inline-product-jsonld` ตัดตรงนั้น)
  - `scripts/lib/product-slug.js` — แปลงชื่อไทย→โรมัน โดยอ่านตารางจาก `server/src/lib/productSlug.ts` ตอน runtime (**ห้ามก๊อปตารางไว้ 2 ที่**)
- **ลำดับ Auto Commit + Push ของ Studio**:
  - สร้าง/เปลี่ยนชื่อรูป → `npm run build` → `git push` → **เขียน DB เป็นลำดับสุดท้าย** (ถ้าเขียน DB ก่อนไฟล์ขึ้น git/Vercel รูปหน้าเว็บจะ 404)
  - ⚠ โฟลเดอร์ `marketplace-images/`, `templates/`, `qr/` อยู่ใน `.gitignore` — ห้ามใส่ใน `git add` ของ Studio

## 3. ระบบรูปสินค้า 3 ชั้น & R2
- **การเรียงรูป**: ใช้ natural sort ชื่อเต็ม `webImg.byNaturalName` (`Intl.Collator('en')`, numeric) ให้ตรงกับ Explorer เสมอ — **ห้ามเรียงจากเลขท้ายชื่อไฟล์อย่างเดียว**
- **จัดการรูปในหน้าแก้ไข**: ลากสลับลำดับ / ลบ / ตั้งปก / อัปเพิ่ม แล้วกด "บันทึกรูป" (`/api/add-images` รับ `keep[]` เป็น index ต้นฉบับจากเลขท้ายชื่อไฟล์ `<slug>-3.webp`) · **เมื่อลบรูปต้อง prune ทุกที่**: R2 `originals/` + `products/<code>/` (`r2.deleteKeys`), รูปกลางในเครื่อง และ `หลัก_NN` ส่วนเกินบน NAS
- **รูป 3 ชั้น (`scripts/lib/product-images.js`)**:
  1. **ต้นฉบับ**: R2 `originals/<NN>-<slug>/` + NAS (ทำงานได้แม้ไม่ได้ต่อ NAS โดยอัปขึ้น R2 อย่างเดียว · backfill ของเก่าใช้ `npm run mkt:originals -- --apply`)
  2. **รูปกลางเก่า**: 1200×1200 → R2 `products/<NN>/` (**ลิงก์ที่ไฟล์ xlsx เดิมใช้อยู่ ห้ามเปลี่ยนขนาด/ชื่อไฟล์**)
  3. **รูปหน้าเว็บ**: ≤800px WebP + AVIF → `images/products/<slug>/`
- **คลังรูปกลางชุดใหม่ `mid/<slug>/` บน R2**:
  - แก้ปัญหา `products/<code>/` ชุดเก่าเลขชนหลังเปลี่ยนเลขโฟลเดอร์ NAS · สร้างด้วย `node scripts/rebuild-mid-images.js [--apply] [--slug <slug>]` (จับคู่ต้นฉบับ NAS ด้วย dHash) → เก็บลิงก์ใน `reports/mid-images.json`
  - เติมลิงก์ลงเทมเพลตแพลตฟอร์ม: `node scripts/fill-xlsx-images.js "<ไฟล์.xlsx>" --apply` (จับคู่ด้วย SKU ออกไฟล์ `-images-fixed.xlsx`)
  - ⚠ **Shopee รับเฉพาะ JPG/PNG ขนาด ≥500×500 ≤2MB** — ห้ามเอาลิงก์ `.webp` หน้าเว็บไปใส่
- ⚠ **เลขโฟลเดอร์ NAS ≠ `code` ของ Marketplace**:
  - ห้ามเอาเลขโฟลเดอร์ NAS ใหม่ไปใช้เป็น `code` เพราะจะทับรูป marketplace ของสินค้าอื่น
  - ปุ่ม "🖼 ใช้ 9 รูปแรกขึ้นเว็บ" (`/api/replace-images-from-nas`): ถ้าไม่เลือก `code` จะทำเฉพาะรูปเว็บ ไม่แตะ marketplace · ถ้าเลือก `code` ระบบจะเช็ค `assertCodeMatchesFolder` ป้องกันทับผิดตัว

## 4. QR รายชื่อเพลง & ดึงเพลงจาก NAS
- **QR อัตโนมัติ**: ลงสินค้าที่มี tracklist → Studio สร้างหน้า `docs/tracklist-<code>.html` บน R2 + ไฟล์ `qr/qr-tracklist-<code> <ชื่อสินค้า>.png` (`scripts/lib/tracklist-qr.js`) · สั่งทำย้อนหลังใช้ `npm run mkt:qr-all` (หรือ `--code NN`) — URL ผูกกับ `code` รันซ้ำได้โดย QR ที่พิมพ์ไปแล้วไม่เสีย
- **ดึงรายชื่อเพลงจาก NAS**: ปุ่ม "🎵 ดึงรายชื่อเพลงจาก NAS" (`/api/nas-tracklist?sku=`, `scripts/lib/nas-music.js`) อ่านจาก `Z:\music\<เลขชุดท้าย SKU>.*` มาเตรียมทับ tracklist + จำนวนเพลง (ยังไม่เขียนลง DB จนกว่าจะกดบันทึก) พร้อมเตือนถ้าความจุไม่ตรง

## 5. SEO Artist Research
- Agent `seo-artist-research` (`.claude/agents/`) วิจัยคีย์เวิร์ดรายศิลปินเก็บลง `scripts/data/artists.json`
- **กฎเหล็ก**: Agent คืนแค่วัตถุดิบ (`type/genre/aliases/keywords/hook/notes`) — **ห้ามเขียนชื่อสินค้า/description/meta/slug เอง** ให้ `buildSeo()` เป็นคนคุมความยาว meta 155 ตัว + validate เสมอ (`unknown:true` = คืน `null` ตกกลับ rule-based เดิมแต่ไม่ยิงซ้ำ · key ผ่าน `normalizeKey()` ใน `scripts/lib/artists.js`)
- คำสั่ง: `npm run seo:artists` · `seo:artists:prompt` · `seo:artists:save <file.json>` · `seo:artists:stats` · `seo:artists:test`

## 6. ระบบทำวิดีโออัตโนมัติ (`/video-director`)
- รันผ่าน skill `/video-director` ในแชตหลัก (เพราะ subagent เรียก subagent ต่อไม่ได้) รับแค่ SKU/ชื่อสินค้า → สร้างงานใน `videos/flow/<SKU>/` (อยู่ใน `.gitignore`)
- **ลำดับทีม**: `scripts/video/product-facts.js` → `video-market-researcher` (cache 14 วันที่ `videos/flow/_market/`) → `video-scriptwriter` → `video-producer` (เจนคลิป 9:16 บน Google Flow ผ่าน Chrome ตาม `docs/google-flow-video-flow.md`) → `video-qa` (`scripts/video/qa-check.py` + ถอดเสียงด้วย `py -3.12` faster-whisper) → `video-caption-writer`
- **ข้อจำกัดหน้า Google Flow**: กด "อนุมัติ" เครดิตได้ทีละคลิป (≤10 เครดิต) **ห้ามกด "อนุมัติเสมอ"** · หน้าเว็บ Flow ใช้ได้เฉพาะ `javascript_tool` (screenshot/find จะ timeout)
