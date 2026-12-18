'use strict';

const fs = require('fs');
const path = require('path');

const REQUIRED = ['name', 'sku', 'slug', 'categoryName', 'description', 'metaTitle', 'metaDescription', 'code'];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function draftStatus(draft, products) {
  const published = products.some(p =>
    (draft.sku && p.sku === draft.sku) || (draft.slug && p.slug === draft.slug));
  if (published) return { status: 'published', reasons: [] };

  const missing = REQUIRED.filter(key => !String(draft[key] || '').trim())
    .map(key => `ขาด ${key}`);
  if (!Number.isFinite(Number(draft.price)) || Number(draft.price) <= 0) missing.push('ราคาไม่ถูกต้อง');
  if (!Array.isArray(draft.images) || !draft.images.length) missing.push('ไม่มีรูปสินค้าในร่าง');
  if (!Array.isArray(draft.tags) || !draft.tags.length) missing.push('ไม่มีแท็กสินค้า');
  if (draft.categoryName !== 'อุปกรณ์เสริม' && !String(draft.capacity || '').trim()) missing.push('ไม่มีความจุสินค้า');
  if (draft.categoryName !== 'อุปกรณ์เสริม' && (!Array.isArray(draft.tracklist) || !draft.tracklist.length)) {
    missing.push('ไม่มีรายชื่อเพลง');
  }
  if (missing.length) return { status: 'needs_input', reasons: missing };
  const reasons = [];
  for (const issue of draft.issues || []) {
    if (issue && issue.msg) reasons.push(`${issue.level || 'warn'}: ${issue.msg}`);
  }
  return { status: reasons.length ? 'review' : 'ready', reasons };
}

function scanDrafts(root, products = []) {
  const entries = fs.readdirSync(root, { withFileTypes: true });
  return entries.filter(entry => entry.isDirectory() && /^\d+-/.test(entry.name)).map(entry => {
    const folder = path.join(root, entry.name);
    const draftFile = path.join(folder, 'draft.json');
    const manifestFile = path.join(folder, 'manifest.json');
    if (!fs.existsSync(draftFile) && !fs.existsSync(manifestFile)) return null;
    const modifiedAt = fs.statSync(fs.existsSync(draftFile) ? draftFile : manifestFile).mtime.toISOString();
    if (!fs.existsSync(draftFile)) {
      return { folder: entry.name, modifiedAt, status: 'needs_input', reasons: ['ยังไม่มี draft.json'] };
    }
    try {
      const draft = readJson(draftFile);
      const check = draftStatus(draft, products);
      return {
        folder: entry.name, modifiedAt, status: check.status, reasons: check.reasons,
        name: draft.name || null, sku: draft.sku || null, slug: draft.slug || null,
        images: Array.isArray(draft.images) ? draft.images.length : 0,
        songs: Array.isArray(draft.tracklist) ? draft.tracklist.length : 0,
      };
    } catch (error) {
      return { folder: entry.name, modifiedAt, status: 'review', reasons: [`อ่าน draft.json ไม่ได้: ${error.message}`] };
    }
  }).filter(Boolean).sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

module.exports = { draftStatus, scanDrafts };
