// YouTube tutorial episodes, recorded on their own (owner 2026-12-24, docs/47 §6): each episode of
// scripts/episodes.mjs is played on a demo shop at 1920×1080, the app in Roman Urdu, with a caption
// for each step, a card for each chapter and a moving pointer. No voice: the owner reads the cue
// sheet (written beside the video, with the real times) and records the voice over it.
//
// Run from frontend/ with the backend and the frontend up (defaults: backend :8000, frontend :5173):
//   node scripts/episode-videos.mjs                      every episode
//   ONLY=1,3 node scripts/episode-videos.mjs             just these episodes
//   SHOTS=1 node scripts/episode-videos.mjs              also a screenshot after every step (checking)
//   WEB=http://127.0.0.1:5196 API=http://127.0.0.1:8011/api/v1 CHROME=<chrome.exe> node scripts/episode-videos.mjs
// Never against the live server: it makes shops. Needs ffmpeg on PATH.
// Writes docs/videos/episodes/ep<nn>/: ep<nn>-<lang>.mp4, ep<nn>-cues.md, ep<nn>-chapters.txt.

import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, renameSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { EPISODES, speakMs } from './episodes.mjs'

const WEB = (process.env.WEB ?? 'http://localhost:5173').replace(/\/$/, '')
const API = (process.env.API ?? 'http://localhost:8000/api/v1').replace(/\/$/, '')
const LANG = process.env.LANG_APP ?? 'roman'
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null
const SHOTS = !!process.env.SHOTS
const OUT = join(process.cwd(), '..', 'docs', 'videos', 'episodes')
const RAW = join(tmpdir(), `mshop-episodes-${Date.now()}`)
const PASS = 'demo12345'
const SITE = 'mobileshop.oopsolutions.com'
const WA = '0316 4001668'
// 125 % of a 1536×864 window = a sharp 1920×1080 picture
const VW = 1536
const VH = 864

if (/oopsolutions\.com/.test(API)) throw new Error('episode-videos makes demo shops: never run it against the live server')

// the app's own words: an English label → the same key's words in the recorded language, so a step
// names a button the way the screen shows it
const flat = (o, p = '', m = {}) => { for (const [k, v] of Object.entries(o)) typeof v === 'string' ? (m[p + k] = v) : flat(v, `${p}${k}.`, m); return m }
const EN = flat(JSON.parse(readFileSync('src/i18n/locales/en.json', 'utf8')))
const TO = flat(JSON.parse(readFileSync(`src/i18n/locales/${LANG}.json`, 'utf8')))
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function R(en, { exact = false } = {}) {
  const words = new Set([en])
  for (const [k, v] of Object.entries(EN)) if (v === en && TO[k]) words.add(TO[k])
  const alt = [...words].map(escRe).join('|')
  return new RegExp(exact ? `^\\s*(${alt})\\s*$` : `(${alt})`, 'i')
}

// the caption bar, chapter cards, pointer and tap ring, drawn into the page so the video carries them
const OVERLAY = `
(() => {
  const css = \`
  #vc-cap{position:fixed;left:50%;bottom:28px;z-index:2147483647;pointer-events:none;max-width:1100px;
    transform:translate(-50%,14px);background:rgba(16,40,30,.93);color:#fff;font:700 24px/1.35 Inter,system-ui,sans-serif;
    padding:14px 26px;border-radius:18px;box-shadow:0 12px 34px rgba(0,0,0,.35);border-left:7px solid #C8A14F;opacity:0;
    transition:opacity .35s,transform .35s;text-align:left}
  #vc-cap.on{opacity:1;transform:translate(-50%,0)}
  #vc-card{position:fixed;inset:0;z-index:2147483647;pointer-events:none;display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:20px;text-align:center;padding:60px;color:#fff;
    background:radial-gradient(circle at 30% 20%,#2a8a5c,#123d2a 70%);font-family:Inter,system-ui,sans-serif;
    transition:opacity .45s;opacity:0}
  #vc-card.on{opacity:1}
  #vc-card .k{font:600 22px/1.2 Inter,system-ui;letter-spacing:.18em;text-transform:uppercase;color:#E9CF8F}
  #vc-card .t{font:800 54px/1.15 Inter,system-ui;max-width:1200px}
  #vc-card .s{font:500 28px/1.4 Inter,system-ui;opacity:.92;max-width:1100px}
  #vc-card .b{margin-top:14px;font:700 28px/1.3 Inter,system-ui;background:#C8A14F;color:#1B1F24;padding:14px 26px;border-radius:16px}
  #vc-ptr{position:fixed;z-index:2147483646;pointer-events:none;width:26px;height:26px;margin:-4px 0 0 -4px;left:-60px;top:-60px;
    transition:left .55s cubic-bezier(.3,.7,.2,1),top .55s cubic-bezier(.3,.7,.2,1)}
  .vc-tap{position:fixed;z-index:2147483645;pointer-events:none;width:54px;height:54px;margin:-27px 0 0 -27px;
    border-radius:50%;border:4px solid #C8A14F;background:rgba(200,161,79,.28);animation:vctap .7s ease-out forwards}
  @keyframes vctap{from{transform:scale(.4);opacity:1}to{transform:scale(1.6);opacity:0}}\`
  const put = () => {
    if (document.getElementById('vc-style')) return
    const s = document.createElement('style'); s.id = 'vc-style'; s.textContent = css; document.head.appendChild(s)
  }
  const el = (id, html) => {
    put(); let e = document.getElementById(id)
    if (!e) { e = document.createElement('div'); e.id = id; if (html) e.innerHTML = html; document.body.appendChild(e) }
    return e
  }
  const PTR = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#1B1F24" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  window.__vc = {
    cap(text) { const e = el('vc-cap'); if (!text) { e.classList.remove('on'); return } e.textContent = text; requestAnimationFrame(() => e.classList.add('on')) },
    card(html) { const e = el('vc-card'); if (!html) { e.classList.remove('on'); return } e.innerHTML = html; requestAnimationFrame(() => e.classList.add('on')) },
    point(x, y) { const p = el('vc-ptr', PTR); p.style.left = x + 'px'; p.style.top = y + 'px'; sessionStorage.setItem('vc-ptr', x + ',' + y) },
    tap(x, y) { put(); const d = document.createElement('div'); d.className = 'vc-tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 800) },
  }
  // the pointer stays where it was across a page load
  addEventListener('DOMContentLoaded', () => { const s = sessionStorage.getItem('vc-ptr'); if (s) { const [x, y] = s.split(','); const p = el('vc-ptr', PTR); p.style.transition = 'none'; p.style.left = x + 'px'; p.style.top = y + 'px'; requestAnimationFrame(() => { p.style.transition = '' }) } })
})()`

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

async function apiLogin(phone) {
  const login = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, password: PASS }) })).json()
  const shopId = login.me.active_shop_id ?? login.me.shops?.[0]?.id
  const H = { Authorization: `Bearer ${login.tokens.access_token}`, 'X-Shop-Id': shopId, 'content-type': 'application/json' }
  const call = async (method, p, body) => { try { const r = await fetch(`${API}${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined }); return r.ok ? r.json() : null } catch { return null } }
  return { H, get: (p) => call('GET', p), patch: (p, b) => call('PATCH', p, b), post: (p, b) => call('POST', p, b) }
}
const rows = (x) => (Array.isArray(x) ? x : x?.items ?? x?.rows ?? [])

// a demo shop (scripts/demo-shop.mjs) and the ids its steps need
async function demoShop() {
  const phone = `037${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  execFileSync(process.execPath, ['scripts/demo-shop.mjs'], { env: { ...process.env, API, PHONE: phone, PASS, SHOP: 'Al-Madina Mobile Zone' }, stdio: 'ignore' })
  const api = await apiLogin(phone)
  const parties = rows(await api.get('/parties?limit=200'))
  const devices = rows(await api.get('/devices?limit=200'))
  const party = (n) => parties.find((p) => p.name.startsWith(n))?.id
  const ids = {
    bilal: party('Bilal'), ali: party('Ali Raza'), madina: party('Madina'), rehman: party('Rehman'),
    pending: devices.find((d) => d.status === 'in_stock' && /S23/.test(d.model_name ?? d.name ?? ''))?.id,
    sale: rows(await api.get('/sales?limit=20')).find((s) => s.status !== 'void' && s.party_id)?.id,
  }
  // Bilal's udhaar limit, so the sale shows its warning (ADR-193)
  if (ids.bilal) await api.patch(`/parties/${ids.bilal}`, { credit_limit: 50000 })
  return { phone, api, ids }
}

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
mkdirSync(RAW, { recursive: true })
const made = []

for (const ep of EPISODES) {
  if (ONLY && !ONLY.includes(ep.no)) continue
  const tag = `ep${String(ep.no).padStart(2, '0')}`
  console.log(`${tag} ${ep.title}`)
  const shop = ep.shop === 'demo' ? await demoShop() : { phone: `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`, ids: {} }

  // a login kept for the recording (an empty-shop episode signs up on camera instead)
  let storageState
  if (ep.shop === 'demo') {
    const c = await browser.newContext({ viewport: { width: VW, height: VH } })
    const p = await c.newPage()
    await p.addInitScript((l) => localStorage.setItem('locale', l), LANG)
    await p.goto(`${WEB}/login`)
    await p.locator('input[type="tel"]').first().fill(shop.phone)
    await p.locator('input[type="password"]').fill(PASS)
    await p.locator('button[type="submit"]').click()
    await p.waitForURL(/\/$/)
    storageState = await c.storageState()
    await c.close()
  }

  const raw = join(RAW, tag)
  mkdirSync(raw, { recursive: true })
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1.25, storageState, recordVideo: { dir: raw, size: { width: 1920, height: 1080 } } })
  await ctx.addInitScript((l) => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', l) }, LANG)
  await ctx.addInitScript(OVERLAY)
  const t0 = Date.now()
  const page = await ctx.newPage()
  const wait = (ms) => page.waitForTimeout(ms)
  const shotDir = join(OUT, tag, 'shots')
  if (SHOTS) mkdirSync(shotDir, { recursive: true })
  const skipped = []

  const v = {
    page, R, ids: shop.ids, phone: shop.phone, pass: PASS, api: shop.api,
    btn: (en, o) => page.getByRole('button', { name: R(en, o) }),
    label: (en, o) => page.getByLabel(R(en, o)),
    async go(path) {
      try { await page.goto(`${WEB}${path}`); await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await wait(600) } catch (e) { skipped.push(`go ${path}`) }
    },
    async cap(text) { await page.evaluate((t) => window.__vc?.cap(t), text).catch(() => {}) },
    async scroll(px) { for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, px / 12); await wait(50) } await wait(350) },
    async to(loc) {
      // scroll it into the middle of the screen, then move the pointer onto it
      const l = loc.first()
      await l.waitFor({ state: 'visible', timeout: 6000 })
      await l.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'smooth' })).catch(() => {}); await wait(450)
      const b = await l.boundingBox()
      if (b) { await page.evaluate(([x, y]) => window.__vc?.point(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await wait(650) }
      return { l, b }
    },
    async click(loc, name = 'click') {
      try {
        const { l, b } = await this.to(loc)
        if (b) await page.evaluate(([x, y]) => window.__vc?.tap(x, y), [b.x + b.width / 2, b.y + b.height / 2])
        await wait(200); await l.click({ timeout: 5000 }); await wait(800); return true
      } catch (e) { skipped.push(`${name}: ${String(e).split('\n')[0].slice(0, 120)}`); return false }
    },
    async point(loc, name = 'point') { try { await this.to(loc) } catch { skipped.push(name) } },
    async type(loc, text, name = 'type') {
      try {
        const { l } = await this.to(loc)
        await l.click({ timeout: 5000 }); await l.fill(''); await l.pressSequentially(String(text), { delay: 65 }); await wait(300); return true
      } catch (e) { skipped.push(`${name}: ${String(e).split('\n')[0].slice(0, 120)}`); return false }
    },
    async sign() {
      try {
        const pad = page.getByTestId('signature-pad').locator('canvas').first()
        await this.to(pad)
        await pad.evaluate((e) => e.scrollIntoView({ block: 'center' })); await wait(300)
        const b = await pad.boundingBox()
        await page.mouse.move(b.x + 30, b.y + b.height * 0.6); await page.mouse.down()
        for (let t = 0; t <= 6 * Math.PI; t += 0.25) { await page.mouse.move(b.x + 30 + t * 16 + Math.cos(t) * 16, b.y + b.height * 0.55 - Math.sin(t) * 28 - t * 1.5); await wait(22) }
        await page.mouse.up(); await wait(500)
        // keep it: the saved signature shows as a picture
        await this.click(page.getByTestId('signature-pad').getByRole('button', { name: R('Use this signature') }), 'save signature')
      } catch { skipped.push('sign') }
    },
    async printed(path) {
      // a printed page of the server (a sticker, a bill) shown big on a grey table
      try {
        const r = await fetch(`${API}${path}`, { headers: shop.api.H })
        if (!r.ok) throw new Error(String(r.status))
        await page.setContent(await r.text(), { waitUntil: 'networkidle' })
        // a sticker is a few cm: shown three times its size in the middle of a grey table
        await page.addStyleTag({ content: 'html,body{background:#e6ebf1 !important;height:100%}body{display:flex;align-items:center;justify-content:center}.label{background:#fff;box-shadow:0 8px 24px rgba(14,22,19,.18);transform:scale(3.2);transform-origin:center}' })
        await page.evaluate(OVERLAY)
      } catch { skipped.push(`printed ${path}`) }
    },
  }

  // the opening card over the first screen; the video starts once it is up
  await page.goto(`${WEB}${ep.shop === 'demo' ? '/' : '/signup'}`); await page.waitForLoadState('networkidle').catch(() => {})
  await page.evaluate((h) => window.__vc.card(h), `<div class="k">Mobile Shop Software · Episode ${ep.no}</div><div class="t">${esc(ep.card)}</div><div class="s">${esc(ep.sub)}</div>`)
  const start = (Date.now() - t0) / 1000 + 0.4
  const at = () => (Date.now() - t0) / 1000 - start
  await wait(3500)
  await page.evaluate(() => window.__vc.card(''))
  await wait(500)

  const cues = []
  const chapters = [`0:00 ${ep.chapters[0].title}`]
  let stepNo = 0
  for (const [ci, ch] of ep.chapters.entries()) {
    if (ci > 0) {
      chapters.push(`${mmss(at())} ${ch.title}`)
      await v.cap('')
      await page.evaluate((h) => window.__vc.card(h), `<div class="k">${ci + 1} / ${ep.chapters.length}</div><div class="t">${esc(ch.title)}</div>`)
      await wait(2200)
      await page.evaluate(() => window.__vc.card(''))
      await wait(400)
    }
    for (const st of ch.steps) {
      stepNo += 1
      const begin = at()
      cues.push({ t: begin, chapter: ch.title, cap: st.cap ?? '', say: st.say })
      await v.cap(st.cap ?? '')
      const s0 = Date.now()
      if (st.do) { try { await st.do(v) } catch (e) { skipped.push(`step ${stepNo}: ${String(e).split('\n')[0].slice(0, 120)}`) } }
      // the screen holds until the line has been said
      const left = speakMs(st.say) - (Date.now() - s0)
      await wait(Math.max(1200, left))
      if (SHOTS) await page.screenshot({ path: join(shotDir, `${String(stepNo).padStart(2, '0')}.png`), scale: 'css' }).catch(() => {})
    }
  }
  await v.cap('')
  const endAt = at()
  chapters.push(`${mmss(endAt)} Aage kya`)
  await page.evaluate((h) => window.__vc.card(h), `<div class="k">Free trial</div><div class="t">Mobile Shop Software</div><div class="s">${esc(ep.next)}</div><div class="b">WhatsApp ${WA}</div><div class="s">${SITE}</div>`)
  cues.push({ t: endAt, chapter: 'Aage kya', cap: '', say: `Free trial ka link description mein hai. Koi sawal ho to WhatsApp karein, number screen par hai. ${ep.next}` })
  await wait(9000)
  await ctx.close()

  // webm → mp4 1920×1080 from the opening card on; the cue sheet and chapters beside it
  const dir = join(OUT, tag)
  mkdirSync(dir, { recursive: true })
  const webm = readdirSync(raw).find((f) => f.endsWith('.webm'))
  const mp4 = join(dir, `${tag}-${LANG}.mp4`)
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', start.toFixed(2), '-i', join(raw, webm), '-vf', 'scale=1920:1080:flags=lanczos,fps=30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4])
    made.push(mp4)
  } catch (e) {
    const keep = join(dir, `${tag}-${LANG}.webm`)
    if (existsSync(keep)) rmSync(keep)
    renameSync(join(raw, webm), keep)
    console.log('  ffmpeg failed, kept the webm', String(e).split('\n')[0])
  }
  const sheet = [
    `# Episode ${ep.no} — cue sheet (${LANG})`, '',
    `${ep.title}`, '',
    'Play the video and say each line when its time comes. The screen waits for the voice; pause the',
    'video if a line takes longer. Times are from this recording.', '',
    '| Time | On screen | Bolna |', '|---|---|---|',
    ...cues.map((c) => `| ${mmss(c.t)} | ${c.cap || c.chapter} | ${c.say.replace(/\|/g, '/')} |`), '',
    '## Chapters (for the description)', '', '```', ...chapters, '```', '',
    ...(skipped.length ? ['## Steps that could not be shown (check before using the video)', '', ...skipped.map((s) => `- ${s}`), ''] : []),
  ].join('\n')
  writeFileSync(join(dir, `${tag}-cues.md`), sheet)
  writeFileSync(join(dir, `${tag}-chapters.txt`), chapters.join('\n') + '\n')
  console.log(`  ${mmss(endAt + 9)} long, ${cues.length} cues${skipped.length ? `, ${skipped.length} skipped:\n   - ${skipped.join('\n   - ')}` : ''}`)
}
await browser.close()
rmSync(RAW, { recursive: true, force: true })
console.log('done', made.length, 'episodes in', OUT)
