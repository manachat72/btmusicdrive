---
name: btmusicdrive-seo
description: Audit and improve SEO for btmusicdrive.com pages (shop, category, product, blog) using Search Console evidence and the live site. Use for SEO research, audits, title/meta/copy changes, technical SEO checks and follow-up measurement on btmusicdrive.com.
---

# BT Music Drive SEO

Use for SEO research, audits, copy changes, technical SEO checks, and follow-up measurement on `btmusicdrive.com` (Thai shop selling MP3 music USB flash drives). For broad keyword/competitor playbooks also see the `site-seo-marketing` skill; this skill is the project-specific workflow.

## Project context

- Read `PROJECT_MAP.md` and `docs/guides/frontend-seo.md` before changing site files. Open other guides only when the task touches them (DB/server: `docs/guides/backend-db.md`, product data/Studio: `docs/guides/studio-media.md`).
- Pages: `index.html`, `shop.html`, `category.html`, `product.html`, `blog.html` + `blog/*.html`, static info pages. Clean URLs (`/blog/:slug`, `/product/:slug`, `/category/:slug`) come from `vercel.json`.
- Product names/descriptions live in the database (Neon via Prisma) and are shared with the marketplaces (Shopee/Lazada/TikTok). Do not bulk-rewrite them from here; propose changes and let the owner apply them through the Studio. `products.json` / `categories.json` are fallback data: never delete or overwrite them wholesale.
- Social and search bots (including Googlebot) get server-rendered product and category pages from `server/src/lib/socialOg.ts` and `categoryOg.ts`; shoppers get the static files. Keep both paths consistent when changing titles, content or structured data.
- Brand colors and the gold CTA button are fixed (see `PROJECT_MAP.md`). No React/Vue.
- Blog topics are split with playlistgrab.com (the owner's Windows music app): do not write the same topic twice; link to each other in the body with descriptive anchor text. Thai searchers type "USB เพลง…" more than "แฟลชไดร์ฟเพลง…"; check autocomplete before choosing a title.

## Evidence first

1. Identify the exact page, audience, intended search task and the query. Compare the live URL with its source file; record the date of the check.
2. Search Console data comes from the admin-only endpoint `GET /api/search-console/stats?days=28` (aggregate, top queries, top pages, devices, sitemaps). It needs the owner's admin login: ask the owner to open it or paste the result. Never read or print `server/.env*` or service-account credentials. Setup notes and the last coverage baseline are in `GSC_MONITORING_SETUP.md`.
3. Group queries by intent and inspect impressions, clicks, CTR and position. Small samples are clues, not proof. Product-name searches are dominated by Lazada/Shopee; the shop's realistic wins are category pages ("USB เพลง + แนวเพลง") and problem-type blog posts. Check current Google Search Central guidance when a technical rule may have changed.
4. Speed: `scripts/run-lighthouse-baseline.sh` + `scripts/summarize-lighthouse.js`, or PageSpeed Insights on the live URL. Report mobile LCP/CLS with the date.

## Make a page-level recommendation

- Give the current and proposed `title`, meta description, H1, first visible paragraph and important H2s together. Keep wording accurate, in natural Thai, and consistent with what the page shows. Do not stuff keyword variants.
- Check `og:title`, `og:description`, `og:image` (`images/og-cover.jpg` must stay .jpg), image alt text, internal links (blog → `/shop` and the matching category), JSON-LD (Product, BreadcrumbList, FAQPage, BlogPosting), `canonical`, robots directives and the sitemap when they are affected.
- Empty categories should stay out of the sitemap and carry `noindex` until they have products. Private/account pages stay `noindex`; `/api/` and `/server/` stay blocked in `robots.txt`.

## Implement

- Edit the source files, then run the build (it inlines products/categories/JSON-LD, writes `sitemap.xml` and bumps `?v=`):

  ```powershell
  npm run build
  node scripts/test-seo.js
  ```

  If you edited `script.js`, `components.js` or `checkout.js`, minify first: `npx terser <file>.js -c -m -o <file>.min.js`. The live site loads only `.min.js` and `app.min.css`.
- Server-side changes (`server/src/**`): run the TypeScript check before reporting.
- Commit, push and deploy only within the scope the owner authorized in this conversation. Other agents work in this repo: commit only the files you changed and never include someone else's pending edits.

## Verify and report

- Check rendered desktop and mobile pages, one H1, title/description/OG consistency, a valid canonical, and that intended pages remain indexable. Check `sitemap.xml` and structured data when touched.
- Distinguish a local draft, a built page and the deployed site. Server-rendered OG/JSON-LD needs the database, so it can only be confirmed after deploy.
- State exactly what changed, what was checked, and what remains uncertain. A successful build does not establish search performance; measure again after Google has new data.

## Project hazards

- The repo is public on GitHub: never commit secrets, `.env*` or `.cloudflared/*`.
- Do not touch Cloudflare DNS for `btmusicdrive.com`, `www`, `img` or `fangdhamma.com`.
- Never place a real order on the live site. Do not expose the Studio (`:4777`) through a tunnel.
- Do not click "Validate fix" in Search Console for intentional `noindex`, redirect, canonical-alternate, `/api/` or `/server/` URLs.
