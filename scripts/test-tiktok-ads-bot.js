'use strict';
const assert = require('node:assert/strict');
const { GUARD, checkGuard, fmtVal, creativeItemReady } = require('./tiktok-ads-bot');
const { creativeItemForUpdate } = require('./lib/tiktok-ads-live');

const info = {
  budget: 7000,
  roas_bid: 6,
  operation_status: 'ENABLE',
  campaign_name: 'ทดสอบ',
  product_video_specific_type: 'AUTO_SELECTION',
  item_group_ids: ['1731742403008628085'],
};

assert.equal(GUARD.budgetMin, 200);
assert.equal(GUARD.budgetMax, 10000);
assert.deepEqual(checkGuard({ campaign_id: '1', action: 'budget', value: 9100 }, info, []), { from: 7000 });
assert.match(checkGuard({ campaign_id: '1', action: 'budget', value: 9200 }, info, []), /เกิน 30%/);
assert.match(checkGuard({ campaign_id: '1', action: 'budget', value: 10001 }, info, []), /200–10000/);
assert.deepEqual(checkGuard({ campaign_id: '1', action: 'roas_bid', value: 4 }, info, []), { from: 6 });
assert.match(checkGuard({ campaign_id: '1', action: 'roas_bid', value: 3 }, info, []), /ไม่เกิน 2/);

const remove = {
  campaign_id: '1', action: 'creative', value: 'REMOVE', item_id: '7595791317238746376',
  spu_id_list: ['1731742403008628085'],
};
assert.deepEqual(checkGuard(remove, info, []), { from: 'ใช้งานอยู่' });
assert.equal(fmtVal('creative', 'REMOVE', remove.item_id), 'ถอดออก (คลิป 7595791317238746376)');
const customInfo = { ...info, product_video_specific_type: 'CUSTOM_SELECTION', item_list: [
  { item_id: remove.item_id, spu_id_list: remove.spu_id_list },
  { item_id: '7612828128494226708', spu_id_list: remove.spu_id_list },
] };
assert.match(checkGuard(remove, customInfo, []), /เฉพาะ AUTO_SELECTION/);
assert.match(checkGuard({ ...remove, value: 'ADD' }, customInfo, []), /เฉพาะ AUTO_SELECTION/);
assert.match(checkGuard({ ...remove, item_id: '-1' }, info, []), /item_id/);
assert.match(checkGuard({ ...remove, spu_id_list: ['999'] }, info, []), /spu_id_list/);
assert.deepEqual(checkGuard(remove, info, [{ campaign_id: '1', action: 'creative', item_id: '888', at: '2026-11-30T00:00:00Z' }]), { from: 'ใช้งานอยู่' });
assert.match(checkGuard(remove, info, [{ campaign_id: '1', action: 'creative', item_id: remove.item_id, at: '2026-11-30T00:00:00Z' }]), /รอให้ครบ 24 ชม/);

assert.deepEqual(creativeItemForUpdate({
  item_id: remove.item_id,
  spu_id_list: remove.spu_id_list,
  identity_info: { identity_id: '7001', identity_type: 'TTS_TT', store_id: '7491', profile_image: 'ignored' },
  video_info: { video_id: 'v100', preview_url: 'ignored' },
  text: 'ignored',
}), {
  item_id: remove.item_id,
  spu_id_list: remove.spu_id_list,
  identity_info: { identity_id: '7001', identity_type: 'TTS_TT', store_id: '7491' },
  video_info: { video_id: 'v100' },
});
assert.throws(() => creativeItemForUpdate({ item_id: remove.item_id, spu_id_list: remove.spu_id_list }), /ข้อมูลวิดีโอ/);
assert.equal(creativeItemReady({ item_id: remove.item_id, spu_id_list: remove.spu_id_list,
  identity_info: { identity_id: '7001', identity_type: 'TTS_TT' }, video_info: { video_id: 'v100' } }), true);
assert.equal(creativeItemReady({ item_id: remove.item_id, spu_id_list: remove.spu_id_list,
  identity_info: { identity_id: '7001' }, video_info: { video_id: 'v100' } }), false);

console.log('PASS tiktok-ads-bot guardrails + creative actions');
