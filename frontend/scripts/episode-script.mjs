// Writes docs/48-YOUTUBE-SEASON-1.md from scripts/episodes.mjs, so the script the owner reads and
// the recording can never say different things (owner 2026-12-24). Times here are worked out from
// the length of each line; the recorder's cue sheet (docs/videos/episodes/ep<nn>/) has the real ones.
// Run from frontend/: node scripts/episode-script.mjs

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { EPISODES, DESCRIPTION, speakMs } from './episodes.mjs'

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const cell = (s) => String(s).replace(/\|/g, '/').replace(/\n/g, ' ')

const out = [
  '# 48 · YouTube Season 1 — the scripts',
  '',
  '<!-- written by frontend/scripts/episode-script.mjs from frontend/scripts/episodes.mjs; change the episodes there and run it again -->',
  '',
  'Owner 2026-12-24: **Roman Urdu on screen, voice only** (no face). The series plan is',
  '`docs/47-YOUTUBE-SERIES-PLAN.md`; the older scripts in `docs/46` are replaced by these episode by episode.',
  '',
  '## How an episode is made now',
  '',
  '1. **The screen records itself.** From `frontend/`, with the backend and the frontend running on the PC',
  '   (never the live server): `node scripts/episode-videos.mjs` (or `ONLY=1,2`). It makes a demo shop, plays',
  '   every step at 1920×1080 in Roman Urdu with a caption, a pointer and a card per chapter, and writes',
  '   `docs/videos/episodes/ep<nn>/`: the video (no sound), `ep<nn>-cues.md` (the lines below with the real',
  '   times) and `ep<nn>-chapters.txt` (paste into the description).',
  '2. **The voice.** Open the video in CapCut, play it, read each line of the cue sheet when its time comes',
  '   (record the voice in CapCut, or on the phone and drop it in). Slowly; a mistake = say the sentence again',
  '   and cut. The screen waits for each line — if a line runs long, split the clip and stretch it.',
  '3. **Finish.** Thumbnail (47 §8), upload with the title, description, chapters and tags below, pinned comment.',
  '4. **When the app changes**, run the recorder again for that episode — the lines stay, the screen is new.',
  '   A step the recorder could not show is listed at the end of the cue sheet: check it before using the video.',
  '',
  '**Every description starts with:**',
  '```',
  ...DESCRIPTION,
  '```',
  '',
  'Never tap WhatsApp on a demo number; never show a real shop, CNIC or number. The lines say only what the',
  'screen does (no FBR, no offline Android app, no "guarantee").',
  '',
]

for (const ep of EPISODES) {
  let t = 4 // the opening card
  const rows = []
  const chapters = []
  for (const [ci, ch] of ep.chapters.entries()) {
    if (ci > 0) t += 2.6
    chapters.push(`${mmss(ci === 0 ? 0 : t)} ${ch.title}`)
    for (const st of ch.steps) {
      rows.push(`| ${mmss(t)} | ${cell(st.cap ?? ch.title)} | ${cell(st.say)} |`)
      t += Math.max(speakMs(st.say), 3500) / 1000
    }
  }
  chapters.push(`${mmss(t)} Aage kya`)
  rows.push(`| ${mmss(t)} | End card: free trial, WhatsApp | Free trial ka link description mein hai. Koi sawal ho to WhatsApp karein, number screen par hai. ${cell(ep.next)} |`)
  out.push(
    '---', '',
    `## Episode ${ep.no} — ${ep.card}`, '',
    `- **Title:** ${ep.title}`,
    `- **Length:** about ${mmss(t + 9)} as recorded with these lines (plan: ${ep.length}; the voice may run a little longer)`,
    `- **Shop:** ${ep.shop === 'empty' ? 'a new, empty shop — signed up on camera' : 'the demo shop (made by the recorder)'}`,
    `- **Thumbnail:** ${ep.thumb}`,
    `- **Tags:** ${ep.tags}`, '',
    '**Chapters** (the cue sheet has the real times)', '```', ...chapters, '```', '',
    '| Time | On screen (caption) | Bolna |', '|---|---|---|', ...rows, '',
  )
}

writeFileSync(join(process.cwd(), '..', 'docs', '48-YOUTUBE-SEASON-1.md'), out.join('\n'))
console.log('docs/48-YOUTUBE-SEASON-1.md written,', EPISODES.length, 'episodes')
