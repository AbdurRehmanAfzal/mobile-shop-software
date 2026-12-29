/** Build step (owner 2026-11-20, ADR-115): each shop-kind address of the landing page
 *  (`src/features/landing/topics.ts`) gets its own HTML file — `dist/laptop-shop-software.html` —
 *  which is `index.html` with that page's title, description, canonical address, link-preview tags,
 *  a WebPage entry for answer engines and its own text for readers without JavaScript. The web
 *  server gives that file for that address (deploy/Caddyfile: `{path}.html`); the app then starts
 *  as on any page. The texts are the `landing.topic.<key>.*` of the app in the page's language (`langOf`, ADR-207), never a second copy.
 *  A change in index.html that this step cannot follow stops the build instead of shipping a wrong head. */

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { SITE, TOPICS, TOPIC_KEYS, langOf } from './src/features/landing/topics'

type Texts = Record<'metaTitle' | 'metaDesc' | 'h1' | 'sub' | 'q' | 'a' | 'q2' | 'a2' | 'q3' | 'a3' | 'p1' | 'p2' | 'p3' | 'p4', string>
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const text = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** index.html rewritten for one address; throws when a tag it must change is not there exactly once */
export function topicHtml(html: string, path: string, t: Texts, lang: 'en' | 'ur' = 'en'): string {
  const url = `${SITE}${path}`
  let out = html
  const swap = (what: string, re: RegExp, to: string, times = 1) => {
    const found = out.match(new RegExp(re.source, 'g'))?.length ?? 0
    if (found !== times) throw new Error(`seo-pages: ${what} found ${found} times in index.html, expected ${times}`)
    out = out.replace(new RegExp(re.source, 'g'), () => to)
  }
  // ADR-207: the page's own language on <html> (index.html starts as Urdu, the app's default)
  swap('html lang', /<html lang="[^"]*" dir="[^"]*">/, `<html lang="${lang}" dir="${lang === 'ur' ? 'rtl' : 'ltr'}">`)
  swap('og:locale', /<meta property="og:locale" content="[^"]*" \/>/, `<meta property="og:locale" content="${lang}_PK" />`)
  swap('title', /<title>[^<]*<\/title>/, `<title>${text(t.metaTitle)}</title>`)
  swap('description', /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${attr(t.metaDesc)}" />`)
  swap('canonical', /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`)
  swap('hreflang', /(<link rel="alternate" hreflang="[^"]*" href=")[^"]*(" \/>)/, '', 3)
  swap('og:url', /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`)
  swap('og:title', /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${attr(t.metaTitle)}" />`)
  swap('og:description', /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${attr(t.metaDesc)}" />`)
  swap('twitter:title', /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${attr(t.metaTitle)}" />`)
  swap('twitter:description', /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${attr(t.metaDesc)}" />`)
  const qa = (q: string, a: string) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })
  // a page of questions: the first one is the one the visitor came with (ADR-207)
  const page = {
    '@context': 'https://schema.org',
    '@type': ['WebPage', 'FAQPage'],
    '@id': `${url}#page`,
    url,
    name: t.metaTitle,
    headline: t.h1,
    description: t.metaDesc,
    inLanguage: lang,
    isPartOf: { '@type': 'WebSite', name: 'Mobile Shop', url: `${SITE}/welcome` },
    about: { '@id': `${SITE}/#app` },
    mainEntity: [qa(t.q, t.a), qa(t.q2, t.a2), qa(t.q3, t.a3)],
  }
  swap('head end', /<\/head>/, `  <script type="application/ld+json">${JSON.stringify(page).replace(/</g, '\\u003c')}</script>\n  </head>`)
  swap('noscript top', /<!--seo:top-->[\s\S]*?<!--\/seo:top-->/, [
    `<h1>${text(t.h1)}</h1>`,
    `<p>${text(t.sub)}</p>`,
    `<h2>${text(t.q)}</h2>`,
    `<p>${text(t.a)}</p>`,
    `<ul>${[t.p1, t.p2, t.p3, t.p4].map((p) => `<li>${text(p)}</li>`).join('')}</ul>`,
    `<h2>${text(t.q2)}</h2>`,
    `<p>${text(t.a2)}</p>`,
    `<h2>${text(t.q3)}</h2>`,
    `<p>${text(t.a3)}</p>`,
  ].join('\n        '))
  return out
}

export default function seoPages(): Plugin {
  let dist = 'dist'
  let root = '.'
  return {
    name: 'seo-pages',
    apply: 'build',
    configResolved(c) { dist = resolve(c.root, c.build.outDir); root = c.root },
    closeBundle() {
      const html = readFileSync(resolve(dist, 'index.html'), 'utf-8')
      const texts = (l: string) => (JSON.parse(readFileSync(resolve(root, `src/i18n/locales/${l}.json`), 'utf-8')) as { landing: { topic: Record<string, Texts> } }).landing.topic
      const by = { en: texts('en'), ur: texts('ur') }
      for (const k of TOPIC_KEYS) writeFileSync(resolve(dist, `${TOPICS[k].slice(1)}.html`), topicHtml(html, TOPICS[k], by[langOf(k)][k], langOf(k)))
    },
  }
}
