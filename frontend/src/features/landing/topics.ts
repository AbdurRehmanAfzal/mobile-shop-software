/** The landing page's own addresses for one kind of shop (owner 2026-11-20, ADR-115): the same page
 *  with that shop's heading, answer and points on top, so a search for "laptop shop software" lands
 *  on a page about laptops. One list for the router, the page, the sitemap test and the build, which
 *  writes each address its own HTML head (`seo-pages.ts`). The texts are `landing.topic.<key>.*`. */

export const SITE = 'https://mobileshop.oopsolutions.com'

export const TOPICS = {
  accessories: '/accessories-shop-software',
  laptops: '/laptop-shop-software',
  used: '/used-mobile-shop-software',
  // ADR-207: one address per search people make (keyword research in docs/49)
  shop: '/mobile-shop-software',
  pos: '/mobile-shop-pos-software',
  repair: '/mobile-repair-shop-software',
  khata: '/udhaar-khata-app-for-shops',
  imei: '/imei-stock-software',
  wholesale: '/mobile-wholesale-software',
  guide: '/how-to-choose-mobile-shop-software',
  urdu: '/mobile-shop-software-urdu',
} as const

export type Topic = keyof typeof TOPICS
export const TOPIC_KEYS = Object.keys(TOPICS) as Topic[]

/** the language a page's head and first words are written in (ADR-207): the build reads that
 *  language's texts, and a visitor who never chose a language sees the page in it */
export const TOPIC_LANG: Partial<Record<Topic, 'en' | 'ur'>> = { urdu: 'ur' }
export const langOf = (t: Topic): 'en' | 'ur' => TOPIC_LANG[t] ?? 'en'
