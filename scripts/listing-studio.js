#!/usr/bin/env node
/**
 * 🎛 Product Studio — หน้าเว็บหลังบ้าน (local) สำหรับลงสินค้าใหม่ + แก้ไขสินค้าเดิม
 *
 * ทำได้ 3 อย่าง:
 *   1. ลงสินค้าใหม่   ชื่อสั้น → รูป (NAS/อัปโหลด) → .txt รายชื่อเพลง → SEO อัตโนมัติ →
 *                     รีวิว/แก้ → ลงเว็บ btmusicdrive.com → xlsx ทุกแพลตฟอร์มพร้อมอัป
 *   2. แก้ไขสินค้าเดิม เลือกสินค้าบนเว็บ → แก้ชื่อ/ราคา/รายละเอียด/หมวด/tags → ทำ SEO ใหม่ →
 *                     เปลี่ยนชื่อไฟล์รูปให้ตรง slug ใหม่ → อัปเดตเว็บ
 *   3. QR             อัปไฟล์ (PDF/รูป/.txt รายชื่อเพลง) ขึ้น R2 + สร้าง QR พร้อมพิมพ์
 *
 * รูปแบ่ง 3 ชั้น (ต้นฉบับไม่ถูกลบ/แก้ และเก็บ 2 ที่ กัน NAS ไม่ได้ต่อ):
 *   ต้นฉบับ      R2 originals/<NN>-<slug>/  (ไฟล์ดิบ) + NAS Z:\photos\Product\<NN>-<ชื่อ>\ ถ้าต่ออยู่
 *   รูปกลาง      R2 products/<NN>/<NN>-01.jpg  1200×1200 ← ลิงก์ชุดนี้ที่ xlsx ทุกแพลตฟอร์มใช้
 *   เว็บ (เร็ว)   images/products/<slug>/<slug>-1.webp + .avif  ≤800px ← หน้าเว็บใช้ตัวนี้
 *
 * Usage: npm run mkt:studio   → เปิด http://localhost:4777
 *        เพิ่ม --local-api เพื่อยิง API ไป localhost:5000 แทน production
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const QRCode = require('qrcode');
const { tracklistHtml } = require('./lib/tracklist-page');
const { makeTracklistQr } = require('./lib/tracklist-qr');
const { buildSeo, validateSeo, CATEGORIES } = require('./lib/seo');
const { buildSku } = require('./lib/sku');
const { runHermesSeo } = require('./lib/hermes-seo-agent');
const { slugify, imageSlug, uniqueImageSlug } = require('./lib/product-slug');
const { imageSlugFromUrl } = require('./lib/product-image-path');
const { resolveNasFolder, previewNasImages } = require('./lib/nas-image-selection');
const { readNasTracklist } = require('./lib/nas-music');
const webImg = require('./lib/web-images');
const r2 = require('./lib/r2');
const tiktokAds = require('./lib/tiktok-ads-data');
const tiktokAdsLive = require('./lib/tiktok-ads-live');
const finance = require('./lib/finance-summary');
const financeFiles = require('./lib/finance-files');
const productCosts = require('./lib/product-costs');
const r2WebImg = require('./lib/r2-web-images');
const { processProductImages, fetchOriginals, fetchMids } = require('./lib/product-images');
const { PAGE, CLIENT_JS } = require('./lib/studio-page');
const { scanDrafts } = require('./lib/product-drafts');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'templates');
const PORT = Number(process.env.PORT) || 4777;   // ชนพอร์ต? สั่ง PORT=4788 npm run mkt:studio
const NAS_DIR = require('./lib/nas').nasDir();
const API_BASE = process.argv.includes('--local-api') ? 'http://localhost:5000/api' : 'https://btmusicdrive.com/api';

let ADMIN_TOKEN = null;   // JWT หลัง login (อยู่ในหน่วยความจำระหว่างเปิด studio เท่านั้น)
// บัญชีที่สมัครผ่าน Google ไม่มี passwordHash เลย login ด้วยอีเมล+รหัสไม่ได้
// รองรับ ADMIN_PASSWORD (header x-admin-password) เป็นอีกทางเข้าหนึ่ง
// อ่าน ADMIN_PASSWORD จาก server/.env ให้เอง จะได้ไม่ต้องพิมพ์รหัสทุกครั้งที่เปิด studio
// (ไฟล์อยู่ในเครื่อง ไม่เข้า git — ไม่ log ค่าออกมาไม่ว่ากรณีใด)
function adminPwFromEnvFile() {
  for (const f of ['.env', '.env.local']) {
    try {
      const m = fs.readFileSync(path.join(ROOT, 'server', f), 'utf8')
        .match(/^\s*ADMIN_PASSWORD\s*=\s*(.*)$/m);
      if (m) return m[1].trim().replace(/^["']|["']$/g, '');
    } catch { }
  }
  return null;
}
let ADMIN_PW = process.env.ADMIN_PASSWORD || adminPwFromEnvFile();
const isAuthed = () => !!(ADMIN_TOKEN || ADMIN_PW);

// ── data helpers ─────────────────────────────────────────────────────────────
function loadCatalog() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'marketplace-images', 'catalog.json'), 'utf8')).products; }
  catch { return []; }
}

/**
 * กันเลือก "ชุดรูป marketplace" ผิดตัว — code เดียวกันมีได้สินค้าเดียว
 * ถ้าเลือกผิด รูปกลาง products/<code>/ บน R2 (ลิงก์ที่ xlsx ทุกแพลตฟอร์มใช้) จะถูกทับด้วยรูปสินค้าอื่น
 * และชื่อใน catalog จะเพี้ยน (เคยทำ tracklist QR ยิงทับ URL ของสินค้าตัวอื่นมาแล้ว)
 */
function assertCodeFree(code, slug, name) {
  const e = loadCatalog().find(p => p.code === code);
  if (!e || !e.slug || e.slug === slug) return;
  throw new Error(`ชุดรูป code ${code} เป็นของสินค้าอื่นอยู่แล้ว: "${(e.title || e.dirName || '').slice(0, 60)}" (โฟลเดอร์รูป ${e.slug})
` +
    `ถ้า "${String(name || slug).slice(0, 40)}" เป็นสินค้าคนละตัว ให้เลือก code ว่างตัวอื่น — ทำต่อจะทับรูปกลางบน R2 ของสินค้าเดิม`);
}

/**
 * สินค้าเก่าใน catalog ไม่มี slug → assertCodeFree กันไม่ได้ เลยเทียบชื่อโฟลเดอร์ NAS (ตัดเลขนำหน้า) แทน
 * เลขโฟลเดอร์ NAS ถูกเปลี่ยนใหม่หมดแล้ว (เช่น คำภีร์ อยู่โฟลเดอร์ 12 แต่ code 14 · code 12 = เพลงสากล)
 * ถ้าไม่กัน เลือก code ตามเลขโฟลเดอร์จะทับรูป marketplace ของสินค้าตัวอื่น
 */
function assertCodeMatchesFolder(code, folder) {
  const bare = s => String(s || '').replace(/^\d+\s*-\s*/, '').trim();
  const catalog = loadCatalog();
  const e = catalog.find(p => p.code === code);
  if (!e || e.slug || !e.dirName || bare(e.dirName) === bare(folder)) return;
  const hit = catalog.find(p => p.dirName && bare(p.dirName) === bare(folder));
  throw new Error(`ชุดรูป code ${code} คือ "${bare(e.dirName).slice(0, 60)}" ไม่ใช่โฟลเดอร์ที่เลือก` +
    (hit ? ` — สินค้านี้คือ code ${hit.code}` : '') +
    `\nเลขโฟลเดอร์ NAS ไม่ใช่ code marketplace — ไม่เลือก code ก็ได้ ระบบจะเปลี่ยนเฉพาะรูปเว็บ`);
}

/** เลขชุดรูป marketplace ของโฟลเดอร์รูปนี้ — ให้หน้าเว็บไม่ต้องเลือก code เองทุกครั้ง */
function codeForSlug(imgSlug) {
  if (!imgSlug) return null;
  const e = loadCatalog().find(p => p.slug === imgSlug);
  return e ? e.code : null;
}

/** แปลงข้อมูลสินค้าจาก API/ไฟล์สำรองเป็นรูปแบบที่หน้า Studio ใช้ */
function shapeWebProducts(items) {
  return items.map(p => ({
    id: p.id, name: p.name, slug: p.slug, price: p.price, stock: p.stock,
    sku: p.sku, category: p.category?.name || p.category || '', imageUrl: p.imageUrl,
    images: p.images || [], tags: p.tags || [], tracklist: p.tracklist || [],
    description: p.description || '', specs: p.specs || null,
    imgSlug: imageSlugFromUrl(p.imageUrl),
  }));
}

function loadLocalWebProducts() {
  try {
    // อ่านสดทุกครั้ง — require() จะ cache ทำให้ไม่เห็นผลหลัง sync-products-json
    return shapeWebProducts(JSON.parse(fs.readFileSync(path.join(ROOT, 'products.json'), 'utf8')));
  } catch { return []; }
}

/** ใช้ฐานข้อมูลจริงเป็นหลัก เพื่อให้ Studio ไม่แสดง products.json ชุดเก่าหลังเพิ่งแก้รูป */
async function loadLiveWebProducts() {
  try {
    const result = await api(`/products?admin=1&limit=100&_=${Date.now()}`);
    return shapeWebProducts(Array.isArray(result) ? result : (result.data || []));
  } catch (e) {
    console.log(`⚠ โหลดสินค้าสดไม่ได้ ใช้ products.json สำรอง: ${String(e.message).slice(0, 120)}`);
    return loadLocalWebProducts();
  }
}

/** สินค้าฝั่ง marketplace (catalog + ราคา/สต็อกจาก listings) */
function loadProducts() {
  const catalog = loadCatalog();
  const listFile = path.join(OUT_DIR, 'marketplace-listings.xlsx');
  const meta = {};
  if (fs.existsSync(listFile)) {
    const wb = XLSX.read(fs.readFileSync(listFile), { type: 'buffer' });
    for (const r of XLSX.utils.sheet_to_json(wb.Sheets['TikTok Shop'] || {}, { defval: '' })) {
      meta[String(r.Code).padStart(2, '0')] = { price: r['ราคา'], stock: r['สต็อก'], sku: r['SKU'], note: r['หมายเหตุ'] };
    }
  }
  return catalog.map(p => ({ code: p.code, title: p.title, slug: p.slug || '', dirName: p.dirName || '', images: p.images, count: p.images.length, ...(meta[p.code] || {}) }));
}

function nasFolders() {
  try {
    return fs.readdirSync(NAS_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => {
      let n = 0;
      try { n = fs.readdirSync(path.join(NAS_DIR, d.name)).filter(f => /\.(jpe?g|png|webp|avif)$/i.test(f)).length; } catch { }
      let modifiedAt = 0;
      try { modifiedAt = fs.statSync(path.join(NAS_DIR, d.name)).mtimeMs; } catch { }
      return { name: d.name, count: n, modifiedAt };
    }).sort((a, b) => b.modifiedAt - a.modifiedAt || a.name.localeCompare(b.name, 'th'));
  } catch { return null; }   // null = เข้าถึง NAS ไม่ได้
}

function nextCode() {
  const fromNas = (nasFolders() || []).map(f => parseInt((f.name.match(/^(\d+)/) || [])[1] || '0', 10));
  const fromCat = loadCatalog().map(p => parseInt(p.code, 10) || 0);
  return String(Math.max(0, ...fromNas, ...fromCat) + 1).padStart(2, '0');
}

function runScript(script, args = []) {
  return execFileSync(process.execPath, [path.join(__dirname, script), ...args], { cwd: ROOT, stdio: 'pipe' }).toString();
}

function runCmd(cmd, args, opts = {}) {
  // ห้ามใช้ shell:true — บน Windows มันเอา args มาต่อสตริงโดยไม่ escape
  // ข้อความ commit ที่มีช่องว่าง (ชื่อสินค้าไทย) เลยแตกเป็นหลาย pathspec แล้ว git ล้ม
  // npm/npx บน Windows เป็น .cmd → เรียกชื่อเต็มแทนการพึ่ง shell
  // Node 20+ บน Windows ไม่ยอม spawn ไฟล์ .cmd ตรง ๆ อีกแล้ว (spawnSync npm.cmd EINVAL)
  // → เรียก npm-cli.js ด้วย node แทน ได้ทั้งความปลอดภัยของ args และไม่ต้องพึ่ง shell
  if (process.platform === 'win32' && /^(npm|npx)$/.test(cmd)) {
    const cli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', cmd === 'npx' ? 'npx-cli.js' : 'npm-cli.js');
    if (fs.existsSync(cli)) return execFileSync(process.execPath, [cli, ...args], { cwd: ROOT, stdio: 'pipe', shell: false, ...opts }).toString();
  }
  const exe = process.platform === 'win32' && /^(npm|npx|yarn|pnpm)$/.test(cmd) ? `${cmd}.cmd` : cmd;
  return execFileSync(exe, args, { cwd: ROOT, stdio: 'pipe', shell: false, ...opts }).toString();
}

// ── build + git ──────────────────────────────────────────────────────────────
/** npm run build — inline products/categories/jsonld + sitemap + hash cache-busting */
function runBuild() {
  runCmd('npm', ['run', 'build']);
}

/**
 * commit + push (user อนุญาต auto push ขึ้น main แล้ว — ดู CLAUDE.md §9)
 * ต้อง push ก่อนที่ DB จะชี้มาที่รูปใหม่ ไม่งั้น production 404
 */
function gitPush(message, newPaths = []) {
  try {
    // -u = ไฟล์ที่ track อยู่แล้วและถูกแก้ (html/css/products.json/sitemap ที่ build แตะ)
    runCmd('git', ['add', '-u']);
    // path เพิ่มเติมสำหรับไฟล์ใหม่ที่ยังไม่ถูก track เช่นโฟลเดอร์รูปเว็บชุดใหม่
    // (marketplace-images/ · templates/ · qr/ อยู่ใน .gitignore — ห้ามใส่ ไม่งั้น git add ล้ม)
    for (const p of newPaths) {
      try { runCmd('git', ['add', '--', p]); } catch { }
    }
    const staged = runCmd('git', ['diff', '--cached', '--name-only']).trim();
    if (!staged) return { pushed: false, reason: 'ไม่มีไฟล์เปลี่ยน' };
    const files = staged.split('\n');
    runCmd('git', ['commit', '-m', message]);
    runCmd('git', ['push']);
    return { pushed: true, count: files.length, files: files.slice(0, 8) };
  } catch (e) {
    return { pushed: false, reason: (e.stderr ? String(e.stderr) : e.message).slice(0, 300) };
  }
}

// ── xlsx แพลตฟอร์ม ───────────────────────────────────────────────────────────
function genFile(platform, code) {
  code = String(code).padStart(2, '0');
  if (platform === 'shopee') { runScript('fill-shopee-template.js', ['--apply', '--code', code]); return path.join(OUT_DIR, `shopee-upload-${code}.xlsx`); }
  if (platform === 'tiktok') { runScript('fill-tiktok-template.js', ['--apply', '--code', code]); return path.join(OUT_DIR, `tiktok-upload-${code}.xlsx`); }
  if (platform === 'lazada') {
    const wb0 = XLSX.read(fs.readFileSync(path.join(OUT_DIR, 'marketplace-listings.xlsx')), { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(wb0.Sheets['Lazada'], { header: 1, defval: '' });
    const hit = rows.filter((r, i) => i === 0 || String(r[0]).padStart(2, '0') === code);
    if (hit.length < 2) throw new Error(`ไม่พบ code ${code} ในชีต Lazada`);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(hit);
    ws['!cols'] = [6, 60, 50, 80, 30, 8, 6, 10, 12, 10, 5, 5, 5, ...Array(9).fill(45), 8, 30].map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, 'Lazada');
    const out = path.join(OUT_DIR, `lazada-upload-${code}.xlsx`);
    XLSX.writeFile(wb, out, { bookType: 'xlsx' });
    return out;
  }
  throw new Error('platform ไม่ถูกต้อง');
}

/** สร้าง xlsx ครบทุกแพลตฟอร์มรวดเดียว — คืนรายการที่สำเร็จ/พลาด */
function genAll(code) {
  // ขั้นนี้ล้ม = xlsx ได้ข้อมูลเก่าของสินค้าตัวอื่น ห้ามกลืน error เงียบ ๆ
  try { runScript('generate-marketplace-listings.js', ['--apply']); }
  catch (e) { log('⚠ สร้าง marketplace-listings ไม่สำเร็จ: ' + String(e.stderr || e.message).slice(0, 300)); }
  const out = [];
  for (const platform of ['shopee', 'tiktok', 'lazada']) {
    try { out.push({ platform, file: path.basename(genFile(platform, code)), ok: true }); }
    catch (e) { out.push({ platform, ok: false, error: (e.stderr ? String(e.stderr) : e.message).slice(0, 200) }); }
  }
  return out;
}

// ── QR: คลังเก็บ + สร้าง ─────────────────────────────────────────────────────
const QR_DIR = path.join(ROOT, 'qr');
const QR_REG = path.join(QR_DIR, 'qr-registry.json');
const loadQrReg = () => { try { return JSON.parse(fs.readFileSync(QR_REG, 'utf8')); } catch { return []; } };
const saveQrReg = (items) => { fs.mkdirSync(QR_DIR, { recursive: true }); fs.writeFileSync(QR_REG, JSON.stringify(items, null, 2), 'utf8'); };

function uploadToR2(localFile, remoteKey) {
  const out = runScript('upload-r2-file.js', [localFile, remoteKey, '--force']);
  const m = out.match(/https:\/\/\S+/);
  if (!m) throw new Error('อัป R2 ไม่สำเร็จ: ' + out.slice(0, 300));
  return m[0];
}

async function makeQr({ name, url }) {
  const safe = String(name || 'qr').trim().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60) || 'qr';
  const file = `qr-${safe}.png`;
  fs.mkdirSync(QR_DIR, { recursive: true });
  await QRCode.toFile(path.join(QR_DIR, file), url, {
    errorCorrectionLevel: 'H', width: 1200, margin: 3,
    color: { dark: '#000000', light: '#FFFFFF' },
  });
  const items = loadQrReg().filter(i => i.file !== file);
  items.unshift({ name: String(name || safe), url, file, createdAt: new Date().toISOString() });
  saveQrReg(items);
  return { name: String(name || safe), url, file };
}

// ── API เว็บจริง ─────────────────────────────────────────────────────────────
async function api(pathname, opts = {}) {
  const r = await fetch(API_BASE + pathname, {
    ...opts,
    headers: {
      'content-type': 'application/json',
      ...(ADMIN_TOKEN ? { authorization: `Bearer ${ADMIN_TOKEN}` } : {}),
      ...(ADMIN_PW ? { 'x-admin-password': ADMIN_PW } : {}),
      ...(opts.headers || {}),
    },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `${r.status} ${r.statusText}`);
  return body;
}

function readBody(req, limit = 120 * 1024 * 1024) {
  return new Promise((ok, no) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { no(new Error('ไฟล์ใหญ่เกินไป')); req.destroy(); } chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', no);
  });
}

// ── NAS ─────────────────────────────────────────────────────────────────────
const nasReady = () => { try { return fs.existsSync(NAS_DIR); } catch { return false; } };

/**
 * เก็บต้นฉบับลง NAS ถ้าไดรฟ์ต่ออยู่ — ต่อไม่ได้ก็ไม่ล้ม (ต้นฉบับขึ้น R2 อยู่แล้ว)
 * @returns {string|null} ชื่อโฟลเดอร์ NAS ที่เขียนได้
 */
function saveToNas(folderName, files, log) {
  if (!nasReady()) { log('⚠ NAS ไม่ได้ต่อ — ข้ามการเก็บลง NAS (ต้นฉบับยังขึ้น R2 ครบ)'); return null; }
  try {
    const dir = path.join(NAS_DIR, folderName);
    fs.mkdirSync(dir, { recursive: true });
    const written = new Set();
    files.forEach((f, i) => {
      const ext = (path.extname(f.name) || '.jpg').toLowerCase();
      const name = `หลัก_${String(i + 1).padStart(2, '0')}${ext}`;
      fs.writeFileSync(path.join(dir, name), f.body);
      written.add(name);
    });
    // รูปเก่าที่เกินจำนวนใหม่ต้องลบ (ลบรูปทิ้งแล้ว หลัก_05 ค้าง = รอบหน้าอ่านกลับมาใหม่)
    // แตะเฉพาะไฟล์รูป — รายชื่อเพลง.txt ในโฟลเดอร์เดียวกันต้องอยู่ครบ
    for (const f of fs.readdirSync(dir)) {
      if (/\.(jpe?g|png|webp|avif|tiff?|bmp)$/i.test(f) && !written.has(f)) fs.unlinkSync(path.join(dir, f));
    }
    log(`✔ เก็บต้นฉบับลง NAS: ${folderName} (${files.length} รูป)`);
    return folderName;
  } catch (e) {
    log('⚠ เขียน NAS ไม่สำเร็จ: ' + String(e.message).slice(0, 120));
    return null;
  }
}

// ── server ───────────────────────────────────────────────────────────────────
const studioServer = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const json = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
  const logs = [];
  const log = (m) => { logs.push(m); console.log('  ' + m); };

  try {
    if (await tiktokAdsLive.handle(req, res, url)) return; // /ads-live/* : คุมแคมเปญ TikTok (เฉพาะ localhost)
    if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
    if (url.pathname === '/studio.js') { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' }); return res.end(CLIENT_JS); } // no-cache: รีสตาร์ท Studio แล้วเบราว์เซอร์ต้องได้โค้ดใหม่

    if (url.pathname === '/api/meta') {
      return json(200, {
        folders: nasFolders(), categories: CATEGORIES, nextCode: nextCode(),
        loggedIn: isAuthed(), nas: NAS_DIR, apiBase: API_BASE,
      });
    }
    if (url.pathname === '/api/nas-preview' && req.method === 'GET') {
      const preview = previewNasImages(NAS_DIR, url.searchParams.get('folder'));
      return json(200, { folder: preview.folder, total: preview.total, files: preview.files });
    }
    if (url.pathname === '/api/nas-image' && req.method === 'GET') {
      const folder = url.searchParams.get('folder');
      const file = String(url.searchParams.get('file') || '');
      const preview = previewNasImages(NAS_DIR, folder);
      if (!file || path.basename(file) !== file || !preview.files.includes(file)) {
        throw new Error('ไฟล์รูปไม่อยู่ใน 9 รูปแรกของโฟลเดอร์นี้');
      }
      const imageFile = path.join(resolveNasFolder(NAS_DIR, folder), file);
      const ext = path.extname(imageFile).toLowerCase();
      const contentType = ext === '.avif' ? 'image/avif'
        : ext === '.webp' ? 'image/webp'
          : ext === '.png' ? 'image/png' : 'image/jpeg';
      res.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-store' });
      return res.end(fs.readFileSync(imageFile));
    }
    if (url.pathname === '/api/nas-tracklist' && req.method === 'GET') {
      return json(200, readNasTracklist(url.searchParams.get('sku')));
    }
    if (url.pathname === '/api/products') return json(200, loadProducts());
    if (url.pathname === '/api/web-products') return json(200, await loadLiveWebProducts());
    if (url.pathname === '/api/drafts' && req.method === 'GET') {
      return json(200, { drafts: scanDrafts(NAS_DIR, await loadLiveWebProducts()) });
    }
    if (url.pathname === '/api/ads') return json(200, tiktokAds.latestReport());
    if (url.pathname === '/api/ads-refresh' && req.method === 'POST') {
      let b = ''; for await (const c of req) b += c;
      try { await tiktokAds.refresh((JSON.parse(b || '{}')).days); return json(200, { ok: true }); }
      catch (e) { return json(200, { error: e.message }); }
    }
    if (url.pathname === '/api/finance-files') return json(200, financeFiles.summary(url.searchParams)); // สรุปการเงินจากไฟล์ export TikTok
    if (url.pathname === '/api/product-costs') return json(200, await productCosts.summary(url.searchParams)); // แท็บ ต้นทุนสินค้า (อ่านอย่างเดียว)
    if (url.pathname === '/api/finance') return json(200, await finance.summary(url.searchParams)); // แท็บ สรุปการเงิน (อ่านอย่างเดียว)
    if (url.pathname === '/api/auth-status') return json(200, { loggedIn: isAuthed() });
    if (url.pathname === '/api/qr-list') return json(200, loadQrReg());

    // วิจัยศิลปินด้วย claude CLI (ใช้ Max quota ของ user — ไม่ยิง Anthropic API)
    // รับเป็นรายชื่อเพลงดิบ → ใช้ extractArtists เดียวกับ seo.js แล้ววิจัยทุกชื่อที่ไม่ติด cache
    if (url.pathname === '/api/ai-research' && req.method === 'POST') {
      const { extractArtists } = require('./lib/seo');
      const { researchArtists } = require('./lib/ai-artist-spawn');
      const b = JSON.parse(await readBody(req));
      // วิจัยเฉพาะชื่อที่ extract จากรายชื่อเพลงเท่านั้น: ชื่อสั้นอาจเป็นคำค้นหรือชื่อสินค้า
      // เช่น "เพลงใต้" / "หัวแปลง OTG" ไม่ใช่ศิลปิน และไม่ควรส่งให้ agent เดา
      const names = [...new Set(b.tracklist ? extractArtists(b.tracklist, 15) : (b.artists || []))];
      if (!names.length) return json(200, { ok: [], skipped: [], errors: [], msg: 'ยังไม่พบชื่อศิลปินจากรายชื่อเพลง' });
      log(`⏳ วิจัย ${names.length} ชื่อ: ${names.join(', ')}`);
      const out = require('./lib/ai-artist-spawn').researchArtists(names.slice(0, 10), { force: !!b.force });
      return json(200, out);
    }

    if (url.pathname === '/api/login' && req.method === 'POST') {
      const { email, password } = JSON.parse(await readBody(req));

      // 1) อีเมล + รหัสผ่าน (ใช้ได้เฉพาะบัญชีที่ตั้งรหัสไว้ ไม่ใช่บัญชี Google ล้วน)
      let jwtErr = null;
      if (email) {
        try {
          const out = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
          if (out.user?.role !== 'ADMIN') throw new Error('บัญชีนี้ไม่ใช่แอดมิน');
          ADMIN_TOKEN = out.token;
          console.log(`✔ login แอดมิน: ${out.user.email}`);
          return json(200, { ok: true, via: 'jwt' });
        } catch (e) { jwtErr = e; }
      }

      // 2) ตกมาที่ ADMIN_PASSWORD — ยิงเส้นที่ต้องเป็นแอดมินเพื่อพิสูจน์ว่ารหัสถูก
      const prev = ADMIN_PW;
      ADMIN_PW = password;
      try {
        await api('/orders?limit=1');
        console.log('✔ login แอดมิน: ผ่าน ADMIN_PASSWORD');
        return json(200, { ok: true, via: 'admin-password' });
      } catch (e) {
        ADMIN_PW = prev;
        throw new Error(jwtErr ? `${jwtErr.message} · รหัสแอดมินก็ไม่ผ่าน (${e.message})` : e.message);
      }
    }

    // ── SEO อย่างเดียว (เร็ว ไม่แตะรูป) — ใช้ทั้งตอนลงใหม่และตอนแก้ไข ──
    if (url.pathname === '/api/seo' && req.method === 'POST') {
      const b = JSON.parse(await readBody(req));
      const seo = buildSeo({
        shortName: b.shortName, tracklist: b.tracklist || [],
        capacity: b.capacity, price: b.price, categoryName: b.categoryName,
      });
      const others = (await loadLiveWebProducts()).filter(p => p.id !== b.excludeId);
      return json(200, { ...seo, issues: validateSeo(seo, others) });
    }

    // ── ลงสินค้าใหม่: เตรียมรูป + SEO → คืน draft ──
    if (url.pathname === '/api/new-product' && req.method === 'POST') {
      const b = JSON.parse(await readBody(req));
      const shortName = String(b.name || '').trim().replace(/[\\/:*?"<>|]/g, '');
      if (!shortName) throw new Error('ไม่มีชื่อสินค้า');
      // เช็คสิทธิ์ตั้งแต่ต้น — ไม่งั้นทำรูป/อัป R2 เสร็จหมดแล้วค่อยไปตายตอนเขียน DB
      // ทิ้งโฟลเดอร์รูปค้างไว้ รอบหน้าชื่อเลยกลายเป็น -2 -3 -4
      if (!isAuthed()) throw new Error('ยังไม่ได้เข้าสู่ระบบแอดมิน — ล็อกอินก่อนเริ่มเตรียมรูป');

      const tracklist = Array.isArray(b.tracklist) ? b.tracklist : [];
      let seo = buildSeo({ shortName, tracklist, capacity: b.capacity || '4GB', price: b.price || 279, categoryName: b.categoryName });
      if (b.seoMode === 'hermes') {
        log('⏳ ให้ Hermes Agent เขียนชื่อ, meta และคีย์เวิร์ดจากข้อมูลสินค้าที่ตรวจสอบได้…');
        const agentDraft = runHermesSeo({
          shortName,
          categoryName: seo.categoryName,
          capacity: b.capacity || '4GB',
          price: b.price || 279,
          tracklist,
          artists: seo.artists,
          contentType: seo.categoryName === 'อุปกรณ์เสริม' ? 'accessory' : 'audio',
        });
        seo = { ...seo, ...agentDraft };
      }
      const slug = uniqueImageSlug(seo.imageSlug, webImg.listWebDirs());

      let code, folderName, sources = null, srcDir = null;
      if (b.folder) {                       // ต้นฉบับอยู่บน NAS อยู่แล้ว
        folderName = b.folder;
        code = (folderName.match(/^(\d+)/) || [])[1];
        if (!code) throw new Error('ชื่อโฟลเดอร์ต้องขึ้นต้นด้วยเลข เช่น "57-ชื่อสินค้า"');
        code = code.padStart(2, '0');
        srcDir = path.join(NAS_DIR, folderName);
        if (!fs.existsSync(srcDir)) throw new Error(`เปิดโฟลเดอร์ไม่ได้: ${srcDir} (NAS ต่ออยู่ไหม)`);
      } else {                              // อัปโหลดผ่านเว็บ — ใช้ได้แม้ NAS ไม่ต่อ
        if (!Array.isArray(b.images) || !b.images.length) throw new Error('ไม่มีรูป');
        code = nextCode();
        folderName = `${code}-${shortName}`;
        sources = b.images.slice(0, 9).map(im => ({ name: im.name || 'image.jpg', body: Buffer.from(im.data, 'base64') }));
        saveToNas(folderName, sources, log);
      }

      if (tracklist.length && nasReady()) {
        try { fs.writeFileSync(path.join(NAS_DIR, folderName, 'รายชื่อเพลง.txt'), tracklist.join('\r\n'), 'utf8'); } catch { }
      }

      assertCodeFree(code, slug, seo.name);

      log('⏳ ต้นฉบับ → R2 · รูปกลาง 1200 → R2 · รูปเว็บ webp+avif …');
      const img = await processProductImages({ code, slug, title: seo.name, srcDir, sources, dirName: folderName, log });

      return json(200, {
        ...seo, code, folderName, tracklist, slugBase: seo.slug,
        sku: buildSku({ categoryName: seo.categoryName, capacity: seo.capacity, no: code }),
        images: img.web, r2Images: img.mid, originals: img.originals, imgSlug: slug,
        issues: validateSeo(seo, await loadLiveWebProducts()), logs,
      });
    }

    // ── ยืนยันลงเว็บ ──
    if (url.pathname === '/api/publish' && req.method === 'POST') {
      // isAuthed() ไม่ใช่ ADMIN_TOKEN — ล็อกอินด้วย ADMIN_PASSWORD ก็ยิง API ได้ (ดู api() ส่ง x-admin-password)
      if (!isAuthed()) throw new Error('ยังไม่ได้เข้าสู่ระบบแอดมิน');
      const b = JSON.parse(await readBody(req));

      // 1) push รูปเว็บขึ้น production ก่อน — DB ชี้มาก่อนไฟล์ขึ้น = รูป 404
      log('⏳ build + push รูปขึ้น production…');
      runBuild();
      const g1 = gitPush(`feat(product): รูปสินค้าใหม่ ${b.imgSlug}`, ['images/products']);
      log(g1.pushed ? `✔ push รูปแล้ว (${g1.count} ไฟล์)` : `⚠ ไม่ได้ push: ${g1.reason}`);

      // 2) สร้างสินค้าใน DB
      const product = await api('/products', {
        method: 'POST',
        body: JSON.stringify({
          name: b.name, price: b.price, stock: b.stock ?? 100, categoryName: b.categoryName,
          imageUrl: b.images[0], images: b.images, brand: 'btmusicdrive',
          // SKU สื่อหมวด+ความจุ+เลขชุด NAS (= b.code ที่มาจากเลขหน้าโฟลเดอร์) ดู scripts/lib/sku.js
          sku: buildSku({ categoryName: b.categoryName, capacity: b.capacity, no: b.code }),
          tags: b.tags, tracklist: b.tracklist, specs: b.specs || { capacity: b.capacity },
          description: b.description, slug: b.slug || slugify(b.name),
        }),
      });
      log(`🎉 ลงเว็บสำเร็จ: ${product.name}`);

      // 3) sync products.json → build → push (สินค้าใหม่เข้า sitemap/JSON-LD/fallback)
      try { runScript('sync-products-json.js'); log('✔ sync products.json'); }
      catch (e) { log('⚠ sync products.json ไม่สำเร็จ: ' + String(e.stderr || e.message).slice(0, 300)); }
      try {
        runBuild();
        const g2 = gitPush(`feat(product): ${product.name}`);
        log(g2.pushed ? `✔ push products.json + sitemap แล้ว (${g2.count} ไฟล์)` : `⚠ ไม่ได้ push: ${g2.reason}`);
      } catch (e) { log('⚠ build ไม่สำเร็จ: ' + String(e.message).slice(0, 150)); }

      // 4) QR รายชื่อเพลง — หน้าเว็บบน R2 + QR พร้อมพิมพ์ (URL ผูกกับ code ยิงซ้ำทับได้)
      let qr = null;
      if (Array.isArray(b.tracklist) && b.tracklist.length) {
        try {
          qr = await makeTracklistQr({ code: b.code, name: product.name, tracklist: b.tracklist, sku: product.sku, slug: product.slug });
          log(`✔ QR รายชื่อเพลง: qr/${qr.file}`);
        } catch (e) { log('⚠ สร้าง QR รายชื่อเพลงไม่สำเร็จ: ' + String(e.message).slice(0, 150)); }
      }

      // 5) xlsx ทุกแพลตฟอร์ม พร้อมดาวน์โหลด
      const files = genAll(b.code);
      log(`✔ สร้าง xlsx: ${files.filter(f => f.ok).map(f => f.platform).join(', ') || '—'}`);

      return json(200, {
        ok: true, slug: product.slug, id: product.id,
        url: `https://btmusicdrive.com/product/${product.slug}`, files, qr, logs,
      });
    }

    // ── จัดการรูปสินค้าเดิม: เพิ่ม / ลบ / สลับลำดับ ในครั้งเดียว ──
    // ดึงต้นฉบับเดิมจาก R2 (หรือ NAS ถ้าต่ออยู่) → คัด+เรียงตาม keep → ต่อรูปใหม่ →
    // ทำรูปใหม่ครบ 3 ชั้น แล้ว push รูปก่อน ค่อย PATCH images ใน DB (DB ชี้มาก่อนไฟล์ขึ้น = รูป 404)
    if (url.pathname === '/api/add-images' && req.method === 'POST') {
      if (!isAuthed()) throw new Error('ยังไม่ได้เข้าสู่ระบบแอดมิน — ล็อกอินก่อนเพิ่มรูป');
      const b = JSON.parse(await readBody(req));
      if (!b.id) throw new Error('ไม่มี id สินค้า');
      const slug = b.imgSlug;
      if (!slug) throw new Error('ไม่รู้โฟลเดอร์รูปของสินค้านี้');
      // ไม่มีชุดรูป marketplace แต่เลือกโฟลเดอร์ NAS ไว้ → ทำเฉพาะรูปเว็บจากโฟลเดอร์นั้น (แบบเดียวกับ "ใช้ 9 รูปแรก")
      // ไม่เขียนไฟล์กลับลง NAS — ไม่แตะชื่อไฟล์ในโฟลเดอร์ของผู้ใช้
      if (!b.code && !codeForSlug(slug) && b.nasFolder) {
        const srcDir = resolveNasFolder(NAS_DIR, b.nasFolder);
        const old = webImg.listSourceImages(srcDir).slice(0, 9).map(f => fs.readFileSync(f));
        log(`✔ ต้นฉบับเดิมจาก NAS ${b.nasFolder} ${old.length} ใบ`);
        const incomingBufs = (Array.isArray(b.images) ? b.images : []).map(im => Buffer.from(im.data, 'base64'));
        let kept = old;
        const shown = Number(b.existingCount);
        if (Array.isArray(b.keep) && shown === old.length) {
          const valid = b.keep.map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < old.length);
          if (new Set(valid).size !== valid.length) throw new Error('ลำดับรูปซ้ำกัน — รีเฟรชหน้าแล้วลองใหม่');
          kept = valid.map(i => old[i]);
        } else if (Array.isArray(b.keep)) {
          log(`⚠ โฟลเดอร์มี ${old.length} ใบ ไม่ตรงกับ ${shown} ใบบนเว็บ — ใช้ลำดับตามโฟลเดอร์ แล้วแทรกรูปใหม่`);
        }
        const bufs = kept.slice();
        const newAt = Array.isArray(b.newAt) && b.newAt.length === incomingBufs.length ? b.newAt.map(Number) : null;
        incomingBufs.forEach((buf, i) => {
          const at = newAt && Number.isInteger(newAt[i]) ? Math.min(Math.max(newAt[i], 0), bufs.length) : bufs.length;
          bufs.splice(at, 0, buf);
        });
        if (!bufs.length) throw new Error('ต้องเหลือรูปอย่างน้อย 1 ใบ');
        log('⏳ ไม่ได้เลือกชุดรูป marketplace — ทำเฉพาะรูปเว็บ (webp+avif) และอัป R2…');
        const built = await webImg.buildWebImages({ buffers: bufs, slug });
        const plan = r2WebImg.planProductWebImages({ slug, imageUrl: built.urls[0], images: built.urls }, ROOT);
        await r2.putMany(plan.uploads);
        const web = plan.product.images;
        log(`✔ รูปเว็บ ${web.length} ใบขึ้น R2 → web/products/${slug}/`);
        await api(`/products/${b.id}`, { method: 'PATCH', body: JSON.stringify({ images: web, imageUrl: web[0] }) });
        log(`✔ อัปเดตรูปในฐานข้อมูล (${web.length} ใบ)`);
        try { runScript('sync-products-json.js'); log('✔ sync products.json'); }
        catch (e) { log('⚠ sync products.json ไม่สำเร็จ: ' + String(e.stderr || e.message).slice(0, 300)); }
        try {
          runBuild();
          const g = gitPush(`feat(images): จัดรูป ${slug} (${web.length} ใบ)`, ['images/products']);
          log(g.pushed ? `✔ push รูปและข้อมูลแล้ว (${g.count} ไฟล์)` : `⚠ ไม่ได้ push: ${g.reason}`);
        } catch (e) { log('⚠ build ไม่สำเร็จ: ' + String(e.message).slice(0, 150)); }
        return json(200, { ok: true, images: web, logs });
      }
      // เดาเลขชุดรูปจาก catalog ให้เอง ถ้าหน้าเว็บไม่ได้ส่งมา
      const code = String(b.code || codeForSlug(slug) || '').padStart(2, '0');
      if (!/^\d{2,}$/.test(code)) throw new Error('ไม่รู้เลขชุดรูป marketplace ของสินค้านี้ — เลือกจากรายการด้านล่างก่อน');
      assertCodeFree(code, slug, b.name);
      const incoming = (Array.isArray(b.images) ? b.images : [])
        .map(im => ({ name: im.name || 'image.jpg', body: Buffer.from(im.data, 'base64') }));

      // ต้นฉบับเดิม 3 ทาง เรียงตามความ "ดิบ" ของไฟล์:
      //   NAS → R2 originals/ → R2 รูปกลาง products/<code>/ (สินค้าเก่าที่ลงก่อนมีชั้น originals)
      // ทางที่ 3 ไม่ใช่ชุดต้นฉบับจริง → ห้าม prune ไม่งั้นรูปกลางที่ลิสต์ marketplace ใช้อยู่จะถูกลบ
      let old = [];
      let fullSet = true;
      const nasDir = b.folder && nasReady() ? path.join(NAS_DIR, b.folder) : null;
      if (nasDir && fs.existsSync(nasDir)) {
        old = webImg.listSourceImages(nasDir).map(f => ({ name: path.basename(f), body: fs.readFileSync(f) }));
        log(`✔ ต้นฉบับเดิมจาก NAS ${old.length} ใบ`);
      } else {
        old = await fetchOriginals(code);
        if (old.length) {
          log(`✔ ดึงต้นฉบับเดิมจาก R2 ${old.length} ใบ`);
        } else {
          old = await fetchMids(code);
          fullSet = false;
          log(old.length
            ? `⚠ ไม่มีต้นฉบับบน R2 — กู้จากรูปกลาง products/${code}/ ${old.length} ใบแทน (คุณภาพพอทำรูปเว็บ)`
            : `⚠ ไม่พบรูปเดิมที่ไหนเลย — จะได้เฉพาะรูปใหม่ที่อัป`);
        }
      }

      // กันเคสร้ายสุด: หาของเดิมไม่เจอเลยทั้งที่สินค้ามีรูปอยู่บนเว็บ
      // ถ้าปล่อยผ่าน รูปเดิมจะถูกแทนที่ด้วยรูปใหม่ที่เพิ่งอัปทั้งชุด
      if (!old.length && Number(b.existingCount) > 0) {
        throw new Error(`หารูปเดิมของ code ${code} ไม่เจอเลย (ทั้ง NAS, originals/ และ products/${code}/)
ทำต่อจะเอารูปที่เพิ่งอัปไปแทนรูปเดิมทั้งหมด — ถ้าตั้งใจเช่นนั้นให้ต่อ NAS ก่อน หรือเลือก code ให้ถูกตัว`);
      }

      // keep = index ของรูปเดิมที่เก็บไว้ เรียงตามลำดับใหม่ที่ผู้ใช้ลากไว้ (ไม่ส่งมา = เก็บทั้งหมดตามเดิม)
      //
      // ใช้ keep ได้ต่อเมื่อชุดที่กู้มา "จำนวนตรงกับ" ที่หน้าเว็บเห็นอยู่เท่านั้น
      // สินค้าเก่าที่เคยอัปผ่านหน้า admin เว็บมีรูป 4 ใบ แต่บน R2 มีรูปกลาง 9 ใบ (คนละชุดกัน)
      // ถ้าเอา index จากหน้าเว็บไปคัดชุด 9 ใบ รูปที่เกินมาจะหายเงียบ ๆ ทั้งที่ผู้ใช้อยากได้
      const shown = Number(b.existingCount);
      let kept = old;
      if (Array.isArray(b.keep) && Number.isInteger(shown) && shown === old.length) {
        const valid = b.keep.map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < old.length);
        if (new Set(valid).size !== valid.length) throw new Error('ลำดับรูปซ้ำกัน — รีเฟรชหน้าแล้วลองใหม่');
        kept = valid.map(i => old[i]);
        const dropped = old.length - kept.length;
        if (dropped > 0) log(`✔ ลบรูปเดิมออก ${dropped} ใบ · เหลือ ${kept.length} ใบ`);
      } else if (Array.isArray(b.keep)) {
        log(`⚠ ชุดรูปที่กู้มาได้ ${old.length} ใบ ไม่ตรงกับ ${shown} ใบที่แสดงอยู่ — ข้ามการลบ/สลับรอบนี้`);
        log(`   ใช้ทั้ง ${old.length} ใบตามลำดับบน R2 ก่อน แล้วค่อยจัดลำดับ/ลบอีกรอบหลังรีเฟรชหน้า`);
      }
      // newAt = ตำแหน่งสุดท้ายของรูปใหม่แต่ละใบที่ผู้ใช้เลื่อนไว้ (ไม่ส่งมา = ต่อท้ายเหมือนเดิม)
      const sources = kept.slice();
      const newAt = Array.isArray(b.newAt) && b.newAt.length === incoming.length ? b.newAt.map(Number) : null;
      incoming.forEach((im, i) => {
        const at = newAt && Number.isInteger(newAt[i]) ? Math.min(Math.max(newAt[i], 0), sources.length) : sources.length;
        sources.splice(at, 0, im);
      });
      if (!sources.length) throw new Error('ต้องเหลือรูปอย่างน้อย 1 ใบ');
      if (sources.length > 9) log(`⚠ รวมแล้ว ${sources.length} ใบ — เก็บ 9 ใบแรก (เพดานของ Shopee/TikTok)`);
      log('⏳ ทำรูปใหม่ครบ 3 ชั้น (ต้นฉบับ R2 · รูปกลาง 1200 · รูปเว็บ webp+avif) …');
      const img = await processProductImages({ code, slug, title: b.name || slug, sources, dirName: b.folder, prune: fullSet, log });

      // เขียนต้นฉบับ "ทั้งชุด" ลง NAS ใหม่ ถ้าไดรฟ์ต่ออยู่ — ชื่อไฟล์ หลัก_NN ต้องเรียงตรงกับลำดับรูปเว็บ
      // (ส่ง incoming อย่างเดียวไม่ได้ จะทับ หลัก_01 ของเดิม)
      if (b.folder) saveToNas(b.folder, sources.slice(0, 9), log);

      runBuild();
      const g = gitPush(`feat(images): จัดรูป ${slug} (${img.web.length} ใบ)`, ['images/products']);
      log(g.pushed ? `✔ push รูปแล้ว (${g.count} ไฟล์)` : `⚠ ไม่ได้ push: ${g.reason} — อย่าเพิ่งเปิดหน้าสินค้า รูปจะ 404`);

      const out = await api(`/products/${b.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ images: img.web, imageUrl: img.web[0] }),
      });
      log(`✔ อัปเดตรูปในฐานข้อมูล: ${out.name || b.name} (${img.web.length} ใบ)`);

      try { runScript('sync-products-json.js'); log('✔ sync products.json'); }
      catch (e) { log('⚠ sync products.json ไม่สำเร็จ: ' + String(e.stderr || e.message).slice(0, 300)); }
      try {
        runBuild();
        const g2 = gitPush(`feat(images): products.json รูปใหม่ ${slug}`);
        log(g2.pushed ? `✔ push products.json แล้ว (${g2.count} ไฟล์)` : `⚠ ไม่ได้ push: ${g2.reason}`);
      } catch (e) { log('⚠ build ไม่สำเร็จ: ' + String(e.message).slice(0, 150)); }

      return json(200, { ok: true, images: img.web, mid: img.mid, logs });
    }

    // ── แทนรูปสินค้าด้วย 9 รูปแรกจากโฟลเดอร์ NAS ที่ผู้ใช้เลือก ──
    if (url.pathname === '/api/replace-images-from-nas' && req.method === 'POST') {
      if (!isAuthed()) throw new Error('ยังไม่ได้เข้าสู่ระบบแอดมิน');
      const b = JSON.parse(await readBody(req));
      const product = (await loadLiveWebProducts()).find(item => item.id === b.id);
      if (!product) throw new Error('ไม่พบสินค้าที่กำลังแก้ในฐานข้อมูลเว็บ');
      if (!product.imgSlug) throw new Error('สินค้านี้ไม่มีโฟลเดอร์รูปเว็บที่ระบุได้');

      const preview = previewNasImages(NAS_DIR, b.folder);
      if (!preview.files.length) throw new Error('โฟลเดอร์นี้ไม่มีไฟล์รูป');
      // เลขนำหน้าโฟลเดอร์ NAS คือลำดับคลังต้นฉบับ ไม่ใช่ code ชุดรูป marketplace
      // สองค่านี้อาจไม่ตรงกันได้ (เช่น NAS 12 → marketplace 14) จึงต้องกันการทับด้วย outputCode
      // ไม่รู้ code (สินค้าเก่าที่ catalog ไม่มี slug) → ทำเฉพาะรูปเว็บ ไม่แตะ products/<code>/ ที่ xlsx ใช้
      const rawCode = b.code || codeForSlug(product.imgSlug);
      const outputCode = rawCode ? String(rawCode).padStart(2, '0') : null;
      if (outputCode && !/^\d{2,}$/.test(outputCode)) throw new Error('code ชุดรูป marketplace ไม่ถูกต้อง');
      if (outputCode) {
        assertCodeFree(outputCode, product.imgSlug, product.name);
        assertCodeMatchesFolder(outputCode, preview.folder);
      }

      log(`✔ เลือก ${preview.files.length} รูปแรกจากทั้งหมด ${preview.total} รูป: ${preview.files.join(', ')}`);
      const srcDir = resolveNasFolder(NAS_DIR, preview.folder);
      let web;
      if (outputCode) {
        log('⏳ ทำรูปใหม่ครบ 3 ชั้นและอัป R2…');
        const img = await processProductImages({
          code: outputCode, slug: product.imgSlug, title: product.name,
          srcDir, dirName: preview.folder, prune: true, log,
        });
        web = img.web;
      } else {
        log('⏳ ไม่ได้เลือกชุดรูป marketplace — ทำเฉพาะรูปเว็บ (webp+avif) และอัป R2…');
        const built = await webImg.buildWebImages({ srcDir, slug: product.imgSlug });
        const plan = r2WebImg.planProductWebImages({ slug: product.imgSlug, imageUrl: built.urls[0], images: built.urls }, ROOT);
        await r2.putMany(plan.uploads);
        log(`✔ รูปเว็บ ${built.urls.length} ใบขึ้น R2 → web/products/${product.imgSlug}/`);
        web = plan.product.images;
      }

      await api(`/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ images: web, imageUrl: web[0] }),
      });
      const verified = await api(`/products/${product.id}`);
      if (String(verified.imageUrl || '').split('?')[0] !== web[0]) {
        throw new Error('อัปเดต DB แล้ว แต่ตรวจกลับพบว่า URL รูปใหม่ไม่ตรงกัน');
      }
      log(`✔ ตรวจแล้ว DB ใช้รูปใหม่ ${web.length} ใบ`);

      try { runScript('sync-products-json.js'); log('✔ sync products.json'); }
      catch (e) { log('⚠ sync products.json ไม่สำเร็จ: ' + String(e.stderr || e.message).slice(0, 300)); }
      try {
        runBuild();
        const pushed = gitPush(`feat(images): use first 9 NAS images for ${product.imgSlug}`, ['images/products']);
        log(pushed.pushed ? `✔ push รูปและข้อมูลแล้ว (${pushed.count} ไฟล์)` : `⚠ ไม่ได้ push: ${pushed.reason}`);
      } catch (e) { log('⚠ build ไม่สำเร็จ: ' + String(e.message).slice(0, 150)); }

      return json(200, {
        ok: true, images: web, files: preview.files, total: preview.total,
        url: `https://btmusicdrive.com/product/${product.slug}`, logs,
      });
    }

    // ── ซิงก์รูปในโฟลเดอร์เว็บเข้า DB ──
    // กู้กรณีทำรูปเสร็จแล้วแต่ขั้น build/push/DB ล้มกลางทาง (ไฟล์รูปมีครบแล้ว ไม่ต้องทำใหม่)
    if (url.pathname === '/api/sync-images' && req.method === 'POST') {
      if (!isAuthed()) throw new Error('ยังไม่ได้เข้าสู่ระบบแอดมิน');
      const b = JSON.parse(await readBody(req));
      if (!b.id || !b.imgSlug) throw new Error('ไม่มี id หรือโฟลเดอร์รูป');
      const urls = webImg.readWebUrls(b.imgSlug);
      if (!urls.length) throw new Error(`ไม่พบรูปใน images/products/${b.imgSlug}/`);
      log(`✔ เจอรูปในโฟลเดอร์ ${urls.length} ใบ`);

      runBuild();
      const g = gitPush(`feat(images): sync รูป ${b.imgSlug}`, ['images/products']);
      log(g.pushed ? `✔ push รูปแล้ว (${g.count} ไฟล์)` : `⚠ ไม่ได้ push: ${g.reason}`);

      const out = await api(`/products/${b.id}`, { method: 'PATCH', body: JSON.stringify({ images: urls, imageUrl: urls[0] }) });
      log(`✔ DB ชี้มาที่รูป ${urls.length} ใบแล้ว: ${out.name || b.id}`);

      try { runScript('sync-products-json.js'); log('✔ sync products.json'); }
      catch (e) { log('⚠ sync products.json ไม่สำเร็จ: ' + String(e.stderr || e.message).slice(0, 300)); }
      try {
        runBuild();
        const g2 = gitPush(`feat(images): products.json ${b.imgSlug}`);
        log(g2.pushed ? `✔ push products.json แล้ว (${g2.count} ไฟล์)` : `⚠ ไม่ได้ push: ${g2.reason}`);
      } catch (e) { log('⚠ build ไม่สำเร็จ: ' + String(e.message).slice(0, 150)); }

      return json(200, { ok: true, images: urls, logs });
    }

    // ── แก้ไขสินค้าเดิม ──
    if (url.pathname === '/api/update' && req.method === 'POST') {
      // isAuthed() ไม่ใช่ ADMIN_TOKEN — ล็อกอินด้วย ADMIN_PASSWORD ก็ยิง API ได้ (ดู api() ส่ง x-admin-password)
      if (!isAuthed()) throw new Error('ยังไม่ได้เข้าสู่ระบบแอดมิน');
      const b = JSON.parse(await readBody(req));
      if (!b.id) throw new Error('ไม่มี id สินค้า');

      const patch = {
        name: b.name, price: b.price, stock: b.stock, categoryName: b.categoryName,
        tags: b.tags, description: b.description, slug: b.slug,
      };
      if (b.specs) patch.specs = b.specs;
      if (Array.isArray(b.tracklist) && b.tracklist.length) patch.tracklist = b.tracklist;
      // Product Studio ส่งลำดับรูปมาโดยตรง; รูปแรกเป็นรูปปกสินค้า
      if (Array.isArray(b.images) && b.images.length) {
        patch.images = b.images;
        patch.imageUrl = b.imageUrl || b.images[0];
      }

      // เมื่อเปลี่ยนชื่อสินค้า ให้เปลี่ยนชื่อโฟลเดอร์/ไฟล์รูปตามอัตโนมัติ
      // (ไม่ต้องสร้าง SEO ก่อน) แล้ว push ก่อนค่อยชี้ DB มาที่ URL ใหม่
      const requestedImageSlug = imageSlug(b.name || 'product');
      if (b.renameImages && b.oldImgSlug && b.oldImgSlug !== requestedImageSlug) {
        const newSlug = uniqueImageSlug(requestedImageSlug, webImg.listWebDirs(), b.oldImgSlug);
        const r = webImg.renameWebImages(b.oldImgSlug, newSlug);
        log(`✔ เปลี่ยนชื่อรูป: ${b.oldImgSlug} → ${newSlug} (${r.urls.length} ใบ)`);
        // ถ้าสลับตำแหน่งรูปในหน้าสตูดิโอ ให้รักษาลำดับที่เลือกไว้หลัง rename ด้วย
        const oldPrefix = `/images/products/${b.oldImgSlug}/`;
        const newPrefix = `/images/products/${newSlug}/`;
        const reordered = Array.isArray(b.images) && b.images.length
          ? b.images.map((u) => String(u).replace(oldPrefix, newPrefix))
          : r.urls;
        patch.images = reordered;
        patch.imageUrl = reordered[0];
        runBuild();
        const g = gitPush(`refactor(images): rename ${b.oldImgSlug} → ${newSlug}`, ['images/products']);
        log(g.pushed ? '✔ push รูปชื่อใหม่แล้ว' : `⚠ ไม่ได้ push: ${g.reason} — อย่าเพิ่งเปิดหน้าสินค้า รูปจะ 404 จนกว่าจะ push`);
      }

      const out = await api(`/products/${b.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      log(`✔ อัปเดตสินค้า: ${out.name || b.name}`);

      try { runScript('sync-products-json.js'); log('✔ sync products.json'); }
      catch (e) { log('⚠ sync products.json ไม่สำเร็จ: ' + String(e.stderr || e.message).slice(0, 300)); }
      try {
        runBuild();
        const g = gitPush(`content(product): แก้ไข ${b.name}`);
        log(g.pushed ? `✔ push ข้อมูลใหม่แล้ว (${g.count} ไฟล์)` : `⚠ ไม่ได้ push: ${g.reason}`);
      } catch (e) { log('⚠ build ไม่สำเร็จ: ' + String(e.message).slice(0, 150)); }

      const files = b.code ? genAll(b.code) : [];
      return json(200, { ok: true, slug: out.slug || b.slug, url: `https://btmusicdrive.com/product/${out.slug || b.slug}`, files, logs });
    }

    // ── xlsx ──
    if (url.pathname === '/api/gen-all' && req.method === 'POST') {
      const b = JSON.parse(await readBody(req));
      return json(200, { files: genAll(String(b.code).padStart(2, '0')) });
    }

    // ติ๊กเลือกสินค้าเว็บหลายตัว → xlsx TikTok ไฟล์เดียว (ข้อมูลจาก DB + รูปกลาง mid/<slug>/ จาก reports/mid-images.json)
    if (url.pathname === '/api/tiktok-selected' && req.method === 'POST') {
      const b = JSON.parse(await readBody(req));
      const ids = new Set(Array.isArray(b.ids) ? b.ids.map(String) : []);
      if (!ids.size) return json(400, { error: 'ยังไม่ได้เลือกสินค้า' });
      const picked = (await loadLiveWebProducts()).filter(p => ids.has(String(p.id)));
      let mid = {};
      try { mid = JSON.parse(fs.readFileSync(path.join(ROOT, 'reports', 'mid-images.json'), 'utf8')); } catch { }
      const midBySlug = {};
      for (const v of Object.values(mid)) if (v && v.slug) midBySlug[v.slug] = v.images || [];
      const abs = (u) => /^https?:/.test(u) ? u : `https://btmusicdrive.com/${String(u).replace(/^\//, '')}`;
      const noMid = [];
      const items = picked.map(p => {
        let imgs = (mid[p.sku] && mid[p.sku].images) || midBySlug[p.slug];
        if (!imgs || !imgs.length) { noMid.push(p.name); imgs = (p.images.length ? p.images : [p.imageUrl]).filter(Boolean).map(abs); }
        const tags = (p.tags || []).slice(0, 6).map(t => '#' + String(t).replace(/[\s#]+/g, '')).filter(t => t.length > 1);
        const row = { Code: p.sku || p.slug, 'ชื่อสินค้า (SEO ≤255)': p.name, 'รายละเอียด': String(p.description || '').slice(0, 9500),
          Hashtags: tags.join(' '), 'ราคา': p.price, 'สต็อก': p.stock, SKU: p.sku || '' };
        ['ภาพปก', 'รูป 1', 'รูป 2', 'รูป 3', 'รูป 4', 'รูป 5', 'รูป 6', 'รูป 7', 'รูป 8'].forEach((k, i) => { row[k] = imgs[i] || ''; });
        return row;
      });
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
      const out = `tiktok-upload-selected-${stamp}.xlsx`;
      const tmp = path.join(OUT_DIR, `.tiktok-selected-${stamp}.json`);
      fs.mkdirSync(OUT_DIR, { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(items), 'utf8');
      try { runScript('fill-tiktok-template.js', ['--apply', '--items', tmp, '--out', out]); }
      catch (e) { return json(500, { error: String(e.stderr || e.message).slice(0, 300) }); }
      finally { fs.rmSync(tmp, { force: true }); }
      return json(200, { file: out, count: items.length, noMid });
    }

    if (url.pathname === '/api/generate') {
      const file = genFile(url.searchParams.get('platform'), url.searchParams.get('code'));
      res.writeHead(200, {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'x-filename': path.basename(file),
        'content-disposition': `attachment; filename="${path.basename(file)}"`,
      });
      console.log(`✔ ${url.searchParams.get('platform')} code ${url.searchParams.get('code')} → ${path.basename(file)}`);
      return res.end(fs.readFileSync(file));
    }

    if (url.pathname === '/api/download') {
      const f = path.join(OUT_DIR, path.basename(url.searchParams.get('file') || ''));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="${path.basename(f)}"`,
      });
      return res.end(fs.readFileSync(f));
    }

    // ── QR ──
    // รูปประจำที่ใส่ทุกสินค้า (ปุ่ม "เพิ่มรูปประจำ" ใน studio) — ใช้รูปแรกในโฟลเดอร์
    if (url.pathname === '/api/shared-image') {
      const dir = 'Z:\\btmusicdrive images ai\\cover_image2';
      let name = null;
      try {
        name = fs.readdirSync(dir).filter((n) => /\.(png|jpe?g|webp)$/i.test(n))
          .sort((x, y) => x.localeCompare(y, 'en', { numeric: true }))[0];
      } catch { /* เข้าถึง Z: ไม่ได้ */ }
      if (!name) { res.writeHead(404); return res.end('not found'); }
      const ext = path.extname(name).toLowerCase();
      const type = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      res.writeHead(200, { 'content-type': type, 'x-file-name': encodeURIComponent(name) });
      return res.end(fs.readFileSync(path.join(dir, name)));
    }
    if (url.pathname.startsWith('/qr/')) {
      const f = path.join(QR_DIR, path.basename(decodeURIComponent(url.pathname)));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'content-type': 'image/png' });
      return res.end(fs.readFileSync(f));
    }

    if (url.pathname === '/api/qr-create' && req.method === 'POST') {
      const b = JSON.parse(await readBody(req));
      let target = b.url;
      if (b.file) {
        const ext = (b.file.name.match(/\.[a-z0-9]+$/i) || ['.pdf'])[0].toLowerCase();
        const safe = String(b.name).trim().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60);
        const docsDir = path.join(ROOT, 'marketplace-docs');
        fs.mkdirSync(docsDir, { recursive: true });
        const local = path.join(docsDir, safe + ext);
        fs.writeFileSync(local, Buffer.from(b.file.data, 'base64'));
        console.log(`✔ เก็บไฟล์: marketplace-docs/${safe}${ext}`);
        if (ext === '.txt') {
          const htmlLocal = path.join(docsDir, safe + '.html');
          fs.writeFileSync(htmlLocal, tracklistHtml(b.name, Buffer.from(b.file.data, 'base64').toString('utf8')), 'utf8');
          target = uploadToR2(htmlLocal, `docs/${safe}.html`);
        } else {
          target = uploadToR2(local, `docs/${safe}${ext}`);
        }
        console.log(`✔ R2: ${target}`);
      }
      if (!/^https?:\/\//.test(String(target || ''))) throw new Error('ไม่มีลิงก์หรือไฟล์');
      const item = await makeQr({ name: b.name, url: target });
      console.log(`✔ QR: qr/${item.file} → ${target}`);
      return json(200, item);
    }

    // รูปเว็บ local (พรีวิวใน studio)
    if (url.pathname.startsWith('/images/')) {
      const f = path.join(ROOT, decodeURIComponent(url.pathname));
      if (!f.startsWith(path.join(ROOT, 'images')) || !fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
      const ext = path.extname(f).toLowerCase();
      res.writeHead(200, { 'content-type': ext === '.avif' ? 'image/avif' : ext === '.webp' ? 'image/webp' : 'image/jpeg' });
      return res.end(fs.readFileSync(f));
    }

    res.writeHead(404); res.end('not found');
  } catch (e) {
    const msg = (e.stderr ? String(e.stderr) : '') || e.message;
    console.error('✖', msg);
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(logs.length ? logs.join('\n') + '\n\n✖ ' + msg : msg);
  }
});

studioServer.listen(PORT, () => {
  console.log(`🎛 Product Studio เปิดแล้ว → http://localhost:${PORT}`);
  console.log(`   API เว็บ: ${API_BASE} · NAS: ${NAS_DIR}`);
  console.log('   ➕ ลงสินค้าใหม่ · ✏ แก้ไขสินค้าเดิม · 🔗 QR   (Ctrl+C เพื่อปิด)');

  // ทดสอบรหัสแอดมินตั้งแต่ตอนเปิด จะได้รู้ทันทีว่าใช้ได้ไหม ไม่ต้องไปพังตอนกดบันทึก
  if (ADMIN_PW) {
    api('/orders?limit=1')
      .then(() => console.log('   ✔ รหัสแอดมินจาก server/.env ใช้ได้ — ไม่ต้องล็อกอินซ้ำ'))
      .catch(e => {
        ADMIN_PW = null;
        console.log(`   ✖ รหัสแอดมินใน server/.env ใช้ไม่ได้ (${e.message}) — ต้องล็อกอินในหน้าเว็บ`);
      });
  }

});
