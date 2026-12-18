---
name: create-a-product
description: Create and publish new products to Z:\btmusicdrive automatically.
version: 0.1.0
author: Bt Music Drive, Hermes Agent
license: MIT
platforms: [windows]
metadata:
  hermes:
    tags: [btmusicdrive, ecommerce, product, automation, nas]
    related_skills: []
---

# Create a Product (`Z:\btmusicdrive`)

Automates creating a new USB MP3 (or accessory) product and publishing it to `Z:\btmusicdrive` (Neon DB, R2 images, `products.json`, sitemap, tracklist QR, and marketplace `.xlsx` templates) via the local Product Studio API.

## When to Use

- User asks to create, add, or list a new product in `Z:\btmusicdrive`
- User provides a NAS folder (`Z:\photos\Product\<NN>-...` or `Z:\music\<NNN>....`), SKU, product name, or cover images to publish automatically
- Don't use for: editing existing products' prices/descriptions only, or general website UI changes

## Prerequisites

- Repo at `Z:\btmusicdrive` with `server/.env` (or `server/.env.local`) containing `ADMIN_PASSWORD` and R2/DB credentials
- NAS drives mounted if reading/writing NAS assets: `Z:\music` and `Z:\photos\Product`
- Node.js installed in `Z:\btmusicdrive`

## Quick Reference

- Start Product Studio: `terminal(command="cd /d Z:\\btmusicdrive && npm run mkt:studio")` (listens on `http://localhost:4777`)
- Auth check: `GET http://localhost:4777/api/auth-status`
- Prepare draft + images + SEO: `POST http://localhost:4777/api/new-product`
- Publish to web + DB + QR + xlsx: `POST http://localhost:4777/api/publish`
- Read NAS tracklist helper: `scripts/lib/nas-music.js` (`readNasTracklist`)
- SKU builder: `scripts/lib/sku.js` (`buildSku` → `BT-<หมวด>-<ความจุ>-<เลขชุด NAS>`)

## Procedure

### 1. Gather Product Inputs & Tracklist
1. Confirm required fields:
   - `name`: short Thai product name (e.g. `รวมเพลงลูกทุ่งฮิต`)
   - `categoryName`: one of `เพื่อชีวิต`, `เพลงสตริง`, `เพลงใต้`, `เพลงสากล`, `ลูกกรุง`, `ลูกทุ่ง`, `แดนซ์`, `ธรรมะ`, `วิทยุ`, `อุปกรณ์เสริม`
   - `capacity`: e.g. `4GB`, `8GB`, `16GB` (always `00` in SKU for `อุปกรณ์เสริม`)
   - `price` (default `279`) and `stock` (default `100`)
   - `folder`: NAS folder name in `Z:\photos\Product\` (must start with digits, e.g. `57-ชื่อสินค้า`), OR `images` array (`[{ name, data }]` base64)
2. Read the tracklist from `Z:\music\<NNN>.*` (matching the 3-digit series number) using `scripts/lib/nas-music.js` or from `รายชื่อเพลง.txt`.
3. If no product cover images exist yet, follow `Z:\btmusicdrive\.claude\skills\ทำปก\SKILL.md` (unbranded safe cover rules) to prepare at least one 1:1 image in `Z:\photos\Product\<NN>-<name>\` before calling `/api/new-product`.
- **Completion criterion:** `name`, `categoryName`, `capacity`, `price`, `tracklist`, and image source (`folder` or `images`) are verified.

### 2. Ensure Product Studio Is Running & Authenticated
1. Check `http://localhost:4777/api/auth-status`.
2. If unreachable, start `npm run mkt:studio` in `Z:\btmusicdrive` in the background and wait until `http://localhost:4777/api/auth-status` returns `200` with `{"loggedIn": true}`.
3. Never expose `:4777` via a public tunnel without Cloudflare Access.
- **Completion criterion:** `GET http://localhost:4777/api/auth-status` returns `{"loggedIn": true}`.

### 3. Prepare Product Draft (`POST /api/new-product`)
1. Send `POST http://localhost:4777/api/new-product` with JSON body:
   ```json
   {
     "name": "<shortName>",
     "categoryName": "<categoryName>",
     "capacity": "<capacity>",
     "price": 279,
     "folder": "<NN-folderName>",
     "tracklist": ["..."],
     "seoMode": "hermes"
   }
   ```
   (Omit `seoMode` to use rule-based `buildSeo()`; omit `folder` and pass `images` base64 array if uploading directly.)
2. Studio will generate SEO (`name`, `metaTitle` ≤60 chars, `metaDescription` ≤155 chars, `tags`, `slug`), write `รายชื่อเพลง.txt` to NAS, and upload 3-tier images (R2 `originals/`, R2 `products/` 1200×1200, local `images/products/<slug>/` webp+avif).
3. Inspect the response `issues` array. Fix any SEO or duplicate-code errors before publishing.
- **Completion criterion:** `/api/new-product` returns `200` with `sku`, `slug`, `images`, `r2Images`, and zero blocking `issues`.

### 4. Publish Product (`POST /api/publish`)
1. Send `POST http://localhost:4777/api/publish` with the draft fields (`name`, `price`, `stock`, `categoryName`, `images`, `code`, `capacity`, `tags`, `tracklist`, `specs`, `description`, `slug`, `imgSlug`).
2. Studio will execute in strict order:
   1. `npm run build` + `git push` for `images/products` (must land before DB write so images never 404)
   2. `POST /api/products` to create the product in Neon PostgreSQL
   3. `node scripts/sync-products-json.js` + `npm run build` + `git push` for `products.json` and sitemap
   4. Generate tracklist page on R2 + QR PNG in `qr/`
   5. Generate marketplace `.xlsx` files in `templates/`
- **Completion criterion:** `/api/publish` returns `{"ok": true, "url": "https://btmusicdrive.com/product/...", "files": [...], "qr": ...}`.

## Pitfalls

1. **NAS folder number ≠ old marketplace `code`:** Never force an existing `code` from `catalog.json` belonging to another product; `assertCodeFree` blocks it to prevent overwriting another product's R2 marketplace images.
2. **Never construct SKUs manually:** Always rely on `scripts/lib/sku.js` (`buildSku`) so `BT-<หมวด>-<ความจุ>-<เลขชุด NAS>` stays consistent.
3. **Never add `marketplace-images/`, `templates/`, or `qr/` to git:** They are gitignored and will break `git add` if forced.
4. **Never commit secrets:** `server/.env` and `server/.env.local` stay local; the repo is public on GitHub.

## Verification

- `POST /api/publish` returned `ok: true` with a live `https://btmusicdrive.com/product/<slug>` URL
- `Z:\btmusicdrive\products.json` contains the new product `slug` and `sku`
- `git status` in `Z:\btmusicdrive` has no unexpected uncommitted product assets
