# คู่มือ Infrastructure, Cloudflare Tunnel, LINE AI & Security

> ย้อนกลับไปสารบัญหลัก: [`PROJECT_MAP.md`](../../PROJECT_MAP.md)

## 1. กฎความปลอดภัย Public Repo & Secrets
> ⚠ repo `manachat72/btmusicdrive` เป็น **public บน GitHub** — ทุกอย่างที่ commit ใครก็อ่านได้ และค้างใน git history ถาวรแม้ลบทีหลัง

- รหัสผ่าน/คีย์/token ทุกตัวต้องอยู่ในไฟล์ env นอก git เท่านั้น (`server/.env.local`, `.env.r2`, Vercel Dashboard)
- **ห้ามเขียนค่า secret จริงลงใน source code, ไฟล์คู่มือ หรือ `.claude/settings*.json`** (ไฟล์ settings อยู่ใน git)
- ห้ามอ่าน/แสดง/commit ไฟล์ `server/.env*` และห้ามกดสั่งซื้อจริงบนหน้าเว็บจริง

## 2. กฎเหล็ก Cloudflare Tunnel (`cloudflared`)
- ผูกโดเมนให้ tunnel ด้วย **ซับโดเมนใหม่ที่ยังไม่มีใครใช้เท่านั้น** (เช่น `ai.btmusicdrive.com`, `studio.btmusicdrive.com`)
- **ห้ามแตะ DNS ที่ใช้งานอยู่เด็ดขาด**:
  - `btmusicdrive.com` และ `www.btmusicdrive.com` (หน้าเว็บหลักบน Vercel)
  - `img.btmusicdrive.com` (รูปสินค้าบน Cloudflare R2)
  - โดเมน `fangdhamma.com` (อยู่ในบัญชี Cloudflare เดียวกัน)
- **ห้ามใช้ flag `--overwrite-dns` หรือ `-f`** กับ `cloudflared tunnel route dns` เพราะจะเขียนทับ DNS เดิมทันทีโดยไม่ถาม
- ไฟล์ `~/.cloudflared/cert.pem` และ `~/.cloudflared/<TUNNEL-UUID>.json` คือกุญแจคุมโดเมน — **ห้ามก๊อปเข้า repo · ห้าม commit · ห้ามแปะในแชต/issue/log** (ไฟล์ config ต้องอ้าง path นอก repo เท่านั้น)
- เปิดเซิร์ฟเวอร์ในเครื่องผ่าน tunnel ได้ **เฉพาะตัวที่ตรวจสิทธิ์เองแล้ว** เช่น `scripts/ollama-gateway.js` (ตรวจ `Authorization: Bearer <OLLAMA_GATEWAY_KEY>` และ bind เฉพาะ `127.0.0.1`) — ห้ามถอดการตรวจ key ออก
- **ห้ามเปิด Product Studio (`localhost:4777`) ผ่าน tunnel แบบโล่ง** — Studio ไม่มีระบบล็อกอิน ต้องครอบด้วย Cloudflare Access ก่อนเสมอ
- หาก cert หรือ credentials หลุด: **หยุดงานและแจ้งเจ้าของทันที อย่าพยายามแก้เอง**

## 3. บอท LINE + Ollama AI Gateway ในเครื่องร้าน
- **เส้นทางเชื่อมต่อ**: Vercel → `https://ai.btmusicdrive.com` (Cloudflare Tunnel `bt-ai`, config `~/.cloudflared/config.yml`) → `scripts/ollama-gateway.js` (`:11435`) → Ollama (`:11434`)
- **โค้ดหลัก**: `server/src/lib/supportAI.ts` — เรียก Ollama ก่อน (native `/api/chat`, `num_ctx` 16k, `think:'low'` เฉพาะ `gpt-oss`) · ถ้าคอมร้านปิดหรือล่มจะ fallback ไป OpenAI (`OPENAI_KEY`) อัตโนมัติ
- **Env บน Vercel**: `OLLAMA_URL`, `OLLAMA_API_KEY` (ตรงกับ `OLLAMA_GATEWAY_KEY` ใน `server/.env.local`), `OLLAMA_MODEL` (เปลี่ยนโมเดลแก้ตรงนี้แล้ว redeploy)
- **การรันอัตโนมัติบน Windows**:
  - Task Scheduler ชื่อ `BT AI Gateway` รันซ่อนตอน login: `conhost --headless "\\DXP2800-98FA\song\btmusicdrive\start-ai-gateway.bat"`
  - ใช้ UNC path แทน `Z:` เพราะตอนเพิ่ง login ไดรฟ์ `Z:` อาจยังไม่ต่อ (สคริปต์หน่วง 45 วิ + retry 5 ครั้ง และใช้ `pushd` แทน `cd /d`)
  - Log อยู่ที่ `%LOCALAPPDATA%\bt-ai\gateway.log` และ `tunnel.log` · เช็คสถานะได้ที่ `https://ai.btmusicdrive.com/health`
  - หมายเหตุ: Cloudflare API ตอนสร้าง tunnel/token อาจค้างฝั่ง client แต่สร้างสำเร็จฝั่ง server ให้เช็คด้วย `cloudflared tunnel list`

## 4. Vercel Deployment & Cache Rules
- Static files เสิร์ฟจาก root + Serverless API เสิร์ฟจาก `server/src/index.ts` ตามกฎใน `vercel.json` (region `sin1`)
- **Cache Headers**: ไฟล์ `.min.*` และ `images/` = immutable 1 ปี · `.html` = no-cache · `products.json` / `categories.json` = cache 1 ชม. + `stale-while-revalidate` 1 วัน

## 5. Git Workflow & Agent Issue Tracking
- **Git**: อนุญาตให้ auto commit + push ขึ้น `main` ได้เลยโดยไม่ต้องถามก่อน แต่**ต้องรายงานทุกครั้ง**ว่า commit/push อะไรไป · ห้าม force push · ใช้ skill `/check-commit-push` เพื่อเช็ค build ค้าง + commit + push ครบวงจร
- **เอกสารระบบ Agent อื่น ๆ**:
  - GitHub Issues (`gh` CLI): [`docs/agents/issue-tracker.md`](../agents/issue-tracker.md)
  - Triage Labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`): [`docs/agents/triage-labels.md`](../agents/triage-labels.md)
  - Domain / ADR conventions: [`docs/agents/domain.md`](../agents/domain.md)
