// Builds the n8n workflow files (import them in n8n) from the code files in this folder, and
// tries every code step outside n8n on the real calendar with made-up answers.
// Run: node build_workflow.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const code = (f) => readFileSync(f, 'utf-8')
const SHEET = { documentId: { __rl: true, mode: 'url', value: 'PASTE-THE-GOOGLE-SHEET-ADDRESS-HERE' }, sheetName: { __rl: true, mode: 'name', value: 'calendar' } }
const CHAT = 'PASTE-THE-TELEGRAM-CHAT-ID-HERE'
const OWNER_CHAT = 'PASTE-THE-OWNER-TELEGRAM-CHAT-ID-HERE'
const KEEP_GOING = { onError: 'continueRegularOutput' }

// ---- node makers -------------------------------------------------------------------------
const cron = (name, expression) => ({ name, type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, parameters: { rule: { interval: [{ field: 'cronExpression', expression }] } } })
const readSheet = (name) => ({ name, type: 'n8n-nodes-base.googleSheets', typeVersion: 4.5, parameters: { operation: 'read', ...SHEET, options: {} } })
const saveSheet = (name, fields) => ({
  name, type: 'n8n-nodes-base.googleSheets', typeVersion: 4.5,
  parameters: { operation: 'update', ...SHEET, columns: { mappingMode: 'defineBelow', matchingColumns: ['day'], value: Object.fromEntries(['day', ...fields].map((f) => [f, `={{ $json.${f} }}`])) }, options: {} },
})
const js = (name, file) => ({ name, type: 'n8n-nodes-base.code', typeVersion: 2, parameters: { mode: 'runOnceForAllItems', jsCode: code(file) } })
const telegram = (name, chatId, text) => ({ name, type: 'n8n-nodes-base.telegram', typeVersion: 1.2, parameters: { chatId, text, additionalFields: { appendAttribution: false } } })
const claude = (name) => ({
  name, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2,
  parameters: {
    method: 'POST', url: 'https://api.anthropic.com/v1/messages', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendHeaders: true, headerParameters: { parameters: [{ name: 'anthropic-version', value: '2023-06-01' }] },
    sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.body) }}', options: { timeout: 120000 },
  },
})
/** a call to Meta's Graph API with the "Facebook Graph API" login of n8n; a failure does not stop the run */
const graph = (name, method, url, jsonBody) => ({
  name, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, ...KEEP_GOING,
  parameters: { method, url, authentication: 'predefinedCredentialType', nodeCredentialType: 'facebookGraphApi', ...(jsonBody ? { sendBody: true, specifyBody: 'json', jsonBody } : {}), options: { timeout: 120000 } },
})
const when = (name, left, op, right) => ({
  name, type: 'n8n-nodes-base.if', typeVersion: 2,
  parameters: { conditions: { options: { caseSensitive: true, typeValidation: 'loose' }, combinator: 'and', conditions: [{ leftValue: left, rightValue: right, operator: op }] } },
})
const EQ = { type: 'string', operation: 'equals' }
const NEQ = { type: 'string', operation: 'notEquals' }
const TRUE = { type: 'boolean', operation: 'true', singleValue: true }

/** lays the nodes out in a row per chain and wires them; `links` are [from, to, output index] */
function workflow(file, name, chains, links, settings = {}) {
  const nodes = []
  chains.forEach((chain, row) => chain.forEach((n, col) => nodes.push({ ...n, id: `${row}-${col}-${n.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, position: [col * 220, 200 + row * 220] })))
  const names = new Set(nodes.map((n) => n.name))
  const connections = {}
  for (const [from, to, out = 0] of links) {
    if (!names.has(from) || !names.has(to)) throw new Error(`${file}: no node "${names.has(from) ? to : from}"`)
    const main = ((connections[from] ??= { main: [] }).main)
    while (main.length <= out) main.push([])
    main[out].push({ node: to, type: 'main', index: 0 })
  }
  writeFileSync(file, JSON.stringify({ name, nodes, connections, active: false, settings: { timezone: 'Asia/Karachi', executionOrder: 'v1', ...settings } }, null, 2) + '\n')
  return nodes.length
}
const line = (chain) => chain.slice(0, -1).map((n, i) => [n.name, chain[i + 1].name])

// ---- 0: tell the person when any workflow fails --------------------------------------------
const w0 = [
  { name: 'A workflow failed', type: 'n8n-nodes-base.errorTrigger', typeVersion: 1, parameters: {} },
  telegram('Tell the person', CHAT, "={{ 'n8n: \"' + $json.workflow.name + '\" ruk gaya — qadam \"' + ($json.execution.lastNodeExecuted || '?') + '\": ' + ($json.execution.error.message || '') }}"),
]
const counts = { '00-errors': workflow('00-errors.workflow.json', 'Mobile Shop — 0 Errors', [w0], line(w0)) }

// ---- 1: the daily draft --------------------------------------------------------------------
const w1 = [
  cron('Every day 8 am', '0 8 * * *'), readSheet('Read the calendar'), js("Pick today's row", 'pick_today.js'), claude('Ask Claude'),
  js('Read the captions', 'read_captions.js'), saveSheet('Save to the calendar', ['status', 'caption_facebook', 'caption_instagram', 'caption_tiktok', 'caption_linkedin']),
  telegram('Send to the person', CHAT, "={{ $('Read the captions').first().json.message }}"),
]
counts['01-daily-draft'] = workflow('01-daily-draft.workflow.json', 'Mobile Shop — 1 Daily draft', [w1], line(w1))

// ---- 2: the person approves by a Telegram reply; a reminder at 9 pm ------------------------
const w2a = [
  { name: 'The person writes', type: 'n8n-nodes-base.telegramTrigger', typeVersion: 1.1, parameters: { updates: ['message'], additionalFields: {} } },
  js('Read the reply', 'read_reply.js'),
  when('Something to save?', '={{ $json.action }}', EQ, 'save'),
  saveSheet('Save the answer', ['status', 'media_url', 'approved_by', 'notes']),
  telegram('Answer the person', "={{ $('Read the reply').first().json.chat }}", "={{ $('Read the reply').first().json.reply }}"),
]
const w2b = [cron('Every day 9 pm', '0 21 * * *'), readSheet('Read the calendar'), js('Still waiting?', 'remind.js'), telegram('Remind the person', CHAT, '={{ $json.message }}')]
counts['02-approve'] = workflow('02-approve.workflow.json', 'Mobile Shop — 2 Approve', [w2a, w2b], [
  ['The person writes', 'Read the reply'], ['Read the reply', 'Something to save?'],
  ['Something to save?', 'Save the answer', 0], ['Something to save?', 'Answer the person', 1], ['Save the answer', 'Answer the person'],
  ...line(w2b),
])

// ---- 3: publish (and 4: the TikTok hand-over is its last message) --------------------------
const w3 = [
  cron('10:30 am and 9:30 pm', '30 10,21 * * *'), readSheet('Read the calendar'), js('Pick the approved post', 'pick_approved.js'),
  when('One picture or one video?', '={{ $json.kind }}', NEQ, 'carousel'),
  graph('Post on Facebook', 'POST', '={{ $json.fb_url }}', '={{ JSON.stringify($json.fb_body) }}'),
  graph('Make the Instagram post', 'POST', "={{ $('Pick the approved post').first().json.ig_media_url }}", "={{ JSON.stringify($('Pick the approved post').first().json.ig_body) }}"),
  { name: 'Wait for Instagram', type: 'n8n-nodes-base.wait', typeVersion: 1.1, parameters: { amount: 90, unit: 'seconds' } },
  graph('Publish on Instagram', 'POST', "={{ $('Pick the approved post').first().json.ig_publish_url }}", "={{ JSON.stringify({ creation_id: $('Make the Instagram post').first().json.id }) }}"),
  when('A LinkedIn day?', "={{ $('Pick the approved post').first().json.linkedin_day }}", TRUE, ''),
  { name: 'Post on LinkedIn', type: 'n8n-nodes-base.linkedIn', typeVersion: 1, ...KEEP_GOING, parameters: { resource: 'post', operation: 'create', postAs: 'person', person: 'PASTE-YOUR-LINKEDIN-PERSON', text: "={{ $('Pick the approved post').first().json.caption_linkedin }}", additionalFields: {} } },
  js('What was posted', 'after_publish.js'), saveSheet('Save the result', ['status', 'fb_post_id', 'ig_post_id', 'li_post_id']),
  telegram('Tell the person', CHAT, "={{ $('What was posted').first().json.message }}"),
]
counts['03-publish'] = workflow('03-publish.workflow.json', 'Mobile Shop — 3 Publish and TikTok hand-over', [w3], [
  ['10:30 am and 9:30 pm', 'Read the calendar'], ['Read the calendar', 'Pick the approved post'], ['Pick the approved post', 'One picture or one video?'],
  ['One picture or one video?', 'Post on Facebook', 0], ['One picture or one video?', 'What was posted', 1],
  ['Post on Facebook', 'Make the Instagram post'], ['Make the Instagram post', 'Wait for Instagram'], ['Wait for Instagram', 'Publish on Instagram'],
  ['Publish on Instagram', 'A LinkedIn day?'], ['A LinkedIn day?', 'Post on LinkedIn', 0], ['A LinkedIn day?', 'What was posted', 1], ['Post on LinkedIn', 'What was posted'],
  ['What was posted', 'Save the result'], ['Save the result', 'Tell the person'],
])

// ---- 5: the Monday report ------------------------------------------------------------------
const w5 = [
  cron('Monday 9 am', '0 9 * * 1'), readSheet('Read the calendar'), js("Last week's posts", 'week_rows.js'),
  graph('Facebook numbers', 'GET', '={{ $json.fb_url }}'),
  graph('Instagram numbers', 'GET', "={{ $(\"Last week's posts\").item.json.ig_url }}"),
  js('Write the brief', 'week_report.js'), claude('Ask Claude'), js('Read the report', 'read_report.js'),
  telegram('Send to the owner', OWNER_CHAT, '={{ $json.message }}'),
]
counts['05-monday-report'] = workflow('05-monday-report.workflow.json', 'Mobile Shop — 5 Monday report', [w5], line(w5))

// ---- try every code step outside n8n -------------------------------------------------------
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
const ok = (cond, what) => { if (!cond) throw new Error('check failed: ' + what) }
const run = (file, scope) => new Function(...Object.keys(scope), code(file))(...Object.values(scope))
const fails = (fn) => { try { fn(); return false } catch { return true } }
const items = (rows) => ({ all: () => rows.map((json) => ({ json })), first: () => ({ json: rows[0] }) })
/** a stand-in for n8n's $now: only what the code files use */
const clock = (iso) => {
  const at = (d) => ({ toFormat: () => d.toISOString().slice(0, 10), minus: ({ days }) => at(new Date(d.getTime() - days * 86400000)), startOf: () => at(d), setZone: () => at(d) })
  return at(new Date(iso + 'T00:00:00Z'))
}
const nodes = (map) => (name) => { if (!(name in map)) throw new Error('not executed: ' + name); return items(map[name]) }

const sheet = () => { const s = csv(code('../social-calendar-30-days.csv')); ok(s.length === 30, '30 rows'); return s }
const TODAY = '2026-12-07'

// 1 — draft
let s = sheet(); s[2].post_date = TODAY
const picked = run('pick_today.js', { $now: clock(TODAY), $input: items(s) })
ok(picked.length === 1 && picked[0].json.day === '3' && picked[0].json.body.messages[0].content.includes('chori'), 'today picked')
ok(run('pick_today.js', { $now: clock('2030-01-01'), $input: items(s) }).length === 0, 'a day without a row ends the run')
const captions = { content: [{ type: 'text', text: 'Here: {"facebook":"a","instagram":"b","tiktok":"c","linkedin":"d"}' }] }
const drafted = run('read_captions.js', { $: nodes({ "Pick today's row": [picked[0].json] }), $input: items([captions]) })[0].json
ok(drafted.caption_tiktok === 'c' && drafted.status === 'drafted' && drafted.message.includes('Day 3'), 'captions read')
ok(fails(() => run('read_captions.js', { $: nodes({ "Pick today's row": [picked[0].json] }), $input: items([{ content: [{ type: 'text', text: 'sorry' }] }]) })), 'no JSON stops the run')

// 2 — approve
const say = (text, chat = CHAT) => run('read_reply.js', { $input: items([{ message: { text, chat: { id: chat }, from: { first_name: 'Sana', id: 7 } } }]) })
ok(say('OK 3 https://media.example.com/day03.jpg', '999').length === 0, 'a stranger is ignored')
const yes = say('ok 3 https://media.example.com/day03.jpg')[0].json
ok(yes.action === 'save' && yes.status === 'approved' && yes.day === '3' && yes.approved_by === 'Sana' && yes.media_url.endsWith('day03.jpg'), 'OK approves')
ok(say('OK 5 https://a.example/1.jpg https://a.example/2.jpg')[0].json.media_url.split('\n').length === 2, 'two files')
ok(say('OK 4 https://drive.google.com/file/d/AbC_123-x/view?usp=sharing')[0].json.media_url === 'https://drive.google.com/uc?export=download&id=AbC_123-x', 'a Drive link becomes the file')
const no = say('NO 3 ghalat qeemat')[0].json
ok(no.status === 'draft' && no.notes.includes('ghalat qeemat') && no.media_url === '', 'NO sends it back')
ok(say('hello')[0].json.action === 'help' && say('OK 3')[0].json.action === 'help', 'anything else gets the how-to')
s = sheet(); s[2].post_date = TODAY; s[2].status = 'drafted'
ok(run('remind.js', { $now: clock(TODAY), $input: items(s) })[0].json.message.includes('Day 3'), 'a drafted day is reminded')
s[2].status = 'approved'
ok(run('remind.js', { $now: clock(TODAY), $input: items(s) }).length === 0, 'an approved day is not')

// 3 — publish
const ready = (media, weekday = 'Wed') => { const x = sheet(); Object.assign(x[2], { post_date: TODAY, status: 'approved', weekday, media_url: media, caption_facebook: 'fb', caption_instagram: 'ig', caption_tiktok: 'tt', caption_linkedin: 'li' }); return x }
const approved = (media, weekday) => run('pick_approved.js', { $now: clock(TODAY), $input: items(ready(media, weekday)) })
const pic = approved('https://m.example/d3.jpg')[0].json
ok(pic.kind === 'image' && pic.fb_url.endsWith('/photos') && pic.fb_body.url && pic.ig_body.image_url && pic.linkedin_day === true, 'a picture')
const vid = approved('https://m.example/d3.mp4', 'Thu')[0].json
ok(vid.kind === 'video' && vid.fb_url.endsWith('/videos') && vid.ig_body.media_type === 'REELS' && vid.linkedin_day === false, 'a video')
const car = approved('https://m.example/1.jpg\nhttps://m.example/2.jpg')[0].json
ok(car.kind === 'carousel' && !car.fb_url, 'a carousel is not sent to the platforms')
ok(fails(() => approved('')), 'approved without a file stops the run')
ok(run('pick_approved.js', { $now: clock(TODAY), $input: items(sheet()) }).length === 0, 'nothing approved ends the run')
const after = (p, got) => run('after_publish.js', { $: nodes({ 'Pick the approved post': [p], ...got }) })[0].json
const done = after(pic, { 'Post on Facebook': [{ post_id: '1_2' }], 'Publish on Instagram': [{ id: '99' }], 'Post on LinkedIn': [{ urn: 'urn:li:share:5' }] })
ok(done.status === 'posted' && done.fb_post_id === '1_2' && done.ig_post_id === '99' && done.li_post_id === 'urn:li:share:5' && done.message.includes('TIKTOK'), 'posted')
const half = after(vid, { 'Post on Facebook': [{ id: '7' }], 'Publish on Instagram': [{ error: { message: 'x' } }] })
ok(half.status === 'failed' && half.fb_post_id === '7' && half.message.includes('Instagram: NAHI hua'), 'a platform that failed is said')
const hand = after(car, {})
ok(hand.status === 'by hand' && hand.message.includes('carousel'), 'a carousel is handed over')

// 5 — Monday report
s = sheet()
Object.assign(s[0], { post_date: '2026-12-01', status: 'posted', fb_post_id: '1_2', ig_post_id: '99' })
Object.assign(s[1], { post_date: '2026-12-02', status: 'by hand' })
Object.assign(s[2], { post_date: '2026-12-08', status: 'posted' }) // not last week
const week = run('week_rows.js', { $now: clock('2026-12-07'), $input: items(s) })
ok(week.length === 1 && week[0].json.week.length === 2 && week[0].json.fb_url.includes('/1_2?fields=') && week[0].json.from === '2026-11-30' && week[0].json.to === '2026-12-06', 'last week')
ok(run('week_rows.js', { $now: clock('2026-12-07'), $input: items(sheet()) })[0].json.day === null, 'an empty week still reports')
const brief = run('week_report.js', { $: nodes({ "Last week's posts": week.map((w) => w.json), 'Facebook numbers': [{ likes: { summary: { total_count: 12 } }, comments: { summary: { total_count: 3 } } }] }), $input: items([{ error: { message: 'no access' } }]) })[0].json
const sent = JSON.parse(brief.body.messages[0].content)
ok(sent.numbers[0].facebook.likes === 12 && sent.numbers[0].facebook.shares === null && sent.numbers[0].instagram.likes === null && sent.posts.length === 2, 'numbers that were not given stay empty')
const rep = run('read_report.js', { $: nodes({ 'Write the brief': [brief] }), $input: items([{ content: [{ type: 'text', text: 'Is hafte 1 post hua.' }] }]) })[0].json
ok(rep.message.includes('2026-11-30') && rep.message.includes('1 post'), 'the report is read')
ok(fails(() => run('read_report.js', { $: nodes({ 'Write the brief': [brief] }), $input: items([{ content: [] }]) })), 'an empty report stops the run')

for (const f of Object.keys(counts)) JSON.parse(code(f + '.workflow.json'))
console.log('workflows written:', Object.entries(counts).map(([f, n]) => `${f} (${n} steps)`).join(', '))
console.log('code steps tried on the calendar: ok')
