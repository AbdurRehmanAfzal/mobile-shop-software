// n8n Code node "What was posted" (Run once for all items) — workflow 3.
// Collects the ids and writes the message for the person, with the TikTok hand-over (workflow 4).
const p = $("Pick the approved post").first().json
const got = (name) => { try { return $(name).first().json || {} } catch { return {} } }
const byHand = p.kind === 'carousel'
const fb = byHand ? {} : got('Post on Facebook')
const ig = byHand ? {} : got('Publish on Instagram')
const li = p.linkedin_day ? got('Post on LinkedIn') : {}
const fbId = String(fb.post_id || fb.id || ''), igId = String(ig.id || ''), liId = String(li.urn || li.id || '')
const lines = [`Day ${p.day} — ${p.title}`]
if (byHand) {
  lines.push('', 'Yeh carousel hai: Facebook aur Instagram par bhi haath se post karein.', '', '— FACEBOOK —', p.caption_facebook, '', '— INSTAGRAM —', p.caption_instagram)
} else {
  lines.push(`Facebook: ${fbId ? 'post ho gaya' : 'NAHI hua'}`, `Instagram: ${igId ? 'post ho gaya' : 'NAHI hua'}`)
  if (p.linkedin_day) lines.push(`LinkedIn: ${liId ? 'post ho gaya' : 'NAHI hua'}`)
}
lines.push('', '— TIKTOK (app mein upload karein) —', p.caption_tiktok, '', 'File:', ...p.urls)
const ok = byHand || (fbId && igId)
return [{ json: { day: p.day, status: byHand ? 'by hand' : ok ? 'posted' : 'failed', fb_post_id: fbId, ig_post_id: igId, li_post_id: liId, message: lines.join('\n').slice(0, 4000) } }]
