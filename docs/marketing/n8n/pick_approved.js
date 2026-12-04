// n8n Code node "Pick the approved post" (Run once for all items) — workflow 3.
// Today's row, approved, with its media: decides picture / video / carousel and writes what each
// platform is sent. Put the two ids here once (README, step "The two ids").
const PAGE_ID = 'PASTE-FACEBOOK-PAGE-ID'
const IG_ID = 'PASTE-INSTAGRAM-ACCOUNT-ID'
const G = 'https://graph.facebook.com'
const today = $now.setZone('Asia/Karachi').toFormat('yyyy-MM-dd')
const row = $input.all().map((i) => i.json)
  .find((r) => String(r.post_date || '').slice(0, 10) === today && String(r.status || '').toLowerCase() === 'approved')
if (!row) return []
const urls = String(row.media_url || '').split(/[\s,]+/).filter((u) => /^https?:\/\//.test(u))
if (!urls.length) throw new Error(`Day ${row.day} is approved but has no media address`)
for (const k of ['caption_facebook', 'caption_instagram', 'caption_tiktok']) if (!String(row[k] || '').trim()) throw new Error(`Day ${row.day} has no ${k}`)
const kind = urls.length > 1 ? 'carousel' : /\.(mp4|mov|m4v)(\?|$)/i.test(urls[0]) ? 'video' : 'image'
const out = { day: row.day, title: row.title, kind, urls, linkedin_day: ['Mon', 'Wed', 'Sat'].includes(row.weekday) && !!String(row.caption_linkedin || '').trim(),
  caption_tiktok: row.caption_tiktok, caption_linkedin: row.caption_linkedin || '', caption_facebook: row.caption_facebook, caption_instagram: row.caption_instagram }
if (kind === 'image') {
  out.fb_url = `${G}/${PAGE_ID}/photos`; out.fb_body = { url: urls[0], caption: row.caption_facebook }
  out.ig_body = { image_url: urls[0], caption: row.caption_instagram }
} else if (kind === 'video') {
  out.fb_url = `${G}/${PAGE_ID}/videos`; out.fb_body = { file_url: urls[0], description: row.caption_facebook }
  out.ig_body = { media_type: 'REELS', video_url: urls[0], caption: row.caption_instagram }
}
out.ig_media_url = `${G}/${IG_ID}/media`
out.ig_publish_url = `${G}/${IG_ID}/media_publish`
return [{ json: out }]
