// n8n Code node "Still waiting?" (Run once for all items) — workflow 2, 9 pm.
// Today's post was drafted in the morning and nobody approved it: one reminder, nothing is posted.
const today = $now.setZone('Asia/Karachi').toFormat('yyyy-MM-dd')
const row = $input.all().map((i) => i.json)
  .find((r) => String(r.post_date || '').slice(0, 10) === today && String(r.status || '').toLowerCase() === 'drafted')
if (!row) return []
return [{ json: { message: `Day ${row.day} — ${row.title}: abhi manzoor nahi hua, is liye post nahi hua.\nManzoori ke liye likhein:  OK ${row.day} https://…file ka address` } }]
