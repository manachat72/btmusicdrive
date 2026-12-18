'use strict';

const assert = require('node:assert/strict');
const { draftStatus } = require('./lib/product-drafts');

const draft = {
  name: 'เพลงสากลฮิต', sku: 'BT-IN-04-102', slug: 'songs-102',
  categoryName: 'เพลงสากล', description: 'รวมเพลง', price: 279, code: '102', capacity: '4GB',
  metaTitle: 'เพลงสากลฮิต USB', metaDescription: 'รวมเพลงสากลฮิตสำหรับ USB', tags: ['เพลงสากล'],
  images: ['cover.webp'], tracklist: ['Artist - Song'], issues: [],
};

assert.equal(draftStatus(draft, []).status, 'ready');
assert.equal(draftStatus({ ...draft, images: [] }, []).status, 'needs_input');
assert.equal(draftStatus({ ...draft, issues: [{ level: 'warn', msg: 'ตรวจชื่อศิลปิน' }] }, []).status, 'review');
assert.equal(draftStatus(draft, [{ sku: draft.sku }]).status, 'published');
console.log('product draft statuses OK');
