// scripts/inline-product-jsonld.js
// Inlines a compact product map into product.html so the page can inject
// Product + BreadcrumbList JSON-LD synchronously in <head> before JS loads.
const fs = require('fs');
const path = require('path');

const products = require('../products.json');

function stripHtml(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function truncate(str, max) {
  str = str.trim();
  return str.length <= max ? str : str.slice(0, max - 1).trim() + '…';
}

const map = {};
for (const p of products) {
  if (!p.slug) continue;
  map[p.slug] = {
    n: p.name,
    p: Number(p.price),
    s: Number(p.stock),
    i: p.imageUrl || '',
    d: truncate(stripHtml(p.description), 155),
    g: p.category?.name === 'อุปกรณ์เสริม' ? '7182' : '3712'
  };
}

const inlineCode = `<script>window.__PMAP__=${JSON.stringify(map)};window.__BTSEO_TITLE__=function(n){var B=' | Bt music drive',M=65;n=String(n||'').replace(/\\s+/g,' ').trim();var c=function(v){return v.replace(/[\\s|/,.!:;(\\-–—]+$/,'').trim()};if(n.length+B.length<=M)return n+B;var t=n;if(t.length>M){var k=n.slice(0,M+1),i=k.lastIndexOf(' ');t=c(i>20?n.slice(0,i):n.slice(0,M));}else{t=c(t);}return t.length+B.length<=M?t+B:t;};(function(){try{var p=new URLSearchParams(location.search),s=p.get('slug'),m;if(!s&&(m=location.pathname.match(/\\/product\\/([^/?#]+)/)))s=decodeURIComponent(m[1]);var x=s&&window.__PMAP__[s];if(!x)return;var title=window.__BTSEO_TITLE__(x.n);var set=function(sel,val){var el=document.querySelector(sel);if(el)el.setAttribute('content',val);};document.title=title;set('meta[name="description"]',x.d);set('meta[property="og:title"]',title);set('meta[property="og:description"]',x.d);set('meta[name="twitter:title"]',title);set('meta[name="twitter:description"]',x.d);}catch(e){}})();</script>`;

const htmlPath = path.join(__dirname, '..', 'product.html');
let html = fs.readFileSync(htmlPath, 'utf8');

const START = '<!-- INLINE_PRODUCT_MAP_START -->';
const END = '<!-- INLINE_PRODUCT_MAP_END -->';

const si = html.indexOf(START);
const ei = html.indexOf(END);

if (si === -1 || ei === -1) {
  console.error('Markers INLINE_PRODUCT_MAP_START / END not found in product.html');
  process.exit(1);
}

html = html.slice(0, si + START.length) + '\n' + inlineCode + '\n' + html.slice(ei);
fs.writeFileSync(htmlPath, html, 'utf8');

const kb = (JSON.stringify(map).length / 1024).toFixed(1);
console.log(`Inlined product map: ${Object.keys(map).length} products, ${kb}KB`);
