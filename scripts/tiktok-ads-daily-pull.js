/**
 * ดึงค่าโฆษณา GMV Max รายวันต่อแคมเปญจาก TikTok API → tiktok-daily-ads-spend/api-gmvmax-daily.xlsx
 * (โฟลเดอร์ gitignore · finance-files.js อ่านไฟล์นี้แทนการ export มือจาก Ads Manager)
 * รัน: node scripts/tiktok-ads-daily-pull.js [--days 60]   · Task Scheduler รันทุกเช้า
 * เขียนทับไฟล์เดิมทุกครั้ง (เป็นไฟล์ของสคริปต์เอง ไม่ใช่ไฟล์ export ของผู้ใช้)
 */
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { listAll, gmvMaxCampaigns, chunks, ADV_IDS, hasToken } = require('./lib/tiktok-ads-live');
const { ADS_DIR } = require('./lib/finance-files');

// วันที่ตามเวลาไทย (บัญชีโฆษณาตั้ง UTC+7)
const iso = (t) => new Date(t + 7 * 36e5).toISOString().slice(0, 10);
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DAYS = Math.min(Math.max(parseInt(arg('--days', '60'), 10) || 60, 1), 365);
const OUT = path.join(ADS_DIR, 'api-gmvmax-daily.xlsx');

(async () => {
  if (!hasToken()) throw new Error('ไม่พบ TIKTOK_ADS_ACCESS_TOKEN ใน server/.env.local');
  const end = iso(Date.now());
  const start = iso(Date.now() - (DAYS - 1) * 864e5);
  const rows = [];
  for (const adv of ADV_IDS) {
    const { list, storeIds } = await gmvMaxCampaigns(adv);
    if (!storeIds.length) continue;
    const names = Object.fromEntries(list.map((c) => [c.campaign_id, c.campaign_name]));
    for (const [s, e] of chunks(start, end, 30)) {
      const rep = await listAll('/gmv_max/report/get/', { advertiser_id: adv, store_ids: storeIds, metrics: ['cost', 'orders', 'gross_revenue'],
        start_date: s, end_date: e, dimensions: ['campaign_id', 'stat_time_day'] });
      for (const r of rep) {
        const id = r.dimensions.campaign_id, m = r.metrics;
        if (!Number(m.cost) && !Number(m.gross_revenue)) continue;
        rows.push({ Date: r.dimensions.stat_time_day.slice(0, 10), 'Campaign ID': id, 'Campaign name': names[id] || id,
          Cost: Number(m.cost), 'Gross revenue': Number(m.gross_revenue), 'SKU orders': Number(m.orders) });
      }
    }
  }
  rows.sort((a, b) => a.Date.localeCompare(b.Date));
  fs.mkdirSync(ADS_DIR, { recursive: true });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'daily');
  XLSX.writeFile(wb, OUT);
  console.log(`OK ${rows.length} rows (${start} -> ${end}) -> ${OUT}`);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
