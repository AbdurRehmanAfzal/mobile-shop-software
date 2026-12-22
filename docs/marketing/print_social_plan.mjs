// Prints social-posting-plan.html to a PDF. Run from frontend/ (Playwright lives there):
//   node ../docs/marketing/print_social_plan.mjs
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

// Playwright is installed in frontend/, not beside this file
const { chromium } = createRequire(join(process.cwd(), 'x.js'))('@playwright/test')

const dir = dirname(fileURLToPath(import.meta.url))
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
const page = await browser.newPage()
await page.goto(pathToFileURL(join(dir, 'social-posting-plan.html')).href, { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready)
await page.pdf({
  path: join(dir, 'Mobile-Shop-Social-Posting-Plan.pdf'),
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<span></span>',
  footerTemplate:
    '<div style="font-size:8px;color:#5E646B;width:100%;padding:0 13mm;display:flex;justify-content:space-between"><span>Mobile Shop by OOP Solutions — 30-day social posting plan</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
})
await page.setViewportSize({ width: 900, height: 1270 })
await page.screenshot({ path: join(process.env.SHOT_DIR || dir, 'plan-preview.png'), fullPage: false })
await browser.close()
console.log('pdf written')
