// n8n Code node "Read the reply" (Run once for all items) — workflow 2.
// The person answers the bot:  OK 3 https://…/day03.jpg   (several addresses = a carousel)
// or  NO 3 the reason.  Anything else gets a short how-to back.
const msg = $input.first().json.message || {}
// only the person who posts may approve: anyone can write to a bot
const ALLOWED_CHAT = 'PASTE-THE-TELEGRAM-CHAT-ID-HERE'
if (String(msg.chat?.id ?? '') !== ALLOWED_CHAT) return []
const text = String(msg.text || msg.caption || '').trim()
const who = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || String(msg.from?.id || '')
const chat = msg.chat?.id
const m = text.match(/^(ok|no)\s+(\d{1,2})\b\s*([\s\S]*)$/i)
const help = 'Likhein:  OK 3 https://…/day03.jpg   (ya video ka address; carousel ke liye sab addresses)\nYa:  NO 3 wajah'
if (!m) return [{ json: { chat, action: 'help', reply: help } }]
const day = String(Number(m[2]))
if (m[1].toLowerCase() === 'no') {
  return [{ json: { chat, action: 'save', day, status: 'draft', media_url: '', approved_by: '', notes: ('Sent back by ' + who + ': ' + m[3].trim()).slice(0, 300), reply: `Day ${day} wapas draft mein. Kal subah dobara likha jayega.` } }]
}
// a Google Drive share link is not a file: turn it into the file's own address
const direct = (u) => { const d = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/) || u.match(/drive\.google\.com\/open\?id=([\w-]+)/); return d ? `https://drive.google.com/uc?export=download&id=${d[1]}` : u }
const urls = (m[3].match(/https?:\/\/\S+/g) || []).map(direct)
if (!urls.length) return [{ json: { chat, action: 'help', reply: 'Tasveer ya video ka address nahi mila.\n' + help } }]
return [{ json: { chat, action: 'save', day, status: 'approved', media_url: urls.join('\n'), approved_by: who, notes: '', reply: `Day ${day} manzoor (${urls.length} file). Apne waqt par post ho jayega.` } }]
