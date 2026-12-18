const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../admin.html'), 'utf8');
const body = {};
const renderer = html.slice(html.indexOf('function renderOrdersTable('), html.indexOf('async function submitOrderStatus('));
const escape = html.match(/function escHtml\(str\) \{[\s\S]*?\n  \}/)[0];
const render = new Function('document', 'ORDER_STATUS_OPTIONS', 'extraSongsHtml', `${escape}\n${renderer}\nreturn renderOrdersTable`)({getElementById: () => body}, [], () => '');
function row(items) {
  render([{id:'test1234',status:'PENDING',totalAmount:100,createdAt:'2026-01-01',items}]);
  return body.innerHTML.split('</td>')[0].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
}
const item = (name, quantity) => ({product:{name},quantity});
const pair = row([item('ลูกทุ่ง',1),item('สตริง',1)]);
assert.match(pair,/ลูกทุ่ง\s*× 1/);
assert.match(pair,/สตริง\s*× 1/);
assert.match(pair,/2 รายการ · 2 ชิ้น/);
const double = row([item('ร็อก',2)]);
assert.match(double,/1 รายการ · 2 ชิ้น/);
assert.match(double,/ร็อก\s*× 2/);
assert.match(row([{productId:'USB-X',quantity:1}]),/USB-X/);
assert.match(row([item('<test>',1)]),/&lt;test&gt;/);
assert.match(row([]),/ไม่พบรายการสินค้า/);
console.log('Admin order item checks passed');
