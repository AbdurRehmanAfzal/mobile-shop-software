// n8n Code node "Read the report" (Run once for all items) — workflow 5.
const w = $('Write the brief').first().json
const text = ($input.first().json.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
if (!text) throw new Error('Claude sent no report')
return [{ json: { message: `Hafta ${w.from} se ${w.to}\n\n${text}`.slice(0, 4000) } }]
