// n8n Code node "Pick today's row" (Run once for all items).
// Finds the sheet row whose post_date is today (Pakistan time) and still a draft, and builds the prompt.
const WA = '0316 4001668'
const today = $now.setZone('Asia/Karachi').toFormat('yyyy-MM-dd')
const row = $input.all().map((i) => i.json)
  .find((r) => String(r.post_date || '').slice(0, 10) === today && String(r.status || 'draft').toLowerCase() === 'draft')
if (!row) return [] // nothing planned for today, or already drafted: the run ends here

const system = [
  'You write social captions for "Mobile Shop" software by OOP Solutions (Pakistan).',
  'Audience: owners of mobile, laptop and accessories shops in Pakistan.',
  'Language: Roman Urdu for Facebook, Instagram and TikTok; plain English for LinkedIn.',
  'Rules:',
  '- Use ONLY the facts in the row. Do not add features, numbers, prices or claims.',
  '- Never write "No. 1", "best", "tested with FBR", or name a printer model.',
  '- First line is the hook. Short lines. At most one emoji.',
  `- End Facebook, Instagram and TikTok with: Free demo ke liye WhatsApp: ${WA}`,
  '- Facebook: 4-6 lines, then the Facebook link.',
  '- Instagram: 4-6 lines, then "Link bio mein", then the hashtags.',
  '- TikTok: 2 lines, then 5 of the hashtags.',
  '- LinkedIn: 3-4 sentences in English, then the LinkedIn link, then #MobileShopSoftware #RetailTech #Pakistan.',
  'Answer with one JSON object and nothing else: {"facebook": "...", "instagram": "...", "tiktok": "...", "linkedin": "..."}',
].join('\n')

const user = [
  `title: ${row.title}`,
  `line on the picture: ${row.image_line_roman}`,
  `caption (Roman Urdu): ${row.caption_roman_urdu}`,
  `LinkedIn facts (English): ${row.linkedin_english}`,
  `hashtags: ${row.hashtags}`,
  `Facebook link: ${row.link_facebook}`,
  `LinkedIn link: ${row.link_linkedin}`,
].join('\n')

return [{ json: { ...row, today, body: { model: 'claude-opus-5-5', max_tokens: 2000, system, messages: [{ role: 'user', content: user }] } } }]
