// n8n Code node "Last week's posts" (Run once for all items) — workflow 5, Monday morning.
// One item per post of the last 7 days that was published by the workflow, with the addresses
// its numbers are read from. A week with none still gives one item, so the report is sent.
const G = 'https://graph.facebook.com'
const end = $now.setZone('Asia/Karachi').startOf('day')
const from = end.minus({ days: 7 }).toFormat('yyyy-MM-dd')
const to = end.minus({ days: 1 }).toFormat('yyyy-MM-dd')
const week = $input.all().map((i) => i.json).filter((r) => { const d = String(r.post_date || '').slice(0, 10); return d >= from && d <= to })
const brief = week.map((r) => ({ day: r.day, date: String(r.post_date).slice(0, 10), title: r.title, pillar: r.pillar, format: r.format, status: String(r.status || 'draft').toLowerCase() }))
const posted = week.filter((r) => String(r.status).toLowerCase() === 'posted')
const base = { from, to, week: brief }
if (!posted.length) return [{ json: { ...base, day: null, fb_url: `${G}/0`, ig_url: `${G}/0` } }]
return posted.map((r) => ({ json: { ...base, day: r.day,
  fb_url: `${G}/${r.fb_post_id || 0}?fields=likes.summary(true),comments.summary(true),shares`,
  ig_url: `${G}/${r.ig_post_id || 0}?fields=like_count,comments_count` } }))
