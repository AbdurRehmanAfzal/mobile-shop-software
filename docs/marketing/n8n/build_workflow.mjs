// Builds 01-daily-draft.workflow.json (import it in n8n) from the two code files, and tries the
// code steps on the real calendar with a made-up answer. Run: node build_workflow.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const pick = readFileSync('pick_today.js', 'utf-8')
const read = readFileSync('read_captions.js', 'utf-8')
const node = (name, type, typeVersion, x, parameters, extra = {}) => ({ parameters, name, type, typeVersion, position: [x, 300], id: name.toLowerCase().replace(/[^a-z]+/g, '-'), ...extra })
const SHEET = { documentId: { __rl: true, mode: 'url', value: 'PASTE-THE-GOOGLE-SHEET-ADDRESS-HERE' }, sheetName: { __rl: true, mode: 'name', value: 'calendar' } }

const nodes = [
  node('Every day 8 am', 'n8n-nodes-base.scheduleTrigger', 1.2, 0, { rule: { interval: [{ field: 'cronExpression', expression: '0 8 * * *' }] } }),
  node('Read the calendar', 'n8n-nodes-base.googleSheets', 4.5, 220, { operation: 'read', ...SHEET, options: {} }),
  node("Pick today's row", 'n8n-nodes-base.code', 2, 440, { mode: 'runOnceForAllItems', jsCode: pick }),
  node('Ask Claude', 'n8n-nodes-base.httpRequest', 4.2, 660, {
    method: 'POST', url: 'https://api.anthropic.com/v1/messages', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendHeaders: true, headerParameters: { parameters: [{ name: 'anthropic-version', value: '2023-06-01' }] },
    sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.body) }}', options: { timeout: 120000 },
  }),
  node('Read the captions', 'n8n-nodes-base.code', 2, 880, { mode: 'runOnceForAllItems', jsCode: read }),
  node('Save to the calendar', 'n8n-nodes-base.googleSheets', 4.5, 1100, {
    operation: 'update', ...SHEET,
    columns: { mappingMode: 'defineBelow', matchingColumns: ['day'], value: { day: '={{ $json.day }}', status: '={{ $json.status }}', caption_facebook: '={{ $json.caption_facebook }}', caption_instagram: '={{ $json.caption_instagram }}', caption_tiktok: '={{ $json.caption_tiktok }}', caption_linkedin: '={{ $json.caption_linkedin }}' } },
    options: {},
  }),
  node('Send to the person', 'n8n-nodes-base.telegram', 1.2, 1320, { chatId: 'PASTE-THE-TELEGRAM-CHAT-ID-HERE', text: "={{ $('Read the captions').first().json.message }}", additionalFields: { appendAttribution: false } }),
]
const connections = {}
for (let i = 0; i < nodes.length - 1; i++) connections[nodes[i].name] = { main: [[{ node: nodes[i + 1].name, type: 'main', index: 0 }]] }
const workflow = { name: 'Mobile Shop — 1 Daily draft', nodes, connections, active: false, settings: { timezone: 'Asia/Karachi', executionOrder: 'v1' } }
writeFileSync('01-daily-draft.workflow.json', JSON.stringify(workflow, null, 2) + '\n')

// ---- try the two code steps outside n8n ----
function csv(text) {
  const rows = []; let row = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false; else cell += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  const [head, ...rest] = rows
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^﻿/, ''), r[i] ?? ''])))
}
const sheet = csv(readFileSync('../social-calendar-30-days.csv', 'utf-8'))
if (sheet.length !== 30) throw new Error('calendar rows: ' + sheet.length)
sheet[2].post_date = '2026-12-07'
const now = { setZone: () => ({ toFormat: () => '2026-12-07' }) }
const run = (code, scope) => new Function(...Object.keys(scope), code)(...Object.values(scope))
const picked = run(pick, { $now: now, $input: { all: () => sheet.map((json) => ({ json })) } })
if (picked.length !== 1 || picked[0].json.day !== '3' || !picked[0].json.body.messages[0].content.includes('chori')) throw new Error('pick failed')
if (run(pick, { $now: { setZone: () => ({ toFormat: () => '2030-01-01' }) }, $input: { all: () => sheet.map((json) => ({ json })) } }).length !== 0) throw new Error('a day without a row must end the run')
const answer = { content: [{ type: 'text', text: 'Here: {"facebook":"a","instagram":"b","tiktok":"c","linkedin":"d"}' }] }
const scope = { $: () => ({ first: () => picked[0] }), $input: { first: () => ({ json: answer }) } }
const out = run(read, scope)[0].json
if (out.caption_tiktok !== 'c' || out.status !== 'drafted' || !out.message.includes('Day 3')) throw new Error('read failed')
let refused = false
try { run(read, { ...scope, $input: { first: () => ({ json: { content: [{ type: 'text', text: 'sorry' }] } }) } }) } catch { refused = true }
if (!refused) throw new Error('an answer without JSON must stop the run')
console.log('workflow written:', nodes.length, 'steps; code steps tried on the calendar: ok')
