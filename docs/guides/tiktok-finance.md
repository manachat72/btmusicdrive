# คู่มือ TikTok Ads, สรุปการเงิน & Camofox Automation

> ย้อนกลับไปสารบัญหลัก: [`PROJECT_MAP.md`](../../PROJECT_MAP.md)

## 1. คุมแคมเปญ TikTok Live (ใน Studio `:4777`)
- แท็บ **"TikTok คุมแคมเปญ"** ใน Product Studio → โหลด iframe `/ads-live/` จาก `scripts/lib/tiktok-ads-live.js` (+ `.html`) — ไม่มีเซิร์ฟเวอร์ `:4780` แยกแล้ว
- **ความเสี่ยงสูง**: เปิด/ปิดแคมเปญและปรับงบ **เขียนลงบัญชี TikTok จริง** · จำกัดสิทธิ์เฉพาะ Host `127.0.0.1`/`localhost` + header `X-Dashboard: 1` + มี audit log · อ่าน token จาก `server/.env.local` · **ห้ามเปิด Studio ผ่าน tunnel เด็ดขาด**
- **ข้อจำกัด API ของแคมเปญ GMV Max**:
  - แคมเปญ GMV Max ไม่ออกใน `/campaign/get/` หรือ `/report/integrated/get/`
  - ต้องดึงผ่าน `/gmv_max/campaign/get/` (บังคับใส่ filter `gmv_max_promotion_types`) + `/gmv_max/report/get/` (ต้องใช้ `store_ids` จาก `/gmv_max/store/list/`, ดึงรายวันได้ครั้งละ ≤30 วัน) + ดูงบจาก `/campaign/gmv_max/info/`
  - ในแดชบอร์ด แถว GMV Max ดูได้อย่างเดียว (API เปิด/ปิด/แก้งบยังไม่ได้เปิดใช้)

## 2. สรุปการเงิน (`/api/finance`) & ดึงค่าแอดรายวัน
- แท็บ **"สรุปการเงิน"** ใน Studio (`scripts/lib/finance-summary.js` + `studio-finance-client.js`) — อ่านอย่างเดียว, cache 5 นาที
  - ออเดอร์หน้าเว็บอ่านจาก DB ตรงผ่าน Prisma ของ `server/` (เพราะ API `/api/orders` ติด `orderSearchLimiter` 5 ครั้ง/15 นาที)
- **โหมดอ่านจากไฟล์ Export (ค่าเริ่มต้น — `scripts/lib/finance-files.js`)**:
  - `tiktok-daily-sales-export/` — วางไฟล์รายได้จาก Seller Center (`income_*.xlsx`, ชีต "รายงาน" เป็นยอดรวมทั้งช่วง) — ยังต้อง export จาก Seller Center
  - `tiktok-daily-ads-spend/` — ค่าแอด GMV Max รายวันต่อแคมเปญ (ทั้ง 2 โฟลเดอร์อยู่ใน `.gitignore`)
  - **สูตรเงินเข้าจริง**: ใช้ `ยอดการชำระเงินทั้งหมด` (ซึ่งหักค่าแอดส่วน "ชำระด้วย GMV" ไปแล้ว) แล้วหักเพิ่มเฉพาะค่าโฆษณาส่วนที่เกินเท่านั้น
- **ดึงค่าโฆษณารายวันอัตโนมัติ (ไม่ต้อง export มือ)**:
  ```bash
  node scripts/tiktok-ads-daily-pull.js [--days 60]
  ```
  ดึง GMV Max รายวันจาก API เขียนทับลง `tiktok-daily-ads-spend/api-gmvmax-daily.xlsx` (ต้องใช้ `.xlsx` เพราะ `.csv` ภาษาไทยเพี้ยน)

## 3. รายงานวิเคราะห์โฆษณา TikTok (โฟลเดอร์แยก)
- โปรเจกต์รายงานแยกอยู่ที่ `C:\Users\may\Workspace\00-Daily-Work\tiktok-ads\` (ไม่อยู่ใน git · Studio อ้างผ่าน env `TIKTOK_ADS_DIR`) — ดูรายละเอียดใน `tiktok-ads/CLAUDE.md`
- ใน repo `btmusicdrive` นี้เหลือเฉพาะ route callback `server/src/routes/tiktok.ts`
- เมื่อผู้ใช้สั่ง *"วิเคราะห์โฆษณา TikTok"*: รัน ` npm run report` ในโฟลเดอร์ `tiktok-ads` แล้วอ่าน `reports/SUMMARY.md`

## 4. TikTok Shop Seller Center & Camofox Automation (CRITICAL)
> **สถานะ**: ล็อกอินร้าน **btmusicdrive** บน `https://seller-th.tiktok.com` สำเร็จแล้ว เซสชันและคุกกี้บันทึกอยู่ใน Camofox Profile เรียบร้อย ไม่ต้องล็อกอินใหม่

- **ที่อยู่เซิร์ฟเวอร์, User ID, Profile ID, path คุกกี้**: ดูใน Vault `Memories/btmusicdrive-camofox-tiktok-access.md` (ห้ามเขียนค่าจริงที่นี่ เพราะ repo เป็น public)
- **กฎการเปิดแท็บใหม่ (`POST /tabs`)**: ต้องส่งทั้ง `userId` และ `sessionKey` ใน JSON body ทุกครั้ง:
  ```json
  {
    "userId": "<USER_ID>",
    "sessionKey": "task_default",
    "url": "https://seller-th.tiktok.com/..."
  }
  ```
- **ขอบเขตงาน & ความปลอดภัย**:
  - เข้าหน้า การเงิน/ธุรกรรม (`Finance`), รายงานยอดขาย (`/compass/data-overview`), คำสั่งซื้อ (`Orders`) เพื่อส่งออกไฟล์ลง `/work/btmusicdrive/` หรือ `tiktok-daily-sales-export/`
  - **Read & Export เท่านั้น** — ห้ามแก้การตั้งค่าร้าน แคมเปญ หรือคำสั่งซื้อ · ห้ามเขียนทับไฟล์เดิมเด็ดขาด (เติม `_YYYYMMDD_HHMMSS` ต่อท้ายชื่อไฟล์เมื่อซ้ำ)
