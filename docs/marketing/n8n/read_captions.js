// n8n Code node "Read the captions" (Run once for all items).
// Takes Claude's answer, reads the four captions and writes the message for the person.
const row = $('Pick today\'s row').first().json
const answer = $input.first().json
const text = (answer.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
const a = text.indexOf('{')
const z = text.lastIndexOf('}')
if (a < 0 || z <= a) throw new Error('Claude did not answer with JSON: ' + text.slice(0, 200))
const cap = JSON.parse(text.slice(a, z + 1))
for (const k of ['facebook', 'instagram', 'tiktok', 'linkedin']) {
  if (typeof cap[k] !== 'string' || !cap[k].trim()) throw new Error('No caption for ' + k)
}
const message = [
  `Day ${row.day} — ${row.title} (${row.format})`,
  '',
  `ON THE PICTURE: ${row.image_line_roman}`,
  `URDU: ${row.image_line_urdu}`,
  '',
  `WHAT TO SHOW: ${row.visual_brief}`,
  '',
  '— FACEBOOK —', cap.facebook, '',
  '— INSTAGRAM —', cap.instagram, '',
  '— TIKTOK —', cap.tiktok, '',
  '— LINKEDIN —', cap.linkedin, '',
  'Make the picture / video, check the words, then post. Nothing is posted automatically.',
].join('\n')
return [{ json: { day: row.day, status: 'drafted', caption_facebook: cap.facebook, caption_instagram: cap.instagram, caption_tiktok: cap.tiktok, caption_linkedin: cap.linkedin, message: message.slice(0, 4000) } }]
