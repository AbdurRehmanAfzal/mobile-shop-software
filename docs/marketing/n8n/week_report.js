// n8n Code node "Write the brief" (Run once for all items) — workflow 5.
// Puts the week's posts and whatever numbers the platforms gave into one request for Claude.
const rows = $("Last week's posts").all().map((i) => i.json)
const fb = $('Facebook numbers').all().map((i) => i.json)
const ig = $input.all().map((i) => i.json)
const n = (v) => (typeof v === 'number' ? v : null)
const numbers = rows.filter((r) => r.day != null).map((r, i) => ({
  day: r.day,
  facebook: { likes: n(fb[i]?.likes?.summary?.total_count), comments: n(fb[i]?.comments?.summary?.total_count), shares: n(fb[i]?.shares?.count) },
  instagram: { likes: n(ig[i]?.like_count), comments: n(ig[i]?.comments_count) },
}))
const { from, to, week } = rows[0]
const system = [
  'You write the Monday report on last week\'s social posts for the owner of "Mobile Shop" software (OOP Solutions, Pakistan).',
  'Write in Roman Urdu, plain and short: at most 12 lines, no emoji, no headings.',
  'Say: how many posts were planned, posted, done by hand, failed or missed; the best post and the weakest by the numbers given;',
  'one thing to repeat and one thing to change next week.',
  'Use ONLY the data given. A number that is null was not available: say it was not available, never guess it.',
].join('\n')
const user = JSON.stringify({ from, to, posts: week, numbers }, null, 1)
return [{ json: { from, to, body: { model: 'claude-opus-5-5', max_tokens: 1200, system, messages: [{ role: 'user', content: user }] } } }]
